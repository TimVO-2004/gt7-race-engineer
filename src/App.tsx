import type { GT7ConnectionStatus, GT7StatusEvent, RemoteConnectionStatus } from "./types/electron"
import TelemetryCard from "./components/TelemetryCard"
import Sharing from "./cloud/Sharing"
import type {Sample} from "./cloud/frame"
import {formatLapTime} from "./lapTime"
import RaceHistory from "./components/RaceHistory";
import { useEffect, useRef, useState } from "react";
import type { SavedRace } from "./types/raceHistory";
import Settings from "./components/Settings";
import { DEFAULT_SETTINGS, type AppSettings } from "./types/settings";

import { lazy, Suspense } from "react"
import type { TelemetrySample } from "./components/TelemetryGraphs"

import RaceStrategy, {
  type FuelLapRecord,
} from "./components/RaceStrategy";

import LapTimeAnalysis, {
  type LapRecord,
} from "./components/LapTimeAnalysis";

import PitstopStrategy from "./components/PitstopStrategy";
import RaceEngineerMessages from "./components/RaceEngineerMessages";

import {
  createEngineerState,
  createSessionStartMessage,
  processEngineerMessages,
  type EngineerMessage,
} from "./engineer/messageEngine";

import {
  createInitialTelemetry,
  generateTelemetry,
  getCompletedLaps,
  getLapEndTime,
  SIMULATED_LAP_TIMES,
  RACE_DURATION,
} from "./simulation/telemetry";

import "./App.css";

// Beschikbare tabbladen.
type AppTab =
  | "dashboard"
  | "strategy"
  | "coaching"
  | "history"
  | "settings";

const TelemetryGraphs = lazy(() => import("./components/TelemetryGraphs"))

const HISTORY_DURATION = 60;
const MAX_MESSAGES = 100;



/** Controleer IPC-data voordat deze in React wordt gebruikt. */
function isSample(value: unknown): value is Sample {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Record<string, unknown>;
  return ["speed", "rpm", "fuel", "throttle", "brake", "fuelCapacity", "currentLap", "totalLaps", "lastLapMs", "bestLapMs"].every(
    (key) => typeof data[key] === "number" && Number.isFinite(data[key])
  ) && (typeof data.gear === "number" || typeof data.gear === "string");
}


/**
 * Hoofdcomponent van de GT7 Race Engineer.
 *
 * De simulatie wordt hier beheerd, zodat deze
 * actief blijft wanneer de gebruiker wisselt
 * tussen de verschillende tabbladen.
 */
function App() {
  // Verhoog deze waarde wanneer de racegeschiedenis vernieuwd moet worden.
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  // Centrale instellingen voor alle strategiecomponenten.
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS });

  // Status van de echte GT7 UDP-verbinding, los van de simulatie.
  const [gt7Status, setGT7Status] = useState<GT7ConnectionStatus>("disconnected");
  const [gt7PacketCount, setGT7PacketCount] = useState(0);
  const [gt7Message, setGT7Message] = useState("");
  const [gt7Busy, setGT7Busy] = useState(false);
  // Live-modus staat los van de bestaande simulatie.
  const [liveMode, setLiveMode] = useState(false);
  const [liveTelemetry, setLiveTelemetry] = useState<Sample | null>(null);
  const liveModeRef = useRef(false);

  /**
   * REMOTE SHARING — DRIVER MODE
   *
   * Deze WebSocket-verbinding staat los van de UDP-verbinding met de PS5.
   * Daardoor kunnen we de lokale relayserver ook testen als GT7 op waiting staat.
   */
  const [remoteStatus, setRemoteStatus] = useState<RemoteConnectionStatus>("disconnected");
  const [remoteMessage, setRemoteMessage] = useState("");
  const [remoteBusy, setRemoteBusy] = useState(false);

  // Relay-instellingen blijven alleen tijdens deze app-sessie in het geheugen.
  const [relayUrl, setRelayUrl] = useState("ws://127.0.0.1:8765/telemetry");
  const [driverCode, setDriverCode] = useState("");
  const [engineerCode, setEngineerCode] = useState("");

  // Statusberichten vanuit Electron ontvangen en de listener netjes opruimen.
  useEffect(() => {
    const unsubscribe = window.electronAPI.onRemoteStatus((event) => {
      setRemoteStatus(event.status);
      setRemoteMessage(event.message ?? "");
    });
    return unsubscribe;
  }, []);

  // Maak verbinding met de lokale relayserver als Driver.
  async function startRemoteSharing() {
    if (!relayUrl.trim() || !driverCode.trim()) {
      setRemoteMessage("Enter the relay URL and Driver Code.");
      return;
    }
    setRemoteBusy(true);
    setRemoteMessage("");
    try {
      const result = await window.electronAPI.startRemoteSharing(relayUrl.trim(), driverCode.trim());
      setRemoteStatus(result.status as RemoteConnectionStatus);
      if (result.message) setRemoteMessage(result.message);
    } catch (error) {
      setRemoteStatus("error");
      setRemoteMessage(error instanceof Error ? error.message : "Remote connection failed.");
    } finally {
      setRemoteBusy(false);
    }
  }

  // Stop uitsluitend de relayverbinding, zonder de PS5-verbinding te sluiten.
  async function stopRemoteSharing() {
    setRemoteBusy(true);
    try {
      const result = await window.electronAPI.stopRemoteSharing();
      setRemoteStatus(result.status as RemoteConnectionStatus);
      setRemoteMessage(result.message ?? "Remote sharing stopped.");
    } catch (error) {
      setRemoteStatus("error");
      setRemoteMessage(error instanceof Error ? error.message : "Stopping remote sharing failed.");
    } finally {
      setRemoteBusy(false);
    }
  }

  /**
   * REMOTE ENGINEER MODE
   *
   * Ontvangt de telemetrie van een Driver via de relayserver.
   * De Engineer heeft geen eigen PS5 nodig.
   */
  const [engineerStatus, setEngineerStatus] = useState<RemoteConnectionStatus>("disconnected");
  const [engineerMessage, setEngineerMessage] = useState("");
  const [engineerBusy, setEngineerBusy] = useState(false);
  const [engineerTelemetry, setEngineerTelemetry] = useState<import("./types/electron").EngineerTelemetry | null>(null);
  const [engineerReceivedCount, setEngineerReceivedCount] = useState(0);

  // Status en ontvangen gegevens blijven actief bij het wisselen van tabbladen.
  useEffect(() => {
    let mounted = true;
    const unsubscribeStatus = window.electronAPI.onEngineerStatus((event) => {
      setEngineerStatus(event.status);
      setEngineerMessage(event.message ?? "");
      if (event.status === "disconnected" || event.status === "error") {
        setEngineerTelemetry(null);
      }
    });
    const unsubscribeTelemetry = window.electronAPI.onEngineerTelemetry((data) => {
      if (data && typeof data === "object" && !Array.isArray(data)) {
        setEngineerTelemetry(data);
        setEngineerReceivedCount((count) => count + 1);
      }
    });
    void window.electronAPI.getEngineerStatus().then((event) => {
      if (!mounted) return;
      setEngineerStatus(event.status);
      setEngineerMessage(event.message ?? "");
    }).catch((error) => {
      console.error("Unable to read Engineer status:", error);
    });
    return () => {
      mounted = false;
      unsubscribeStatus();
      unsubscribeTelemetry();
    };
  }, []);

  // Engineer Mode is een aparte weergave, onafhankelijk van de Driver-relay.
  const engineerMode = engineerStatus === "connecting" || engineerStatus === "connected";

  async function connectEngineer() {
    if (!relayUrl.trim() || !engineerCode.trim()) {
      setEngineerMessage("Enter the relay URL and Engineer Code.");
      return;
    }
    setEngineerBusy(true);
    setEngineerMessage("");
    setEngineerTelemetry(null);
    setEngineerReceivedCount(0);
    // Stop alleen een eventuele simulatie; bewaar de racegeschiedenis.
    setIsSimulating(false);
    try {
      const result = await window.electronAPI.connectEngineer(relayUrl.trim(), engineerCode.trim());
      setEngineerStatus(result.status as RemoteConnectionStatus);
      if (result.message) setEngineerMessage(result.message);
    } catch (error) {
      setEngineerStatus("error");
      setEngineerMessage(error instanceof Error ? error.message : "Engineer connection failed.");
    } finally {
      setEngineerBusy(false);
    }
  }

  async function disconnectEngineer() {
    setEngineerBusy(true);
    try {
      const result = await window.electronAPI.disconnectEngineer();
      setEngineerStatus(result.status as RemoteConnectionStatus);
      setEngineerMessage(result.message ?? "Engineer disconnected.");
      setEngineerTelemetry(null);
    } catch (error) {
      setEngineerStatus("error");
      setEngineerMessage(error instanceof Error ? error.message : "Engineer disconnect failed.");
    } finally {
      setEngineerBusy(false);
    }
  }

  // Ontvang maximaal de reeds door Electron begrensde live-updates.
  useEffect(() => {
    const unsubscribe = window.electronAPI.onGT7Telemetry((data: unknown) => {
      if (liveModeRef.current && isSample(data)) {
        setLiveTelemetry(data);
      }
    });
    return unsubscribe;
  }, []);


  // Luister naar statusberichten vanuit het Electron-hoofdproces.
  useEffect(() => {
    const unsubscribe = window.electronAPI.onGT7Status((event: GT7StatusEvent) => {
      setGT7Status(event.status);
      if (typeof event.packetCount === "number") {
        setGT7PacketCount(event.packetCount);
      }
      if (event.message) setGT7Message(event.message);
    });
    return unsubscribe;
  }, []);

  // Start de UDP-ontvanger. Dit schakelt nog niet over naar live dashboarddata.
  async function connectPS5() {
    setGT7Busy(true);
    setGT7Message("");
    // Voorkom dat gesimuleerde waarden livegegevens overschrijven.
    setIsSimulating(false);
    liveModeRef.current = true;
    setLiveMode(true);
    setLiveTelemetry(null);
    try {
      const result = await window.electronAPI.connectGT7();
      setGT7Status(result.status as GT7ConnectionStatus);
      if (result.message) setGT7Message(result.message);
    } catch (error) {
      liveModeRef.current = false;
      setLiveMode(false);
      setGT7Status("error");
      setGT7Message(error instanceof Error ? error.message : "GT7 connection failed.");
    } finally {
      setGT7Busy(false);
    }
  }

  // Stop de UDP-verbinding zonder de bestaande simulatie te wijzigen.
  async function disconnectPS5() {
    setGT7Busy(true);
    try {
      await window.electronAPI.disconnectGT7();
      liveModeRef.current = false;
      setLiveMode(false);
      setLiveTelemetry(null);
      setTelemetry(createInitialTelemetry());
      setGT7Status("disconnected");
      setGT7PacketCount(0);
      setGT7Message("Disconnected from GT7.");
    } catch (error) {
      setGT7Message(error instanceof Error ? error.message : "Disconnect failed.");
    } finally {
      setGT7Busy(false);
    }
  }

  // Actief tabblad.
  const [activeTab, setActiveTab] =
    useState<AppTab>("dashboard");

  // Simulatie en telemetrie.
  const [isSimulating, setIsSimulating] = useState(false);
  const [telemetry, setTelemetry] = useState(
    createInitialTelemetry
  );

  // Geschiedenis voor analyses.
  const [history, setHistory] = useState<TelemetrySample[]>([]);
  const [fuelHistory, setFuelHistory] = useState<
    FuelLapRecord[]
  >([]);
  const [lapHistory, setLapHistory] = useState<LapRecord[]>([]);

  // Berichten van de Race Engineer.
  const [messages, setMessages] = useState<
    EngineerMessage[]
  >([]);

  // Interne gegevens van de simulatie.
  const startTimeRef = useRef(0);
  const lapStartFuelRef = useRef(
    createInitialTelemetry().fuel
  );
  const lastCompletedLapRef = useRef(0);
  const engineerStateRef = useRef(createEngineerState());
  // Voorkom dat dezelfde racesessie meerdere keren wordt opgeslagen.
  const raceSavedRef = useRef(false);

  /** Laad de opgeslagen instellingen bij het openen van de applicatie. */
  useEffect(() => {
    let active = true;

    async function loadAppSettings() {
      try {
        const savedSettings = await window.electronAPI.getSettings();
        if (active) setSettings(savedSettings);
      } catch (error) {
        console.error("Failed to load app settings:", error);
      }
    }

    void loadAppSettings();
    return () => { active = false; };
  }, []);

  /**
   * Voeg berichten toe aan het overzicht.
   * De nieuwste meldingen komen bovenaan.
   */
  function addMessages(newMessages: EngineerMessage[]) {
    if (newMessages.length === 0) {
      return;
    }

    setMessages((previous) =>
      [
        ...newMessages.slice().reverse(),
        ...previous,
      ].slice(0, MAX_MESSAGES)
    );
  }

  /**
   * Start of stop een simulatiesessie.
   */
  function toggleSimulation() {
    // Tijdens een liveverbinding is simulatie niet beschikbaar.
    if (liveMode || engineerMode) return;
    if (isSimulating) {
      setIsSimulating(false);
      setTelemetry(createInitialTelemetry());
      setHistory([]);
      setFuelHistory([]);
      setLapHistory([]);
      setMessages([]);
      engineerStateRef.current = createEngineerState();
      return;
    }

    // Een nieuwe simulatie mag opnieuw worden opgeslagen.
    raceSavedRef.current = false;
    startTimeRef.current = performance.now();
    lapStartFuelRef.current =
      createInitialTelemetry().fuel;
    lastCompletedLapRef.current = 0;
    engineerStateRef.current = createEngineerState();

    setTelemetry(createInitialTelemetry());
    setHistory([]);
    setFuelHistory([]);
    setLapHistory([]);
    setMessages([createSessionStartMessage()]);

    setIsSimulating(true);
  }

  
/**
 * Sla een afgeronde simulatie op via Electron.
 *
 * De gegevens worden als JSON bewaard in de
 * gebruikersdatamap van de applicatie.
 */
async function saveCompletedRace(
  finalTelemetry: ReturnType<typeof generateTelemetry>
) {
  // Controleer of alle rondetijden beschikbaar zijn.
  const laps = SIMULATED_LAP_TIMES.map((lapTimeMs, index) => {
    const lapNumber = index + 1;

    // Bepaal het brandstofniveau aan het begin van de ronde.
    const startTime =
      lapNumber === 1 ? 0 : getLapEndTime(lapNumber - 1);

    const endTime = getLapEndTime(lapNumber);

    const startingFuel = generateTelemetry(startTime).fuel;
    const endingFuel = generateTelemetry(endTime).fuel;

    return {
      lap: lapNumber,
      lapTimeMs,
      fuelUsed: Math.max(0, startingFuel - endingFuel),
    };
  });

  // Bereken de totale racetijd.
  const totalTimeMs = laps.reduce(
    (total, lap) => total + lap.lapTimeMs,
    0
  );

  // Bereken de totale hoeveelheid verbruikte brandstof.
  const totalFuelUsed = laps.reduce(
    (total, lap) => total + lap.fuelUsed,
    0
  );

  // Stel de gegevens van de opgeslagen race samen.
  const savedRace: SavedRace = {
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    source: "simulation",

    totalLaps: finalTelemetry.totalLaps,
    completedLaps: laps.length,

    totalTimeMs,

    bestLapMs: Math.min(
      ...laps.map((lap) => lap.lapTimeMs)
    ),

    averageLapMs: totalTimeMs / laps.length,

    startingFuel: createInitialTelemetry().fuel,
    remainingFuel: finalTelemetry.fuel,
    totalFuelUsed,

    laps,
  };

  try {
    // Verstuur de racegegevens naar het Electron-hoofdproces.
    await window.electronAPI.saveRace(savedRace);

    // Laat Race History de nieuwe gegevens ophalen.
    setHistoryRefreshKey((previous) => previous + 1);

    console.log("Race successfully saved:", savedRace.id);
  } catch (error) {
    console.error("Failed to save race:", error);
  }
}


  /**
   * Simuleer nieuwe telemetrie elke 100 ms.
   *
   * Deze useEffect staat in App en niet in
   * een afzonderlijk tabblad. Daardoor loopt
   * de simulatie door tijdens navigatie.
   */
  useEffect(() => {
    if (!isSimulating) {
      return;
    }

    const interval = window.setInterval(() => {
      const elapsedSeconds = Math.min(
        (performance.now() - startTimeRef.current) / 1000,
        RACE_DURATION
      );

      const newTelemetry =
        generateTelemetry(elapsedSeconds);

      setTelemetry(newTelemetry);

      // Bewaar de laatste 60 seconden.
      const sample: TelemetrySample = {
        time: Number(elapsedSeconds.toFixed(2)),
        speed: newTelemetry.speed,
        rpm: newTelemetry.rpm,
        throttle: newTelemetry.throttle,
        brake: newTelemetry.brake,
      };

      setHistory((previous) => {
        const minimumTime =
          elapsedSeconds - HISTORY_DURATION;

        return [
          ...previous.filter(
            (point) => point.time >= minimumTime
          ),
          sample,
        ];
      });

      // Verwerk nieuwe afgeronde ronden.
      const completedLaps =
        getCompletedLaps(elapsedSeconds);

      const newLapRecords: LapRecord[] = [];
      const newFuelRecords: FuelLapRecord[] = [];

      while (
        lastCompletedLapRef.current < completedLaps
      ) {
        const lapNumber =
          lastCompletedLapRef.current + 1;

        const lapTimeMs =
          SIMULATED_LAP_TIMES[lapNumber - 1];

        newLapRecords.push({
          lap: lapNumber,
          lapTimeMs,
        });

        const lapEndTime =
          getLapEndTime(lapNumber);

        const lapEndFuel =
          generateTelemetry(lapEndTime).fuel;

        const fuelUsed =
          lapStartFuelRef.current - lapEndFuel;

        if (fuelUsed > 0) {
          newFuelRecords.push({
            lap: lapNumber,
            fuelUsed,
          });
        }

        lapStartFuelRef.current = lapEndFuel;
        lastCompletedLapRef.current = lapNumber;
      }

      if (newLapRecords.length > 0) {
        setLapHistory((previous) => [
          ...previous,
          ...newLapRecords,
        ]);
      }

      if (newFuelRecords.length > 0) {
        setFuelHistory((previous) => [
          ...previous,
          ...newFuelRecords,
        ]);
      }

      /**
       * Bouw de actuele rondegegevens op voor
       * de berichtenengine.
       */
      const currentLapHistory: LapRecord[] = [];
      const currentFuelHistory: FuelLapRecord[] = [];

      for (
        let lap = 1;
        lap <= lastCompletedLapRef.current;
        lap++
      ) {
        currentLapHistory.push({
          lap,
          lapTimeMs:
            SIMULATED_LAP_TIMES[lap - 1],
        });

        const startFuel = generateTelemetry(
          lap === 1
            ? 0
            : getLapEndTime(lap - 1)
        ).fuel;

        const endFuel = generateTelemetry(
          getLapEndTime(lap)
        ).fuel;

        const used = startFuel - endFuel;

        if (used > 0) {
          currentFuelHistory.push({
            lap,
            fuelUsed: used,
          });
        }
      }

      // Controleer of de race is afgelopen.
      const raceFinished =
        elapsedSeconds >= RACE_DURATION;

const result = processEngineerMessages(
  newTelemetry,
  currentLapHistory,
  currentFuelHistory,
  engineerStateRef.current,
  raceFinished,
  settings
);

      engineerStateRef.current = result.state;
      addMessages(result.messages);

// Sla de race precies één keer op wanneer de finish is bereikt.
if (raceFinished) {
  if (!raceSavedRef.current) {
    raceSavedRef.current = true;

    void saveCompletedRace(newTelemetry);
  }

  setIsSimulating(false);
}
    }, settings.telemetryUpdateInterval);

    return () => window.clearInterval(interval);
  }, [isSimulating, settings]);

  // Gemiddelde rondetijd.
  const averageLapMs =
    lapHistory.length > 0
      ? lapHistory.reduce(
          (sum, lap) => sum + lap.lapTimeMs,
          0
        ) / lapHistory.length
      : 0;

  // Livegegevens alleen tonen wanneer de decoder geldige data heeft geleverd.
  const liveReady = liveMode && gt7Status === "connected" && liveTelemetry !== null;
  const displaySpeed = engineerMode ? (engineerStatus === "connected" ? engineerTelemetry?.speed ?? "—" : "—") : liveMode ? (liveReady ? liveTelemetry!.speed : "—") : telemetry.speed;
  const displayRpm = engineerMode ? (engineerStatus === "connected" ? engineerTelemetry?.rpm ?? "—" : "—") : liveMode ? (liveReady ? liveTelemetry!.rpm : "—") : telemetry.rpm;
  const displayGear = engineerMode ? (engineerStatus === "connected" ? engineerTelemetry?.gear ?? "—" : "—") : liveMode ? (liveReady ? liveTelemetry!.gear : "—") : telemetry.gear;
  const displayFuel = engineerMode ? (engineerStatus === "connected" && typeof engineerTelemetry?.fuel === "number" ? engineerTelemetry.fuel.toFixed(1) : "—") : liveMode ? (liveReady ? liveTelemetry!.fuel.toFixed(1) : "—") : telemetry.fuel.toFixed(1);
  const displayThrottle = engineerMode ? (engineerStatus === "connected" ? Math.max(0, Math.min(100, engineerTelemetry?.throttle ?? 0)) : 0) : liveMode ? (liveReady ? Math.max(0, Math.min(100, liveTelemetry!.throttle)) : 0) : telemetry.throttle;
  const displayBrake = engineerMode ? (engineerStatus === "connected" ? Math.max(0, Math.min(100, engineerTelemetry?.brake ?? 0)) : 0) : liveMode ? (liveReady ? Math.max(0, Math.min(100, liveTelemetry!.brake)) : 0) : telemetry.brake;

  return (
    <main className="app">
      {/* Algemene header */}
      <header className="header">
        <div>
          <span className="subtitle">
            GT7 TELEMETRY SYSTEM
          </span>

          <h1>Race Engineer</h1>
          <p>Advanced Racing Assistant</p>
        </div>

        <div className="connection-status">
          <span className="status-dot" />
          {engineerMode
            ? `Engineer: ${engineerStatus}`
            : gt7Status === "connected"
            ? "GT7 Connected"
            : isSimulating
              ? "Simulation Running"
              : `GT7: ${gt7Status}`}
        </div>
      </header>

      {/* Werkende navigatie */}
      <nav className="navigation">
        {(
          [
            ["dashboard", "Dashboard"],
            ["strategy", "Strategy"],
            ["coaching", "Coaching"],
            ["history", "Race History"],
            ["settings", "Settings"],
          ] as const
        ).map(([tab, label]) => (
          <button
            key={tab}
            className={
              activeTab === tab ? "active" : ""
            }
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div hidden={activeTab !== "dashboard"}>
        <Sharing sample={engineerMode ? null : liveMode ? (liveReady ? liveTelemetry : null) : isSimulating ? telemetry : null} simulated={!liveMode}/>
      </div>

      {/* Simulatiebediening op Dashboard */}
      {activeTab === "dashboard" && (
        <>
          <section className="panel connection-panel">
            <div>
              <h2>Telemetry Connection</h2>
              <p>
                Connect to GT7 or use simulation mode.
              </p>
            </div>

            <div className="connection-actions">
              <button
                disabled={engineerMode || gt7Busy || gt7Status === "connecting" || gt7Status === "waiting" || gt7Status === "connected"}
                onClick={() => void connectPS5()}
              >
                {gt7Busy && gt7Status !== "connected" ? "Connecting..." : "Connect PS5"}
              </button>
              <button
                disabled={gt7Busy || gt7Status === "disconnected"}
                onClick={() => void disconnectPS5()}
              >
                Disconnect
              </button>

              <button
                className="simulation-button"
                disabled={liveMode || engineerMode}
                onClick={toggleSimulation}
              >
                {isSimulating
                  ? "Stop Simulation"
                  : "Start Simulation"}
              </button>
            </div>
            {/* Status en aantal ontvangen pakketten van de PS5. */}
            <p role="status">
              GT7 connection: <strong>{gt7Status}</strong>
              {" | "}Packets received: <strong>{gt7PacketCount}</strong>
            </p>
            {gt7Message && <p>{gt7Message}</p>}
            {liveMode && !liveReady && <p>Waiting for decoded GT7 telemetry...</p>}
            {liveReady && <p>LIVE GT7 — speed, RPM, gear, fuel and pedals</p>}
          </section>

          {/* Gedeelde relay-URL voor Driver en Engineer. */}
          <section className="panel connection-panel" aria-label="Relay Settings">
            <div>
              <h2>Relay Server Settings</h2>
              <p>Local testing only. Enter the relay address and your role-specific access code below.</p>
            </div>
            <label htmlFor="relay-url">Relay Server URL</label>
            <input
              id="relay-url"
              type="url"
              value={relayUrl}
              onChange={(event) => setRelayUrl(event.target.value)}
              disabled={remoteStatus === "connecting" || remoteStatus === "connected" || engineerMode}
              autoComplete="off"
              spellCheck={false}
              style={{ width: "100%", maxWidth: 540, boxSizing: "border-box" }}
            />
          </section>

          {/* Remote Sharing is optioneel en heeft een eigen verbinding. */}
          <section className="panel connection-panel" aria-label="Remote Sharing">
            <div>
              <h2>Remote Sharing — Driver</h2>
              <p>Share live GT7 telemetry through your local relay server.</p>
            </div>

            <label htmlFor="driver-code">Driver Code</label>
            <input
              id="driver-code"
              type="password"
              value={driverCode}
              onChange={(event) => setDriverCode(event.target.value)}
              disabled={remoteBusy || remoteStatus === "connecting" || remoteStatus === "connected"}
              placeholder="Enter your Driver Code"
              autoComplete="off"
              spellCheck={false}
              style={{ width: "100%", maxWidth: 540, boxSizing: "border-box" }}
            />
            <div className="connection-actions">
              <button
                disabled={remoteBusy || remoteStatus === "connecting" || remoteStatus === "connected"}
                onClick={() => void startRemoteSharing()}
              >
                {remoteStatus === "connecting" ? "Connecting..." : "Start Remote Sharing"}
              </button>
              <button
                disabled={remoteBusy || remoteStatus === "disconnected"}
                onClick={() => void stopRemoteSharing()}
              >
                Stop Remote Sharing
              </button>
            </div>

            <p role="status">
              Relay connection: <strong>{remoteStatus}</strong>
            </p>
            {remoteMessage && <p>{remoteMessage}</p>}
            {remoteStatus === "connected" && gt7Status !== "connected" && (
              <p>Relay connected. Waiting for live GT7 telemetry before sending data.</p>
            )}
            <p>Local testing only — do not expose this test relay to the internet.</p>
          </section>

          {/* Remote Engineer gebruikt dezelfde app, maar een aparte verbinding. */}
          <section className="panel connection-panel" aria-label="Remote Engineer">
            <div>
              <h2>Remote Engineer — Receiver</h2>
              <p>Receive live telemetry from a Driver through the local relay server.</p>
            </div>
            <label htmlFor="engineer-code">Engineer Code</label>
            <input
              id="engineer-code"
              type="password"
              value={engineerCode}
              onChange={(event) => setEngineerCode(event.target.value)}
              disabled={engineerBusy || liveMode || engineerMode}
              placeholder="Enter your Engineer Code"
              autoComplete="off"
              spellCheck={false}
              style={{ width: "100%", maxWidth: 540, boxSizing: "border-box" }}
            />
            <div className="connection-actions">
              <button
                disabled={engineerBusy || liveMode || engineerMode}
                onClick={() => void connectEngineer()}
              >
                {engineerStatus === "connecting" ? "Connecting..." : "Connect as Engineer"}
              </button>
              <button
                disabled={engineerBusy || engineerStatus === "disconnected"}
                onClick={() => void disconnectEngineer()}
              >
                Disconnect Engineer
              </button>
            </div>
            <p role="status">
              Engineer connection: <strong>{engineerStatus}</strong>
              {" | "}Updates received: <strong>{engineerReceivedCount}</strong>
            </p>
            {engineerMessage && <p>{engineerMessage}</p>}
            {engineerStatus === "connected" && !engineerTelemetry && (
              <p>Connected to relay. Waiting for Driver telemetry...</p>
            )}
            <p>Local testing only — do not expose this test relay to the internet.</p>
          </section>

          {/* Live telemetrie */}
          <section className="telemetry-grid">
            <TelemetryCard
              title="SPEED"
              value={displaySpeed}
              unit="km/h"
            />

            <TelemetryCard
              title="ENGINE RPM"
              value={displayRpm}
            />

            <TelemetryCard
              title="GEAR"
              value={displayGear}
            />

            <TelemetryCard
              title="FUEL"
              value={displayFuel}
              unit="L"
            />

            <TelemetryCard
              title="CURRENT LAP"
              value={engineerMode ? (engineerTelemetry?.currentLap !== undefined && engineerTelemetry?.totalLaps !== undefined ? `${engineerTelemetry.currentLap} / ${engineerTelemetry.totalLaps}` : "—") : liveMode ? (liveReady && liveTelemetry!.currentLap !== undefined && liveTelemetry!.totalLaps !== undefined ? `${liveTelemetry!.currentLap} / ${liveTelemetry!.totalLaps}` : "—") : `${telemetry.currentLap} / ${telemetry.totalLaps}`}
            />

            <TelemetryCard
              title="POSITION"
              value={liveMode || engineerMode ? "—" : `${telemetry.position} / ${telemetry.totalCars}`}
            />

            <TelemetryCard
              title="LAST LAP"
              value={liveMode || engineerMode ? "—" : formatLapTime(telemetry.lastLapMs)}
            />

            <TelemetryCard
              title="BEST LAP"
              value={liveMode || engineerMode ? "—" : formatLapTime(telemetry.bestLapMs)}
            />

            <TelemetryCard
              title="AVERAGE LAP"
              value={liveMode || engineerMode ? "—" : formatLapTime(averageLapMs)}
            />
          </section>

          {/* Pedaalinputs en bandentemperaturen */}
          <section className="bottom-grid">
            <div className="panel">
              <h2>Pedal Inputs</h2>

              <div className="pedal">
                <div className="pedal-label">
                  <span>Throttle</span>
                  <span>{displayThrottle}%</span>
                </div>

                <div className="pedal-track">
                  <div
                    className="pedal-fill throttle"
                    style={{
                      width: `${displayThrottle}%`,
                    }}
                  />
                </div>
              </div>

              <div className="pedal">
                <div className="pedal-label">
                  <span>Brake</span>
                  <span>{displayBrake}%</span>
                </div>

                <div className="pedal-track">
                  <div
                    className="pedal-fill brake"
                    style={{
                      width: `${displayBrake}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="panel">
              <h2>Tyre Temperatures</h2>

              <div className="tyre-grid">
                {!liveMode && !engineerMode && ["FL", "FR", "RL", "RR"].map(
                  (tyre, index) => (
                    <div className="tyre" key={tyre}>
                      <span>{tyre}</span>

                      <strong>
                        {telemetry.tyreTemperatures[
                          index
                        ].toFixed(1)}
                        °C
                      </strong>
                    </div>
                  )
                )}
                {(liveMode || engineerMode) && <p>Live tyre temperatures not available yet.</p>}
              </div>
            </div>
          </section>

          {/* Tekstmeldingen */}
          {!liveMode && !engineerMode && <RaceEngineerMessages
            messages={messages}
            onClear={() => setMessages([])}
          />}
        </>
      )}

      {/* Strategy-tabblad */}
      {activeTab === "strategy" && (
        <div className="tab-content">
          <div className="tab-heading">
            <h2>Race Strategy</h2>
            <p>
              Fuel consumption and pitstop planning
            </p>
          </div>

          {(liveMode || engineerMode) ? (
            <p>Live strategy calculations are not enabled yet. Disconnect GT7 to use simulation strategy.</p>
          ) : <>
          <RaceStrategy
            telemetry={telemetry}
            fuelHistory={fuelHistory}
          />

          <PitstopStrategy
            telemetry={telemetry}
            fuelHistory={fuelHistory}
            completedLaps={lapHistory.length}
            settings={settings}
          />
          </>}
        </div>
      )}

      {/* Coaching-tabblad */}
      {activeTab === "coaching" && (
        <div className="tab-content">
          <div className="tab-heading">
            <h2>Driver Coaching</h2>
            <p>
              Lap time analysis and driving telemetry
            </p>
          </div>

          {(liveMode || engineerMode) ? (
            <p>Live lap analysis and graphs are not enabled yet. Disconnect GT7 to use simulation coaching.</p>
          ) : <>
          <LapTimeAnalysis laps={lapHistory} />

          <Suspense fallback={<p>Loading graphs?</p>}>
            <TelemetryGraphs history={history} />
          </Suspense>
          </>}
        </div>
      )}

{/* Race History-tabblad */}
{activeTab === "history" && (
  <div className="tab-content">
    <RaceHistory refreshKey={historyRefreshKey} />
  </div>
)}

{/* Settings-tabblad */}
{activeTab === "settings" && (
  <div className="tab-content">
    <Settings onSettingsSaved={setSettings} />
  </div>
)}

      {/* Footer */}
      <footer className="footer">
        GT7 Race Engineer — Phase 1
      </footer>
    </main>
  );
}

export default App;
