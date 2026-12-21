import {fuelSummary, type FuelLapRecord} from "../fuel"

import { useMemo } from "react";

import type { TelemetryData } from "../simulation/telemetry";

import type { AppSettings } from "../types/settings";

// Gegevens die nodig zijn voor de pitstopberekening.
interface PitstopStrategyProps {
  telemetry: Pick<TelemetryData, "totalLaps" | "fuel" | "fuelCapacity">;
  fuelHistory: FuelLapRecord[];
  completedLaps: number;

  // Centrale instellingen uit het Settings-tabblad.
  settings: Pick<AppSettings, "pitlaneTimeLoss" | "refuelRate" | "fuelSafetyMargin">;
}

// Berekende pitstopgegevens.
interface PitstopCalculation {
  fuelPerLap: number;
  fuelRequired: number;
  fuelToAdd: number;
  estimatedRange: number;
  latestPitLap: number | null;
  estimatedPitTime: number;
  pitstopRequired: boolean;
  feasible: boolean;
}

/**
 * Pitstop Strategy
 *
 * Berekent de theoretische brandstofstrategie
 * met de instellingen uit het Settings-tabblad.
 *
 * De simulatie voert nog geen echte pitstop uit.
 */
export default function PitstopStrategy({
  telemetry,
  fuelHistory,
  completedLaps,
  settings,
}: PitstopStrategyProps) {
  // Haal de instellingen op uit de centrale configuratie.
  const pitLaneLoss = settings.pitlaneTimeLoss;
  const refuelRate = settings.refuelRate;
  const safetyLaps = settings.fuelSafetyMargin;

  /**
   * Bereken de pitstopstrategie opnieuw wanneer
   * de telemetrie of instellingen veranderen.
   */
  const strategy = useMemo<PitstopCalculation | null>(() => {
    const summary = fuelSummary(fuelHistory)
    if (!summary) return null
    const {fuelPerLap} = summary

    // Bereken hoeveel ronden nog gereden moeten worden.
    // De huidige ronde wordt volledig meegerekend.
    const lapsRemaining = Math.max(
      0,
      telemetry.totalLaps - completedLaps
    );

    // Voeg de ingestelde veiligheidsmarge toe.
    const fuelRequired =
      (lapsRemaining + safetyLaps) * fuelPerLap;

    // Bereken hoeveel brandstof toegevoegd moet worden.
    const fuelToAdd = Math.max(
      0,
      fuelRequired - telemetry.fuel
    );

    // Bereken hoeveel ronden de auto nog kan rijden.
    const estimatedRange =
      telemetry.fuel / fuelPerLap;

    // Controleer of een pitstop nodig is.
    const pitstopRequired = fuelToAdd > 0.01;

    // Bereken de laatst mogelijke pitstopronde.
    const latestPitLap = pitstopRequired
      ? Math.min(
          telemetry.totalLaps - 1,
          completedLaps +
            Math.max(0, Math.floor(estimatedRange))
        )
      : null;

    // Controleer hoeveel ruimte er nog in de tank is.
    const availableCapacity = Math.max(
      0,
      telemetry.fuelCapacity - telemetry.fuel
    );

    const feasible = fuelToAdd <= availableCapacity;

    // Bereken het geschatte tijdverlies.
    const estimatedPitTime = pitstopRequired
      ? pitLaneLoss + fuelToAdd / refuelRate
      : 0;

    return {
      fuelPerLap,
      fuelRequired,
      fuelToAdd,
      estimatedRange,
      latestPitLap,
      estimatedPitTime,
      pitstopRequired,
      feasible,
    };
  }, [
    telemetry,
    fuelHistory,
    completedLaps,
    pitLaneLoss,
    refuelRate,
    safetyLaps,
  ]);

  return (
    <section className="panel pitstop-panel">
      <div className="pitstop-heading">
        <div>
          <h2>Pitstop Strategy</h2>
          <p>Estimated fuel stop and pitlane time</p>
        </div>

        <span className="strategy-label">
          Simulation
        </span>
      </div>

      {/* Toon de instellingen die momenteel gebruikt worden. */}
      <div className="pitstop-settings">
        <div>
          <span>Pitlane Loss</span>
          <strong>{pitLaneLoss} seconds</strong>
        </div>

        <div>
          <span>Refuel Rate</span>
          <strong>{refuelRate} L/s</strong>
        </div>

        <div>
          <span>Safety Margin</span>
          <strong>{safetyLaps} laps</strong>
        </div>
      </div>

      {/* Berekende resultaten */}
      <div className="strategy-grid">
        <div className="strategy-stat">
          <span>Fuel per Lap</span>
          <strong>
            {strategy
              ? `${strategy.fuelPerLap.toFixed(2)} L`
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Fuel Needed</span>
          <strong>
            {strategy
              ? `${strategy.fuelRequired.toFixed(1)} L`
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Refuel Amount</span>
          <strong>
            {strategy
              ? `${strategy.fuelToAdd.toFixed(1)} L`
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Latest Pit Lap</span>
          <strong>
            {strategy?.latestPitLap ?? "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Estimated Pit Loss</span>
          <strong>
            {strategy
              ? `${strategy.estimatedPitTime.toFixed(1)}s`
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Fuel Range</span>
          <strong>
            {strategy
              ? `${strategy.estimatedRange.toFixed(1)} laps`
              : "--"}
          </strong>
        </div>
      </div>

      {/* Advies op basis van de berekeningen */}
      <div
        className={`strategy-message ${
          !strategy
            ? "strategy-neutral"
            : !strategy.feasible
              ? "strategy-warning"
              : strategy.pitstopRequired
                ? "strategy-warning"
                : "strategy-success"
        }`}
      >
        {!strategy
          ? "Complete a lap to calculate pitstop strategy."
          : !strategy.feasible
            ? "The estimated fuel requirement exceeds the available tank capacity."
            : strategy.pitstopRequired
              ? `Pitstop recommended. Refuel approximately ${strategy.fuelToAdd.toFixed(1)} L.`
              : "No fuel stop required based on the current estimate."}
      </div>

      <p className="strategy-note">
        This is a theoretical estimate. Actual pitlane
        loss, refueling speed and fuel consumption
        depend on the race settings.
      </p>
    </section>
  );
}
