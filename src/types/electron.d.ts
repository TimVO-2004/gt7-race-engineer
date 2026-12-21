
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
