
const { contextBridge, ipcRenderer } = require("electron");

/**
 * GT7 Race Engineer — Electron Preload
 *
 * Veilige communicatie tussen React en Electron.
 *
 * React krijgt geen directe toegang tot Node.js,
 * het bestandssysteem, UDP of WebSocket.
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

  /**
   * REMOTE SHARING — DRIVER MODE
   *
   * De Driver verstuurt gedecodeerde telemetrie
   * naar de relayserver.
   *
   * React geeft de URL en Driver Code door.
   * Electron beheert de WebSocket-verbinding.
   */

  // Start de Driver-verbinding met URL en toegangscode.
  startRemoteSharing: (url, code) => {
    return ipcRenderer.invoke("remote:start", {
      url,
      code,
    });
  },

  // Stop uitsluitend de Driver-relayverbinding.
  stopRemoteSharing: () => {
    return ipcRenderer.invoke("remote:stop");
  },

  // Ontvang wijzigingen in de Driver-verbindingsstatus.
  onRemoteStatus: (callback) => {
    const listener = (_event, status) => {
      callback(status);
    };

    ipcRenderer.on("remote:status", listener);

    return () => {
      ipcRenderer.removeListener("remote:status", listener);
    };
  },

  /**
   * SIMULATION TELEMETRY SHARING
   *
   * React kan gesimuleerde racegegevens naar
   * het Electron-hoofdproces versturen.
   *
   * Electron bepaalt of deze gegevens naar
   * de relayserver mogen worden doorgestuurd.
   */

  // Verstuur een gesimuleerde telemetrie-update.
  sendSimulationTelemetry: (telemetry) => {
    return ipcRenderer.invoke(
      "remote:simulation-telemetry",
      telemetry
    );
  },

  /**
   * REMOTE ENGINEER MODE
   *
   * De Engineer ontvangt telemetrie van
   * een Driver via de relayserver.
   *
   * React geeft de URL en Engineer Code door.
   * De verbinding wordt beheerd door main.cjs.
   */

  // Start de Engineer-verbinding met URL en toegangscode.
  connectEngineer: (url, code) => {
    return ipcRenderer.invoke("engineer:connect", {
      url,
      code,
    });
  },

  // Verbreek uitsluitend de Engineer-verbinding.
  disconnectEngineer: () => {
    return ipcRenderer.invoke("engineer:disconnect");
  },

  // Haal de actuele Engineer-verbindingsstatus op.
  getEngineerStatus: () => {
    return ipcRenderer.invoke("engineer:get-status");
  },

  // Ontvang wijzigingen in de Engineer-verbindingsstatus.
  onEngineerStatus: (callback) => {
    const listener = (_event, status) => {
      callback(status);
    };

    ipcRenderer.on("engineer:status", listener);

    return () => {
      ipcRenderer.removeListener(
        "engineer:status",
        listener
      );
    };
  },

  // Ontvang telemetrie van de externe Driver.
  onEngineerTelemetry: (callback) => {
    const listener = (_event, telemetry) => {
      callback(telemetry);
    };

    ipcRenderer.on("engineer:telemetry", listener);

    return () => {
      ipcRenderer.removeListener(
        "engineer:telemetry",
        listener
      );
    };
  },
});
