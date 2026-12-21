import type { ReactNode, ComponentProps } from "react"
import { Instruments, Timing, Session } from "./Instruments"
import type { Point, Reading } from "./readings"
import PitstopStrategy from "../components/PitstopStrategy"
import RaceEngineerMessages from "../components/RaceEngineerMessages"
import type { FuelLapRecord } from "../fuel"

type Props = {
  engineer?: boolean
  source: string
  code: string
  state: string
  units: string
  x: Reading
  points: Point[]
  fuelHistory: FuelLapRecord[]
  settings: ComponentProps<typeof PitstopStrategy>["settings"]
  notes: ComponentProps<typeof RaceEngineerMessages>
  current?: number
  average?: number
  completed?: number
  position?: string
  children?: ReactNode
}
export default function Board({
  engineer,
  source,
  code,
  state,
  units,
  x,
  points,
  fuelHistory,
  settings,
  notes,
  current,
  average,
  completed,
  position,
  children,
}: Props) {
  const instruments = (
    <div className="grid min-w-0 gap-3.5">
      <Instruments x={x} state={state} points={points} units={units} />
      {children}
    </div>
  )
  const strategy = (
    <PitstopStrategy
      telemetry={x}
      fuelHistory={fuelHistory}
      completedLaps={completed ?? (x.currentLap ?? 0) - 1}
      settings={settings}
    />
  )
  const timing = <Timing x={x} current={current} average={average} />
  const planning = (
    <div className="grid min-w-0 gap-3.5">
      {engineer ? strategy : timing}
      {engineer ? timing : strategy}
      <RaceEngineerMessages {...notes} />
    </div>
  )
  return (
    <div className="grid gap-3.5">
      {state === "STALE" && (
        <div role="alert" className="rounded-md border border-warn/40 bg-warn/10 p-3 text-warn">
          Stale telemetry · Waiting for fresh measurements.
        </div>
      )}
      <Session x={x} code={code} source={source} position={position} />
      <div className="grid items-start gap-3.5 min-[880px]:grid-cols-[minmax(0,1fr)_minmax(300px,0.54fr)]">
        {engineer ? planning : instruments}
        {engineer ? instruments : planning}
      </div>
      <footer className="flex flex-wrap justify-between gap-2 border-t border-edge pt-3 font-mono text-xs text-muted">
        <span>DATA SOURCE · {source.toUpperCase()}</span>
        <span className="break-all">
          {state}
          {code && " · SESSION " + code}
        </span>
      </footer>
    </div>
  )
}
