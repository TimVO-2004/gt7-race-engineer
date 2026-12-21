
import type { SavedRace } from "./raceHistory";
import type { AppSettings } from "./settings";

/**
 * Mogelijke verbindingsstatussen van GT7.
 */
export type GT7ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "waiting"
  | "connected"
  | "error";

/**
 * Informatie over de lokale PS5-verbinding.
 */
export interface GT7StatusEvent {
  status: GT7ConnectionStatus;

  // Aantal ontvangen UDP-pakketten.
  packetCount?: number;

  // Tijdstip van het laatst ontvangen pakket.
  lastPacketAt?: number | null;

  // Informatiebericht of foutmelding.
  message?: string;
}

/**
 * Mogelijke statussen van de Remote Sharing-verbinding.
 *
 * Deze verbinding staat los van de PS5-verbinding.
 */
export type RemoteConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

/**
 * Statusinformatie van de Driver-relayverbinding.
 */
export interface RemoteStatusEvent {
  status: RemoteConnectionStatus;

  // Informatiebericht of foutmelding.
  message?: string;

  // Aantal naar de relay verstuurde updates.
  telemetryCount?: number;
}

/**
 * Statusinformatie van de Engineer-verbinding.
 *
 * De Engineer ontvangt telemetrie via de relayserver
 * en heeft hiervoor geen lokale PS5 nodig.
 */
export interface EngineerStatusEvent {
  status: RemoteConnectionStatus;

  // Informatiebericht of foutmelding.
  message?: string;

  // Aantal ontvangen telemetrie-updates.
  telemetryCount?: number;
}

/**
 * Telemetrie die de Engineer van een Driver ontvangt.
 *
 * Alle velden zijn optioneel omdat alleen beschikbare
 * en geldige waarden worden doorgestuurd.
 */
export interface EngineerTelemetry {
  speed?: number;
  rpm?: number;
  gear?: number | string;
  fuel?: number;
  throttle?: number;
  brake?: number;
  currentLap?: number;
  totalLaps?: number;
}

/**
 * Resultaat van het doorsturen van simulatietelemetrie.
 */
export interface SimulationTelemetryResult {
  sent: boolean;
  reason?: string;
}

/**
 * Beschikbare functies van de Electron API.
 *
 * Deze functies worden via preload.cjs
 * beschikbaar gemaakt aan React.
 */
interface ElectronAPI {
  /**
   * SETTINGS
   */

  // Opgeslagen instellingen ophalen.
  getSettings: () => Promise<AppSettings>;

  // Instellingen lokaal opslaan.
  saveSettings: (
    settings: AppSettings
  ) => Promise<AppSettings>;

  /**
   * RACE HISTORY
   */

  // Alle opgeslagen races ophalen.
  getRaceHistory: () => Promise<SavedRace[]>;

  // Een afgeronde racesessie opslaan.
  saveRace: (
    race: SavedRace
  ) => Promise<SavedRace[]>;

  // Een opgeslagen racesessie verwijderen.
  deleteRace: (
    raceId: string
  ) => Promise<SavedRace[]>;

  /**
   * GT7 LIVE TELEMETRY
   */

  // Start de lokale UDP-verbinding met de PS5.
  connectGT7: () => Promise<{
    status: string;
    message?: string;
  }>;

  // Stop de lokale UDP-verbinding.
  disconnectGT7: () => Promise<{
    status: string;
  }>;

  // Ontvang de actuele PS5-verbindingsstatus.
  onGT7Status: (
    callback: (event: GT7StatusEvent) => void
  ) => () => void;

  // Ontvang gedecodeerde GT7-telemetrie.
  onGT7Telemetry: (
    callback: (telemetry: unknown) => void
  ) => () => void;

  /**
   * REMOTE SHARING — DRIVER MODE
   *
   * De Driver verstuurt telemetrie naar de relayserver.
   * URL en toegangscode worden bij het verbinden meegegeven.
   */

  // Start het delen van telemetrie met een Driver Code.
  startRemoteSharing: (
    url: string,
    code: string
  ) => Promise<{
    status: string;
    message?: string;
  }>;

  // Stop het delen van telemetrie.
  stopRemoteSharing: () => Promise<{
    status: string;
    message?: string;
  }>;

  // Ontvang wijzigingen in de Driver-relaystatus.
  onRemoteStatus: (
    callback: (event: RemoteStatusEvent) => void
  ) => () => void;

  /**
   * SIMULATION TELEMETRY SHARING
   *
   * De renderer kan simulatietelemetrie aanbieden.
   * Het Electron-hoofdproces controleert of doorsturen
   * is toegestaan.
   */

  sendSimulationTelemetry: (
    telemetry: EngineerTelemetry
  ) => Promise<SimulationTelemetryResult>;

  /**
   * REMOTE ENGINEER MODE
   *
   * Deze verbinding is onafhankelijk van de
   * lokale GT7-verbinding en Driver Mode.
   */

  // Verbind als Engineer met een Engineer Code.
  connectEngineer: (
    url: string,
    code: string
  ) => Promise<{
    status: string;
    message?: string;
  }>;

  // Verbreek de Engineer-verbinding.
  disconnectEngineer: () => Promise<{
    status: string;
    message?: string;
  }>;

  // Haal de actuele Engineer-status op.
  getEngineerStatus: () => Promise<EngineerStatusEvent>;

  // Ontvang wijzigingen in de Engineer-status.
  onEngineerStatus: (
    callback: (event: EngineerStatusEvent) => void
  ) => () => void;

  // Ontvang telemetrie van de externe Driver.
  onEngineerTelemetry: (
    callback: (telemetry: EngineerTelemetry) => void
  ) => () => void;
}

/**
 * Voeg electronAPI toe aan het globale
 * Window-object van React.
 */
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export {};
