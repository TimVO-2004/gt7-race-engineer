
const { contextBridge, ipcRenderer } = require("electron");

/**
 * GT7 Race Engineer — Electron Preload
 *
 * Veilige communicatie tussen React en Electron.
 *
 * React krijgt geen directe toegang tot Node.js,
 * het bestandssysteem, UDP.
 */
contextBridge.exposeInMainWorld("electronAPI", {
  /**
   * RACE HISTORY
   */

  // Haal alle opgeslagen races op.
  getRaceHistory: () => {
    return ipcRenderer.invoke("race-history:list");
  },

  // Sla een afgeronde race op.
  saveRace: (race) => {
    return ipcRenderer.invoke("race-history:save", race);
  },

  // Verwijder een opgeslagen race.
  deleteRace: (raceId) => {
    return ipcRenderer.invoke("race-history:delete", raceId);
  },

  /**
   * SETTINGS
   */

  // Haal de opgeslagen instellingen op.
  getSettings: () => {
    return ipcRenderer.invoke("settings:load");
  },

  // Sla instellingen lokaal op.
  saveSettings: (settings) => {
    return ipcRenderer.invoke("settings:save", settings);
  },

  /**
   * GT7 LIVE TELEMETRY
   */

  // Start de lokale verbinding met de PS5.
  connectGT7: () => {
    return ipcRenderer.invoke("gt7:connect");
  },

  // Stop de lokale verbinding met de PS5.
  disconnectGT7: () => {
    return ipcRenderer.invoke("gt7:disconnect");
  },

  // Ontvang wijzigingen in de GT7-verbindingsstatus.
  onGT7Status: (callback) => {
    const listener = (_event, status) => {
      callback(status);
    };

    ipcRenderer.on("gt7:status", listener);

    return () => {
      ipcRenderer.removeListener("gt7:status", listener);
    };
  },

  // Ontvang gedecodeerde GT7-telemetrie.
  onGT7Telemetry: (callback) => {
    const listener = (_event, telemetry) => {
      callback(telemetry);
    };

    ipcRenderer.on("gt7:telemetry", listener);

    return () => {
      ipcRenderer.removeListener("gt7:telemetry", listener);
    };
  },
});
