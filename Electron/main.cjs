const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { isIP } = require('node:net');
const dgram = require('node:dgram');
const WebSocket = require('ws');

// Decoder voor versleutelde GT7-telemetrie.
const { decodeGT7Packet } = require('./gt7Decoder.cjs');

// Bestanden voor lokale opslag.
const HISTORY_FILE = 'race-history.json';
const SETTINGS_FILE = 'settings.json';
const PS5_IP_PLACEHOLDER = '999.999.999.999';

// GT7 gebruikt deze UDP-poorten voor telemetrie en heartbeat.
const GT7_RECEIVE_PORT = 33740;
const GT7_HEARTBEAT_PORT = 33739;
const GT7_HEARTBEAT_INTERVAL = 1000;
const GT7_TIMEOUT = 5000;

const DEFAULT_SETTINGS = {
  fuelSafetyMargin: 1,
  pitlaneTimeLoss: 25,
  refuelRate: 2.5,
  fuelWarningThreshold: 20,
  telemetryUpdateInterval: 100,
  ps5IpAddress: '999.999.999.999',
};

// De verbinding bestaat uitsluitend in het Electron-hoofdproces.
let gt7Socket = null;
let gt7HeartbeatTimer = null;
let gt7TimeoutTimer = null;
let gt7Status = 'disconnected';
let gt7PacketCount = 0;
let gt7LastPacketAt = 0;
let gt7TargetAddress = null;
let updateInterval = 100;
let gt7DecodedCount = 0;
let gt7LastTelemetrySentAt = 0;

// Afzonderlijke verbinding voor het doorsturen van GT7-data naar de lokale relay.
// Dit is uitsluitend een ontwikkelconfiguratie: niet via internet publiceren.
const DEFAULT_RELAY_URL = 'ws://127.0.0.1:8765/telemetry';

/**
 * Controleer de URL en toegangscode voordat een WebSocket wordt geopend.
 *
 * Toegestaan:
 * - Lokale testrelay op poort 8765 (ws://).
 * - Tijdelijke Cloudflare Quick Tunnel (wss://).
 *
 * Andere externe adressen, onversleutelde externe verbindingen,
 * URL-inloggegevens en afwijkende paden zijn niet toegestaan.
 * Toegangscodes worden niet opgeslagen of gelogd.
 *
 * Let op: dit is URL-validatie, geen extra authenticatielaag.
 * De relayserver blijft verantwoordelijk voor codecontrole.
 */
function validateRelayConnectionOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Voer een relayserver-URL en toegangscode in.');
  }

  const { url = DEFAULT_RELAY_URL, code } = options;
  if (typeof url !== 'string' || url.length === 0 || url.length > 2048) {
    throw new Error('Ongeldige relayserver-URL.');
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Ongeldige relayserver-URL.');
  }

  const isLocal =
    parsed.protocol === 'ws:' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname) &&
    parsed.port === '8765';

  // Alleen subdomeinen van trycloudflare.com, nooit het hoofddomein.
  const isCloudflareQuickTunnel =
    parsed.protocol === 'wss:' &&
    /^[a-z0-9-]+\.trycloudflare\.com$/i.test(parsed.hostname) &&
    parsed.port === '';

  if (
    (!isLocal && !isCloudflareQuickTunnel) ||
    parsed.pathname !== '/telemetry' ||
    parsed.search !== '' ||
    parsed.hash !== '' ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    throw new Error(
      'Gebruik de lokale ws://127.0.0.1:8765/telemetry of een beveiligde wss://<naam>.trycloudflare.com/telemetry URL.'
    );
  }

  if (typeof code !== 'string' || !/^[a-f0-9]{48}$/i.test(code)) {
    throw new Error('Ongeldige toegangscode (verwacht 48 hexadecimale tekens).');
  }

  return { url: parsed.toString(), code };
}

let relaySocket = null;
let relayStatus = 'disconnected';
let relayTelemetryCount = 0;
let relayLastError = '';

// De relaystatus wordt afzonderlijk doorgegeven en beïnvloedt de PS5-status niet.
function sendRelayStatus(status, message = '') {
  relayStatus = status;
  if (status === 'error') relayLastError = message;
  const payload = { status, message, telemetryCount: relayTelemetryCount };
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send('remote:status', payload);
    }
  }
  console.log('[Relay]', status, message);
}

// Sluit alleen de relayverbinding; de UDP-ontvanger blijft actief.
function stopRelayConnection() {
  const socket = relaySocket;
  relaySocket = null;
  if (socket) {
    socket.removeAllListeners();
    if (socket.readyState === WebSocket.CONNECTING) {
      socket.terminate();
    } else if (socket.readyState === WebSocket.OPEN) {
      socket.close(1000, 'Driver disconnected');
    } else if (socket.readyState !== WebSocket.CLOSED) {
      socket.terminate();
    }
  }
  sendRelayStatus('disconnected', 'Driver relay stopped.');
}

// Meld deze Electron-app als Driver aan bij de lokale relayserver.
// De server accepteert alleen een Driver met de tijdelijke lokale testcode.
function startRelayConnection(options) {
  if (relaySocket) {
    return { status: relayStatus, message: 'Relay connection already started.' };
  }

  const { url, code } = validateRelayConnectionOptions(options);
  relayTelemetryCount = 0;
  relayLastError = '';
  const socket = new WebSocket(url, {
    handshakeTimeout: 5000,
    maxPayload: 16 * 1024,
  });
  relaySocket = socket;
  sendRelayStatus('connecting', 'Connecting to local relay...');

  socket.on('open', () => {
    if (relaySocket !== socket) return;
    socket.send(JSON.stringify({
      type: 'join',
      role: 'driver',
      code,
    }));
  });

  socket.on('message', (raw) => {
    if (relaySocket !== socket) return;
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      sendRelayStatus('error', 'Invalid relay response.');
      socket.close();
      return;
    }

    if (message.type === 'joined' && message.role === 'driver') {
      sendRelayStatus('connected', 'Driver authenticated with local relay.');
    } else if (message.type === 'error') {
      sendRelayStatus('error', String(message.message || 'Relay rejected connection.'));
      socket.close();
    }
  });

  socket.on('error', (error) => {
    if (relaySocket !== socket) return;
    sendRelayStatus('error', error.message);
  });

  socket.on('close', () => {
    if (relaySocket !== socket) return;
    relaySocket = null;
    sendRelayStatus('disconnected', relayLastError || 'Relay connection closed.');
  });

  return { status: 'connecting', message: 'Connecting to local relay.' };
}

// Stuur uitsluitend de gedecodeerde telemetrie door, maximaal 10 keer per seconde.
// Er worden geen ruwe GT7-pakketten of accountgegevens doorgestuurd.
function forwardTelemetryToRelay(telemetry) {
  if (!relaySocket || relaySocket.readyState !== WebSocket.OPEN || relayStatus !== 'connected') {
    return;
  }
  const allowedFields = [
    'speed', 'rpm', 'gear', 'fuel', 'throttle', 'brake',
    'currentLap', 'totalLaps',
  ];
  const data = {};
  for (const field of allowedFields) {
    const value = telemetry[field];
    if (typeof value === 'number' && Number.isFinite(value)) data[field] = value;
    else if (field === 'gear' && typeof value === 'string' && value.length <= 2) data[field] = value;
  }
  if (Object.keys(data).length === 0) return;

  // WebSocket-buffer mag niet onbeperkt groeien bij een trage verbinding.
  if (relaySocket.bufferedAmount > 64 * 1024) return;
  try {
    relaySocket.send(JSON.stringify({ type: 'telemetry', data }));
    relayTelemetryCount += 1;

  } catch (error) {
    console.error('[Relay] Telemetry send failed:', error);
  }
}


/**
 * SIMULATION → DRIVER RELAY
 *
 * React mag uitsluitend de acht bekende telemetrievelden aanbieden.
 * De simulatie wordt alleen doorgestuurd als de Driver-verbinding
 * al actief is. Dit start geen PS5- of WebSocket-verbinding.
 *
 * Een aparte tijdslimiet voorkomt dat de renderer de relay overspoelt.
 */
let lastSimulationRelaySentAt = 0;

function forwardSimulationToRelay(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { sent: false, reason: 'Invalid simulation telemetry.' };
  }

  // Echte GT7-telemetrie heeft voorrang wanneer de PS5 verbonden is.
  if (gt7Status === 'connected') {
    return { sent: false, reason: 'Live GT7 telemetry is active.' };
  }

  if (!relaySocket || relaySocket.readyState !== WebSocket.OPEN || relayStatus !== 'connected') {
    return { sent: false, reason: 'Driver relay is not connected.' };
  }

  const requiredFields = ['speed', 'rpm', 'gear', 'fuel', 'throttle', 'brake'];
  for (const field of requiredFields) {
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field])) {
      return { sent: false, reason: `Invalid simulation field: ${field}` };
    }
  }

  const now = Date.now();
  if (now - lastSimulationRelaySentAt < 100) {
    return { sent: false, reason: 'Rate limited.' };
  }

  const telemetry = {};
  for (const field of [...requiredFields, 'currentLap', 'totalLaps']) {
    if (typeof value[field] === 'number' && Number.isFinite(value[field])) {
      telemetry[field] = value[field];
    }
  }

  if (relaySocket.bufferedAmount > 64 * 1024) {
    return { sent: false, reason: 'Relay buffer is full.' };
  }

  lastSimulationRelaySentAt = now;
  forwardTelemetryToRelay(telemetry);
  return { sent: true };
}


// ENGINEER MODE — afzonderlijke ontvangende WebSocket-verbinding.
// Alleen lokaal testen; de gedeelde testcode is niet veilig voor internet.
let engineerSocket = null;
let engineerStatus = 'disconnected';
let engineerReceivedCount = 0;
let engineerLastError = '';

function sendEngineerStatus(status, message = '') {
  engineerStatus = status;
  if (status === 'error') engineerLastError = message;
  const payload = { status, message, telemetryCount: engineerReceivedCount };
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('engineer:status', payload);
  }
  console.log('[Engineer]', status, message);
}

function stopEngineerConnection() {
  const socket = engineerSocket;
  engineerSocket = null;
  if (socket) {
    socket.removeAllListeners();
    if (socket.readyState === WebSocket.CONNECTING) socket.terminate();
    else if (socket.readyState === WebSocket.OPEN) socket.close(1000, 'Engineer disconnected');
    else if (socket.readyState !== WebSocket.CLOSED) socket.terminate();
  }
  sendEngineerStatus('disconnected', 'Engineer relay stopped.');
  return { status: 'disconnected' };
}

// De Engineer krijgt uitsluitend bekende, eindige numerieke velden te zien.
function validateEngineerTelemetry(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const fields = ['speed', 'rpm', 'fuel', 'throttle', 'brake', 'currentLap', 'totalLaps'];
  const result = {};
  for (const field of fields) {
    if (typeof value[field] === 'number' && Number.isFinite(value[field])) {
      result[field] = value[field];
    }
  }
  if (typeof value.gear === 'number' && Number.isFinite(value.gear)) result.gear = value.gear;
  else if (typeof value.gear === 'string' && value.gear.length <= 2) result.gear = value.gear;
  if (!['speed', 'rpm', 'gear', 'fuel', 'throttle', 'brake'].every((key) => key in result)) return null;
  return result;
}

function startEngineerConnection(options) {
  if (engineerSocket) {
    return { status: engineerStatus, message: 'Engineer connection already started.' };
  }
  const { url, code } = validateRelayConnectionOptions(options);
  engineerReceivedCount = 0;
  engineerLastError = '';
  const socket = new WebSocket(url, { handshakeTimeout: 5000, maxPayload: 16 * 1024 });
  engineerSocket = socket;
  sendEngineerStatus('connecting', 'Connecting Engineer to local relay...');

  socket.on('open', () => {
    if (engineerSocket !== socket) return;
    socket.send(JSON.stringify({ type: 'join', role: 'engineer', code }));
  });

  socket.on('message', (raw) => {
    if (engineerSocket !== socket) return;
    let message;
    try { message = JSON.parse(raw.toString()); }
    catch {
      sendEngineerStatus('error', 'Invalid relay response.');
      socket.close();
      return;
    }
    if (message.type === 'joined' && message.role === 'engineer') {
      sendEngineerStatus('connected', 'Engineer authenticated with local relay.');
    } else if (message.type === 'telemetry' && engineerStatus === 'connected') {
      const data = validateEngineerTelemetry(message.data);
      if (!data) return;
      engineerReceivedCount += 1;
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) window.webContents.send('engineer:telemetry', data);
      }
  
    } else if (message.type === 'error') {
      sendEngineerStatus('error', String(message.message || 'Relay rejected Engineer connection.'));
      socket.close();
    }
  });

  socket.on('error', (error) => {
    if (engineerSocket === socket) sendEngineerStatus('error', error.message);
  });
  socket.on('close', () => {
    if (engineerSocket !== socket) return;
    engineerSocket = null;
    sendEngineerStatus('disconnected', engineerLastError || 'Engineer relay closed.');
  });
  return { status: 'connecting', message: 'Connecting Engineer to local relay.' };
}

function getSettingsPath() {
  return path.join(app.getPath('userData'), SETTINGS_FILE);
}

function validatePs5IpAddress(value) {
  if (typeof value !== 'string') {
    throw new Error('Invalid setting: ps5IpAddress');
  }
  const address = value.trim();
  if (address !== PS5_IP_PLACEHOLDER && isIP(address) !== 4) {
    throw new Error('Invalid PS5 IPv4 address. Enter a valid IPv4 address.');
  }
  return address;
}

function validateSettings(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('Invalid settings.');
  }
  const limits = {
    fuelSafetyMargin: [0, 10],
    pitlaneTimeLoss: [0, 300],
    refuelRate: [0.1, 20],
    fuelWarningThreshold: [0, 100],
    telemetryUpdateInterval: [50, 1000],
  };
  const validated = {};
  for (const [key, [minimum, maximum]] of Object.entries(limits)) {
    const value = settings[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
      throw new Error(`Invalid setting: ${key}`);
    }
    validated[key] = value;
  }
  validated.ps5IpAddress = validatePs5IpAddress(settings.ps5IpAddress);
  return validated;
}

async function loadSettings() {
  try {
    const content = await fs.readFile(getSettingsPath(), 'utf8');
    const saved = JSON.parse(content);
    return validateSettings({ ...DEFAULT_SETTINGS, ...saved });
  } catch (error) {
    if (error.code === 'ENOENT') return { ...DEFAULT_SETTINGS };
    console.error('Failed to load settings:', error);
    throw error;
  }
}

async function saveSettings(settings) {
  const validated = validateSettings(settings);
  const filePath = getSettingsPath();
  const temporaryPath = `${filePath}.tmp`;
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(temporaryPath, JSON.stringify(validated, null, 2), 'utf8');
  await fs.rename(temporaryPath, filePath);
  updateInterval = validated.telemetryUpdateInterval;
  return validated;
}

function registerSettingsHandlers() {
  ipcMain.handle('settings:load', async () => await loadSettings());
  ipcMain.handle('settings:save', async (_event, settings) => await saveSettings(settings));
}

function getHistoryPath() {
  return path.join(app.getPath('userData'), HISTORY_FILE);
}

async function loadRaceHistory() {
  try {
    const content = await fs.readFile(getHistoryPath(), 'utf8');
    const races = JSON.parse(content);
    if (!Array.isArray(races)) throw new Error('Race history must be an array.');
    return races;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    console.error('Failed to load race history:', error);
    throw error;
  }
}

async function saveRaceHistory(races) {
  const filePath = getHistoryPath();
  const temporaryPath = `${filePath}.tmp`;
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(temporaryPath, JSON.stringify(races, null, 2), 'utf8');
  await fs.rename(temporaryPath, filePath);
}

function registerRaceHistoryHandlers() {
  ipcMain.handle('race-history:list', async () => await loadRaceHistory());
  ipcMain.handle('race-history:save', async (_event, race) => {
    if (!race || typeof race !== 'object' || typeof race.id !== 'string' || !Array.isArray(race.laps)) {
      throw new Error('Invalid race data.');
    }
    const races = await loadRaceHistory();
    if (!races.some((savedRace) => savedRace.id === race.id)) {
      races.unshift(race);
      await saveRaceHistory(races);
    }
    return races;
  });
  ipcMain.handle('race-history:delete', async (_event, raceId) => {
    if (typeof raceId !== 'string') throw new Error('Invalid race ID.');
    const races = await loadRaceHistory();
    const updatedRaces = races.filter((race) => race.id !== raceId);
    await saveRaceHistory(updatedRaces);
    return updatedRaces;
  });
}

/**
 * Stuur de status naar alle actieve React-vensters.
 * Alleen eenvoudige, serialiseerbare gegevens gaan via IPC.
 */
function sendGT7Status(status, extra = {}) {
  gt7Status = status;
  const payload = {
    status,
    packetCount: gt7PacketCount,
    lastPacketAt: gt7LastPacketAt || null,
    ...extra,
  };
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) {
      window.webContents.send('gt7:status', payload);
    }
  }
  console.log('[GT7]', status, extra.message || '');
}

/**
 * Verstuur een heartbeat. GT7 verwacht de byte 0x41 ('A').
 * Dit bevat geen accountgegevens of andere persoonlijke data.
 */
function sendGT7Heartbeat() {
  if (!gt7Socket || !gt7TargetAddress) return;
  gt7Socket.send(
    Buffer.from('A'),
    GT7_HEARTBEAT_PORT,
    gt7TargetAddress,
    (error) => {
      if (error) console.error('[GT7] Heartbeat error:', error);
    }
  );
}

/**
 * Ruim timers en UDP-socket op, ook wanneer verbinden mislukt.
 */
function stopGT7Connection(notify = true) {
  if (gt7HeartbeatTimer) clearInterval(gt7HeartbeatTimer);
  if (gt7TimeoutTimer) clearInterval(gt7TimeoutTimer);
  gt7HeartbeatTimer = null;
  gt7TimeoutTimer = null;
  const socket = gt7Socket;
  gt7Socket = null;
  gt7TargetAddress = null;
  if (socket) {
    try { socket.close(); } catch (error) {
      console.error('[GT7] Socket close error:', error);
    }
  }
  if (notify) sendGT7Status('disconnected');
  else gt7Status = 'disconnected';
}

/**
 * Open de UDP-poort en wacht op echte pakketten van de PS5.
 * Ontvangst is pas bevestigd nadat een pakket van het ingestelde IP binnenkomt.
 */
async function startGT7Connection() {
  if (gt7Socket) {
    return { status: gt7Status, message: 'GT7 connection already started.' };
  }

  const settings = await loadSettings();
  updateInterval = settings.telemetryUpdateInterval;
  const address = settings.ps5IpAddress;
  if (address === PS5_IP_PLACEHOLDER || isIP(address) !== 4) {
    throw new Error('Configure a valid PS5 IP address in Settings first.');
  }

  const socket = dgram.createSocket('udp4');
  gt7Socket = socket;
  gt7TargetAddress = address;
  gt7PacketCount = 0;
  gt7LastPacketAt = 0;
  gt7DecodedCount = 0;
  gt7LastTelemetrySentAt = 0;
  sendGT7Status('connecting', { message: 'Opening UDP listener...' });

  socket.on('message', (buffer, remote) => {
    // Negeer pakketten van andere apparaten op het netwerk.
    if (remote.address !== gt7TargetAddress || gt7Socket !== socket) return;

    gt7PacketCount += 1;
    gt7LastPacketAt = Date.now();

    /**
     * Probeer het pakket te ontsleutelen en te lezen.
     * Ongeldige pakketten mogen de UDP-verbinding niet laten crashen.
     */
    let liveTelemetry = null;
    try {
      liveTelemetry = decodeGT7Packet(buffer);
    } catch (error) {
      // Meld een onverwachte decoderfout slechts beperkt in de terminal.
      if (gt7PacketCount === 1 || gt7PacketCount % 60 === 0) {
        console.error('[GT7] Decoder error:', error);
      }
    }

    if (liveTelemetry) {
      gt7DecodedCount += 1;

      const now = Date.now();
      if (now - gt7LastTelemetrySentAt >= updateInterval) {
        gt7LastTelemetrySentAt = now;
        for (const window of BrowserWindow.getAllWindows()) {
          if (!window.isDestroyed()) {
            window.webContents.send('gt7:telemetry', liveTelemetry);
          }
        }
        // Remote Driver is optioneel; de lokale telemetrie blijft onafhankelijk.
        forwardTelemetryToRelay(liveTelemetry);
      }

    } else if (gt7PacketCount === 1 || gt7PacketCount % 60 === 0) {
      console.warn(
        `[GT7] Received ${gt7PacketCount} UDP packets; decoder has accepted ${gt7DecodedCount}.`
      );
    }


/**
 * Werk de verbindingsstatus bij.
 *
 * Bij het eerste pakket melden we dat GT7
 * succesvol verbonden is.
 *
 * Daarna sturen we iedere 60 pakketten
 * een nieuwe update naar het dashboard.
 *
 * Hierdoor blijft de teller actueel zonder
 * React onnodig vaak te laten renderen.
 */
if (gt7Status !== 'connected') {
  sendGT7Status('connected', {
    message: 'Receiving UDP packets from PS5.',
  });
} else if (gt7PacketCount % 60 === 0) {
  sendGT7Status('connected', {
    message: 'Receiving live GT7 telemetry.',
  });
}


  });

  socket.on('error', (error) => {
    console.error('[GT7] UDP socket error:', error);
    if (gt7Socket === socket) {
      sendGT7Status('error', { message: error.message });
      stopGT7Connection(false);
    }
  });

  try {
    await new Promise((resolve, reject) => {
      const onError = (error) => {
        socket.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        socket.off('error', onError);
        resolve();
      };
      socket.once('error', onError);
      socket.once('listening', onListening);
      socket.bind(GT7_RECEIVE_PORT, '0.0.0.0');
    });
  } catch (error) {
    stopGT7Connection(false);
    sendGT7Status('error', { message: error.message });
    throw error;
  }

  sendGT7Status('waiting', { message: 'UDP listener ready; waiting for GT7 telemetry.' });
  sendGT7Heartbeat();
  gt7HeartbeatTimer = setInterval(sendGT7Heartbeat, GT7_HEARTBEAT_INTERVAL);

  // Een heartbeat is geen bewijs dat GT7 telemetrie terugstuurt.
  gt7TimeoutTimer = setInterval(() => {
    if (!gt7Socket) return;
    if (gt7LastPacketAt === 0) {
      sendGT7Status('waiting', { message: 'No GT7 packets received yet.' });
    } else if (Date.now() - gt7LastPacketAt > GT7_TIMEOUT && gt7Status !== 'waiting') {
      sendGT7Status('waiting', { message: 'GT7 packets stopped arriving.' });
    }
  }, GT7_TIMEOUT);

  return { status: 'waiting', message: 'UDP listener started; waiting for packets.' };
}

/**
 * IPC-functies die door preload.cjs worden aangeboden.
 */
function registerGT7Handlers() {
  ipcMain.handle('gt7:connect', async () => await startGT7Connection());
  ipcMain.handle('gt7:disconnect', async () => {
    stopGT7Connection();
    return { status: 'disconnected' };
  });
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0f17',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', event => event.preventDefault());

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)
    );
  }
}

app.whenReady().then(() => {
  registerRaceHistoryHandlers();
  registerSettingsHandlers();
  registerGT7Handlers();
  ipcMain.handle('simulation:share-telemetry', (_event, telemetry) => forwardSimulationToRelay(telemetry));
  ipcMain.handle('remote:start', (_event, options) => startRelayConnection(options));
  ipcMain.handle('remote:stop', () => {
    stopRelayConnection();
    return { status: 'disconnected' };
  });
  // Afzonderlijke Engineer IPC: verandert niets aan Driver of GT7 UDP.
  ipcMain.handle('engineer:connect', (_event, options) => startEngineerConnection(options));
  ipcMain.handle('engineer:disconnect', () => stopEngineerConnection());
  ipcMain.handle('engineer:get-status', () => ({
    status: engineerStatus,
    telemetryCount: engineerReceivedCount,
    message: engineerLastError,
  }));
  createWindow();
});

app.on('before-quit', () => {
  stopEngineerConnection();
  stopRelayConnection();
  stopGT7Connection(false);
});
app.on('window-all-closed', () => app.quit());
