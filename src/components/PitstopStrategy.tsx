import { Panel } from "../pitwall/UI"
import { fuelSummary, type FuelLapRecord } from "../fuel"

import { useMemo } from "react"

import type { TelemetryData } from "../simulation/telemetry"

import type { AppSettings } from "../types/settings"

// Gegevens die nodig zijn voor de pitstopberekening.
interface PitstopStrategyProps {
  telemetry: Partial<Pick<TelemetryData, "totalLaps" | "fuel" | "fuelCapacity">>
  fuelHistory: FuelLapRecord[]
  completedLaps: number

  // Centrale instellingen uit het Settings-tabblad.
  settings: Pick<AppSettings, "pitlaneTimeLoss" | "refuelRate" | "fuelSafetyMargin">
}

// Berekende pitstopgegevens.
interface PitstopCalculation {
  fuelPerLap: number
  fuelRequired: number
  fuelToAdd: number
  estimatedRange: number
  latestPitLap: number | null
  estimatedPitTime: number
  pitstopRequired: boolean
  feasible: boolean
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
  telemetry: input,
  fuelHistory,
  completedLaps,
  settings,
}: PitstopStrategyProps) {
  // Haal de instellingen op uit de centrale configuratie.
  const { fuel, totalLaps, fuelCapacity } = input
  const pitLaneLoss = settings.pitlaneTimeLoss
  const refuelRate = settings.refuelRate
  const safetyLaps = settings.fuelSafetyMargin

  /**
   * Bereken de pitstopstrategie opnieuw wanneer
   * de telemetrie of instellingen veranderen.
   */
  const strategy = useMemo<PitstopCalculation | null>(() => {
    const summary = fuelSummary(fuelHistory)
    if (
      !summary ||
      fuel == null ||
      fuel < 0 ||
      !totalLaps ||
      completedLaps < 0 ||
      totalLaps < completedLaps ||
      !fuelCapacity ||
      fuelCapacity <= 0 ||
      fuel > fuelCapacity
    )
      return null
    const { fuelPerLap } = summary

    // Bereken hoeveel ronden nog gereden moeten worden.
    // De huidige ronde wordt volledig meegerekend.
    const lapsRemaining = Math.max(0, totalLaps - completedLaps)

    // Voeg de ingestelde veiligheidsmarge toe.
    const fuelRequired = (lapsRemaining + safetyLaps) * fuelPerLap

    // Bereken hoeveel brandstof toegevoegd moet worden.
    const fuelToAdd = Math.max(0, fuelRequired - fuel)

    // Bereken hoeveel ronden de auto nog kan rijden.
    const estimatedRange = fuel / fuelPerLap

    // Controleer of een pitstop nodig is.
    const pitstopRequired = fuelToAdd > 0.01

    // Bereken de laatst mogelijke pitstopronde.
    const latestPitLap = pitstopRequired
      ? Math.min(totalLaps - 1, completedLaps + Math.max(0, Math.floor(estimatedRange)))
      : null

    // Controleer hoeveel ruimte er nog in de tank is.
    const availableCapacity = Math.max(0, fuelCapacity - fuel)

    const feasible = fuelToAdd <= availableCapacity

    // Bereken het geschatte tijdverlies.
    const estimatedPitTime = pitstopRequired ? pitLaneLoss + fuelToAdd / refuelRate : 0

    return {
      fuelPerLap,
      fuelRequired,
      fuelToAdd,
      estimatedRange,
      latestPitLap,
      estimatedPitTime,
      pitstopRequired,
      feasible,
    }
  }, [fuel, totalLaps, fuelCapacity, fuelHistory, completedLaps, pitLaneLoss, refuelRate, safetyLaps])

  const mean = strategy?.fuelPerLap ?? fuelSummary(fuelHistory)?.fuelPerLap
  const range = mean && fuel != null ? fuel / mean : null
  const details = [
    ["Fuel required", strategy ? strategy.fuelRequired.toFixed(1) + " L" : "—"],
    ["Fuel to add", strategy ? strategy.fuelToAdd.toFixed(1) + " L" : "—"],
    ["Estimated pitstop duration", strategy ? strategy.estimatedPitTime.toFixed(1) + " s" : "—"],
    ["Pitstop required", strategy ? (strategy.pitstopRequired ? "Yes" : "No") : "—"],
    ["Strategy feasible", strategy ? (strategy.feasible ? "Yes" : "No") : "—"],
    ["Safety margin", safetyLaps + " laps"],
    ["Pitlane loss", pitLaneLoss + " s"],
    ["Refuel rate", refuelRate + " L/s"],
  ]
  return (
    <Panel title="Fuel & Pit Strategy" icon="fuel">
      <div className="p-4">
        <div className="grid grid-cols-2 gap-3">
          {[
            ["Fuel remaining", fuel != null && fuel >= 0 ? fuel.toFixed(1) : "—", "L"],
            ["Estimated range", range?.toFixed(1) ?? "—", "laps"],
          ].map(([label, value, unit]) => (
            <div key={label}>
              <div className="font-medium text-muted">{label}</div>
              <div className="mt-1 font-mono text-xl font-semibold">
                {value} <span className="text-sm font-normal text-muted">{unit}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-edge pt-2.5">
          <span className="font-medium text-muted">Avg. consumption</span>
          <span className="font-mono">{mean ? mean.toFixed(2) + " L/lap" : "—"}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-warn/30 bg-warn/5 px-3 py-2">
          <div>
            <div className="font-medium text-warn">Latest pit lap</div>
            <div className="mt-0.5 font-mono font-semibold">
              {strategy?.latestPitLap != null
                ? strategy.latestPitLap <= completedLaps
                  ? "PIT NOW"
                  : "LAP " + strategy.latestPitLap
                : strategy
                  ? "NO STOP"
                  : "—"}
            </div>
          </div>
          <div className="text-right">
            <div className="font-medium text-muted">Target fuel</div>
            <div className="mt-0.5 font-mono text-warn">
              {strategy ? "+" + strategy.fuelToAdd.toFixed(1) + " L" : "—"}
            </div>
          </div>
        </div>
        {strategy && !strategy.feasible && (
          <p className="mt-2 text-warn">Fuel required exceeds available tank capacity.</p>
        )}
        <details className="mt-2">
          <summary className="py-1 text-muted">Strategy details</summary>
          <dl>
            {details.map(([key, value]) => (
              <div key={key} className="flex flex-wrap justify-between gap-1 py-1">
                <dt className="text-muted">{key}</dt>
                <dd className="font-mono">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted">
            Estimates depend on measured consumption and race settings.
          </p>
        </details>
      </div>
    </Panel>
  )
}
