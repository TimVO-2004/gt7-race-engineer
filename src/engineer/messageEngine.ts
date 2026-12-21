
import type { TelemetryData } from "../simulation/telemetry";
import type { LapRecord } from "../components/LapTimeAnalysis";
import type { FuelLapRecord } from "../components/RaceStrategy";
import type { AppSettings } from "../types/settings";

// Soorten berichten die de engineer kan versturen.
export type EngineerMessageType =
  | "info"
  | "success"
  | "warning";

// Eén bericht van de Race Engineer.
export interface EngineerMessage {
  id: string;
  type: EngineerMessageType;
  title: string;
  text: string;
  lap: number | null;
  timestamp: string;
}

// Interne status om dubbele berichten te voorkomen.
export interface EngineerState {
  lastProcessedLap: number;
  fuelWarningSent: boolean;
  fuelLevelWarningSent: boolean;
  pitstopWarningSent: boolean;
  raceFinishedSent: boolean;
}

// Maak de beginstatus van de engineer.
export function createEngineerState(): EngineerState {
  return {
    lastProcessedLap: 0,
    fuelWarningSent: false,
    fuelLevelWarningSent: false,
    pitstopWarningSent: false,
    raceFinishedSent: false,
  };
}

/**
 * Maak een nieuw bericht.
 *
 * Het tijdstip is de lokale tijd van de computer.
 */
function createMessage(
  type: EngineerMessageType,
  title: string,
  text: string,
  lap: number | null
): EngineerMessage {
  return {
    id: crypto.randomUUID(),
    type,
    title,
    text,
    lap,
    timestamp: new Date().toLocaleTimeString(),
  };
}

/**
 * Maak een bericht wanneer een nieuwe sessie begint.
 */
export function createSessionStartMessage(): EngineerMessage {
  return createMessage(
    "info",
    "Race Started",
    "Race Engineer active. Monitoring lap times and fuel consumption.",
    1
  );
}

/**
 * Controleer de telemetrie en genereer nieuwe berichten.
 *
 * De instellingen worden gebruikt om de grens
 * voor brandstofwaarschuwingen te bepalen.
 */
export function processEngineerMessages(
  telemetry: TelemetryData,
  lapHistory: LapRecord[],
  fuelHistory: FuelLapRecord[],
  currentState: EngineerState,
  raceFinished: boolean,
  settings: AppSettings
): {
  state: EngineerState;
  messages: EngineerMessage[];
} {
  const state = { ...currentState };
  const messages: EngineerMessage[] = [];

  // Controleer nieuwe afgeronde ronden.
  const newLaps = lapHistory.filter(
    (lap) => lap.lap > state.lastProcessedLap
  );

  for (const lap of newLaps) {
    const minutes = Math.floor(lap.lapTimeMs / 60000);
    const seconds = (
      (lap.lapTimeMs % 60000) /
      1000
    ).toFixed(3).padStart(6, "0");

    const formattedTime = `${minutes}:${seconds}`;

    // Controleer of dit de snelste ronde tot nu toe is.
    const previousLaps = lapHistory.filter(
      (previous) => previous.lap < lap.lap
    );

    const previousBest =
      previousLaps.length > 0
        ? Math.min(
            ...previousLaps.map((item) => item.lapTimeMs)
          )
        : Infinity;

    if (lap.lapTimeMs < previousBest) {
      messages.push(
        createMessage(
          "success",
          "Fastest Lap",
          `New personal best! Lap time: ${formattedTime}.`,
          lap.lap
        )
      );
    } else {
      messages.push(
        createMessage(
          "info",
          "Lap Completed",
          `Lap ${lap.lap} completed in ${formattedTime}.`,
          lap.lap
        )
      );
    }

    state.lastProcessedLap = lap.lap;
  }

  /**
   * Controleer het actuele brandstofpercentage.
   *
   * Deze waarschuwing is onafhankelijk van de
   * voorspelling of de auto de finish kan halen.
   */
  if (
    !raceFinished &&
    !state.fuelLevelWarningSent &&
    telemetry.fuelCapacity > 0
  ) {
    const fuelPercentage =
      (telemetry.fuel / telemetry.fuelCapacity) * 100;

    if (fuelPercentage <= settings.fuelWarningThreshold) {
      messages.push(
        createMessage(
          "warning",
          "Low Fuel Level",
          `Fuel level is ${fuelPercentage.toFixed(1)}%. Warning threshold: ${settings.fuelWarningThreshold}%.`,
          telemetry.currentLap
        )
      );

      state.fuelLevelWarningSent = true;
    }
  }

  // Bereken brandstofverbruik op basis van afgeronde ronden.
  const validFuelLaps = fuelHistory.filter(
    (lap) =>
      Number.isFinite(lap.fuelUsed) &&
      lap.fuelUsed > 0
  );

  if (validFuelLaps.length > 0 && !raceFinished) {
    const totalFuelUsed = validFuelLaps.reduce(
      (sum, lap) => sum + lap.fuelUsed,
      0
    );

    const fuelPerLap =
      totalFuelUsed / validFuelLaps.length;

    const completedLaps = lapHistory.length;

    // Conservatieve schatting: de huidige ronde
    // wordt volledig meegeteld.
    const remainingLaps = Math.max(
      0,
      telemetry.totalLaps - completedLaps
    );

    const requiredFuel =
      remainingLaps * fuelPerLap;

    const fuelDeficit =
      requiredFuel - telemetry.fuel;

    // Waarschuw wanneer de voorspelde brandstof onvoldoende is.
    if (
      fuelDeficit > 0 &&
      !state.fuelWarningSent
    ) {
      messages.push(
        createMessage(
          "warning",
          "Fuel Warning",
          `Fuel shortage predicted: ${fuelDeficit < 0.05 ? "<0.1" : fuelDeficit.toFixed(1)} L.`,
          telemetry.currentLap
        )
      );

      state.fuelWarningSent = true;
    }

    // Geef één pitstopadvies wanneer het tekort groot genoeg is.
    if (
      fuelDeficit > fuelPerLap * 0.5 &&
      !state.pitstopWarningSent
    ) {
      messages.push(
        createMessage(
          "warning",
          "Pitstop Advice",
          "A fuel stop is recommended to finish the race.",
          telemetry.currentLap
        )
      );

      state.pitstopWarningSent = true;
    }
  }

  // Meld het einde van de race.
  if (
    raceFinished &&
    !state.raceFinishedSent
  ) {
    messages.push(
      createMessage(
        "success",
        "Race Finished",
        "Race completed. Telemetry and lap analysis are available.",
        telemetry.totalLaps
      )
    );

    state.raceFinishedSent = true;
  }

  return {
    state,
    messages,
  };
}
