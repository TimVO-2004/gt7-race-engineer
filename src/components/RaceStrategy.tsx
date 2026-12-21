import {fuelSummary, type FuelLapRecord} from "../fuel"

import { useMemo } from "react";
import type { TelemetryData } from "../simulation/telemetry";

export type {FuelLapRecord} from "../fuel"

// Gegevens die de race-strategie nodig heeft.
interface RaceStrategyProps {
  telemetry: TelemetryData;
  fuelHistory: FuelLapRecord[];
}

/**
 * Berekent de brandstofstrategie op basis van afgeronde ronden.
 *
 * De berekeningen zijn onafhankelijk van de simulatie.
 * Hierdoor kunnen we later echte GT7-telemetrie gebruiken.
 */
export default function RaceStrategy({
  telemetry,
  fuelHistory,
}: RaceStrategyProps) {
  const strategy = useMemo(() => {
    const summary = fuelSummary(fuelHistory)
    if (!summary) return null
    const {fuelPerLap} = summary

    // Bereken hoeveel volledige ronden nog gereden moeten worden.
    // De huidige, nog niet afgeronde ronde telt ook mee.
    const lapsRemaining = Math.max(
      0,
      telemetry.totalLaps - telemetry.currentLap + 1
    );

    // Bereken hoeveel ronden mogelijk zijn met de huidige brandstof.
    const estimatedRange = telemetry.fuel / fuelPerLap;

    // Geschatte hoeveelheid brandstof voor de resterende race.
    const fuelRequired = lapsRemaining * fuelPerLap;

    // Positief betekent brandstofoverschot.
    // Negatief betekent brandstoftekort.
    const fuelBalance = telemetry.fuel - fuelRequired;

    // Voeg een veiligheidsmarge van één ronde toe.
    const recommendedFuel = fuelRequired + fuelPerLap;

    return {
      fuelPerLap,
      lapsRemaining,
      estimatedRange,
      fuelRequired,
      fuelBalance,
      recommendedFuel,
      enoughFuel: fuelBalance >= 0,
      sampleCount: summary.sampleCount,
    };
  }, [telemetry, fuelHistory]);

  return (
    <section className="panel strategy-panel">
      <div className="strategy-heading">
        <div>
          <h2>Race Strategy</h2>
          <p>Fuel consumption and race predictions</p>
        </div>

        <span className="strategy-label">
          {strategy
            ? `${strategy.sampleCount} measured laps`
            : "Waiting for lap data"}
        </span>
      </div>

      <div className="strategy-grid">
        <div className="strategy-stat">
          <span>Fuel Remaining</span>
          <strong>{telemetry.fuel.toFixed(1)} L</strong>
        </div>

        <div className="strategy-stat">
          <span>Fuel per Lap</span>
          <strong>
            {strategy
              ? `${strategy.fuelPerLap.toFixed(2)} L`
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Estimated Range</span>
          <strong>
            {strategy
              ? `${strategy.estimatedRange.toFixed(1)} laps`
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Laps Remaining</span>
          <strong>
            {strategy
              ? strategy.lapsRemaining
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Fuel Required</span>
          <strong>
            {strategy
              ? `${strategy.fuelRequired.toFixed(1)} L`
              : "--"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Fuel Balance</span>
          <strong>
            {strategy
              ? `${strategy.fuelBalance >= 0 ? "+" : ""}${strategy.fuelBalance.toFixed(1)} L`
              : "--"}
          </strong>
        </div>
      </div>

      <div
        className={`strategy-message ${
          !strategy
            ? "strategy-neutral"
            : strategy.enoughFuel
              ? "strategy-success"
              : "strategy-warning"
        }`}
      >
        {!strategy
          ? "Complete a lap to calculate fuel strategy."
          : strategy.enoughFuel
            ? "Enough fuel to finish the race."
            : `Fuel shortage predicted: ${Math.abs(strategy.fuelBalance).toFixed(1)} L.`}
      </div>

      {strategy && (
        <p className="strategy-note">
          Estimated fuel needed including a one-lap safety
          margin: {strategy.recommendedFuel.toFixed(1)} L.
        </p>
      )}
    </section>
  );
}
