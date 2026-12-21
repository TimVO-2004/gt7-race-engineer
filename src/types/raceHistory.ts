
/**
 * Gegevens van één afgeronde ronde.
 */
export interface SavedLap {
  lap: number;
  lapTimeMs: number;
  fuelUsed: number;
}

/**
 * Gegevens van één opgeslagen racesessie.
 *
 * Deze gegevens worden lokaal bewaard
 * en kunnen later opnieuw worden bekeken.
 */
export interface SavedRace {
  id: string;
  date: string;
  source: "simulation" | "gt7";
  totalLaps: number;
  completedLaps: number;
  totalTimeMs: number;
  bestLapMs: number;
  averageLapMs: number;
  startingFuel: number;
  remainingFuel: number;
  totalFuelUsed: number;
  laps: SavedLap[];
}
