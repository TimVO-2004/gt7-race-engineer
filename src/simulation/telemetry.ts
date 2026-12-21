
/**
 * GT7 Race Engineer - Telemetriesimulatie
 *
 * Simuleert tien ronden met verschillende rondetijden.
 * Alle gegevens zijn testgegevens, geen echte GT7-data.
 */

export interface TelemetryData {
  speed: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
  fuel: number;
  fuelCapacity: number;
  currentLap: number;
  totalLaps: number;
  position: number;
  totalCars: number;
  lastLapMs: number;
  bestLapMs: number;
  tyreTemperatures: number[];
}

// De rondetijden van onze testrace, in milliseconden.
export const SIMULATED_LAP_TIMES = [
  90000,
  88500,
  91200,
  89800,
  87900,
  89300,
  90700,
  88400,
  89600,
  88100,
];

export const TOTAL_LAPS = SIMULATED_LAP_TIMES.length;
export const INITIAL_FUEL = 35;

// Totale raceduur, gebaseerd op alle rondetijden.
export const RACE_DURATION =
  SIMULATED_LAP_TIMES.reduce((sum, time) => sum + time, 0) /
  1000;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Bepaal hoeveel ronden zijn afgerond op een bepaald moment.
 */
export function getCompletedLaps(
  elapsedSeconds: number
): number {
  let totalTime = 0;
  let completed = 0;

  for (const lapTime of SIMULATED_LAP_TIMES) {
    totalTime += lapTime / 1000;

    if (elapsedSeconds >= totalTime) {
      completed++;
    } else {
      break;
    }
  }

  return completed;
}

/**
 * Geeft de eindtijd van een ronde terug, in seconden.
 * lapNumber begint bij 1.
 */
export function getLapEndTime(lapNumber: number): number {
  return (
    SIMULATED_LAP_TIMES.slice(0, lapNumber).reduce(
      (sum, time) => sum + time,
      0
    ) / 1000
  );
}

/**
 * Bereken het brandstofverbruik tot een bepaald moment.
 * Elke ronde heeft een iets ander verbruik.
 */
function calculateFuelUsed(elapsedSeconds: number): number {
  let remainingTime = Math.max(0, elapsedSeconds);
  let fuelUsed = 0;

  for (let lap = 0; lap < TOTAL_LAPS; lap++) {
    const duration = SIMULATED_LAP_TIMES[lap] / 1000;
    const consumption = 3.2 + Math.sin(lap * 1.7) * 0.3;

    const progress = clamp(remainingTime / duration, 0, 1);

    fuelUsed += consumption * progress;
    remainingTime -= duration;

    if (remainingTime <= 0) {
      break;
    }
  }

  return fuelUsed;
}

/**
 * Maak de beginwaarden voor het dashboard.
 */
export function createInitialTelemetry(): TelemetryData {
  return {
    speed: 0,
    rpm: 900,
    gear: 1,
    throttle: 0,
    brake: 0,
    fuel: INITIAL_FUEL,
    fuelCapacity: 100,
    currentLap: 1,
    totalLaps: TOTAL_LAPS,
    position: 4,
    totalCars: 16,
    lastLapMs: 0,
    bestLapMs: 0,
    tyreTemperatures: [25, 25, 25, 25],
  };
}

/**
 * Genereer actuele telemetrie op basis van de verstreken tijd.
 */
export function generateTelemetry(
  elapsedSeconds: number
): TelemetryData {
  const elapsed = clamp(elapsedSeconds, 0, RACE_DURATION);
  const completedLaps = getCompletedLaps(elapsed);

  const lapStartTime =
    completedLaps > 0
      ? getLapEndTime(completedLaps)
      : 0;

  const lapDuration =
    SIMULATED_LAP_TIMES[
      Math.min(completedLaps, TOTAL_LAPS - 1)
    ] / 1000;

  const lapProgress = clamp(
    (elapsed - lapStartTime) / lapDuration,
    0,
    1
  );

  const drivingCycle = elapsed % 12;
  const braking = drivingCycle >= 8 && drivingCycle < 11;

  const throttle = braking
    ? 0
    : Math.round(65 + Math.sin(elapsed * 0.8) * 30);

  const brake = braking
    ? Math.round(60 + Math.sin(elapsed) * 20)
    : 0;

  const speed = Math.max(
    50,
    190 + Math.sin(elapsed * 0.5) * 75
  );

  const gear = clamp(Math.ceil(speed / 45), 1, 6);
  const rpm = Math.round(3500 + (speed % 45) * 100);

  const fuel = Math.max(
    0,
    INITIAL_FUEL - calculateFuelUsed(elapsed)
  );

  const tyreBase = Math.min(85, 25 + elapsed * 0.15);

  const completedTimes = SIMULATED_LAP_TIMES.slice(
    0,
    completedLaps
  );

  const lastLapMs =
    completedTimes.length > 0
      ? completedTimes[completedTimes.length - 1]
      : 0;

  const bestLapMs =
    completedTimes.length > 0
      ? Math.min(...completedTimes)
      : 0;

  return {
    speed: Math.round(speed),
    rpm,
    gear,
    throttle: clamp(throttle, 0, 100),
    brake: clamp(brake, 0, 100),
    fuel,
    fuelCapacity: 100,
    currentLap: Math.min(TOTAL_LAPS, completedLaps + 1),
    totalLaps: TOTAL_LAPS,
    position: Math.max(
      1,
      4 - Math.floor(completedLaps / 3)
    ),
    totalCars: 16,
    lastLapMs,
    bestLapMs,
    tyreTemperatures: [
      tyreBase + Math.sin(lapProgress * Math.PI) * 3,
      tyreBase + 1,
      tyreBase - 2,
      tyreBase - 1,
    ],
  };
}
