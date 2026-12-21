
/**
 * GT7 Race Engineer — Instellingen
 *
 * Hier definiëren we alle instellingen
 * die de gebruiker kan aanpassen.
 */
export interface AppSettings {
  // Extra brandstofreserve in aantal ronden.
  fuelSafetyMargin: number;

  // Geschat tijdverlies in de pitstraat (seconden).
  pitlaneTimeLoss: number;

  // Hoeveel liter per seconde getankt wordt.
  refuelRate: number;

  // Brandstofpercentage waarbij een waarschuwing verschijnt.
  fuelWarningThreshold: number;

  // Tijd tussen telemetrie-updates (milliseconden).
  telemetryUpdateInterval: number;

  // Lokaal IPv4-adres van de PS5 voor GT7-telemetrie.
  ps5IpAddress: string;
}

/**
 * Standaardinstellingen.
 *
 * Deze worden gebruikt wanneer er nog
 * geen instellingen zijn opgeslagen.
 */
export const STRATEGY_DEFAULTS = {
  fuelSafetyMargin: 1,
  pitlaneTimeLoss: 25,
  refuelRate: 2.5,
} as const

export const DEFAULT_SETTINGS: AppSettings = {
  ...STRATEGY_DEFAULTS,
  fuelWarningThreshold: 20,
  telemetryUpdateInterval: 100,

  // Lokaal IPv4-adres van de PS5.
  ps5IpAddress: "999.999.999.999",
};
