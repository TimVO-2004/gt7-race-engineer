import { lazy, Suspense } from "react"
import { Badge, Panel } from "./UI"
import { type Reading, type Point, fuelPercent, speedValue } from "./readings"
import { formatLapTime } from "../lapTime"
const Trace = lazy(() => import("./Trace"))
const label = "text-sm font-medium text-muted"
const positive = (v?: number) => (v && v > 0 ? v : "—")
const time = (v?: number) => (v && v > 0 ? formatLapTime(v) : "—")
function Meter({
  title,
  value,
  display,
  color,
}: {
  title: string
  value: number | undefined
  display: string
  color: string
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className={label}>{title}</span>
        <span className="font-mono font-medium">{display}</span>
      </div>
      <div
        role="meter"
        aria-hidden={value == null}
        aria-label={title}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-sm bg-edge"
      >
        <div className={`h-full rounded-sm ${color}`} style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  )
}
export function Timing({ x, current, average }: { x: Reading; current?: number; average?: number }) {
  return (
    <Panel title="Lap Timing" icon="clock" extra={<Badge>LAP {positive(x.currentLap)}</Badge>}>
      <dl className="divide-y divide-edge px-4">
        {[
          ["Current lap", time(current), "text-signal"],
          ["Last lap", time(x.lastLapMs), "text-ink"],
          ["Best lap", time(x.bestLapMs), "text-ok"],
          ["Average lap", time(average), "text-ink"],
        ].map(([name, time, tone]) => (
          <div className="flex min-h-9 items-center justify-between gap-3" key={name}>
            <dt className={label}>{name}</dt>
            <dd className={`font-mono text-base font-semibold ${tone}`}>{time}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

export function Session({
  x,
  code,
  source,
  position,
}: {
  x: Reading
  code: string
  source: string
  position?: string
}) {
  const lap = x.currentLap ?? 0,
    total = x.totalLaps ?? 0
  return (
    <section
      aria-label="Race session"
      className="flex min-h-[94px] flex-wrap items-center justify-between gap-3 rounded-lg border border-edge bg-panel px-4 py-3 sm:px-5"
    >
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-medium tracking-wider text-muted">RACE SESSION</span>
          {position && <Badge>POS {position}</Badge>}
        </div>
        <h2 className="text-xl font-semibold tracking-tight break-all">{code || source}</h2>
        <p className="mt-0.5 text-muted">{code ? source : "Local console"} · Circuit and car unavailable</p>
      </div>
      <div className="sm:border-l sm:border-edge sm:pl-5">
        <div className={label}>Race progress</div>
        <div className="mt-1 whitespace-nowrap font-mono text-xl font-semibold">
          L{positive(lap)} <span className="text-sm font-normal text-muted">/ {positive(total)}</span>
        </div>
        <div className="mt-2 h-1 w-24 rounded bg-edge">
          <div
            className="h-full rounded bg-signal"
            style={{ width: (total > 0 && lap > 0 ? Math.min((lap / total) * 100, 100) : 0) + "%" }}
          />
        </div>
      </div>
    </section>
  )
}
function percent(v?: number) {
  return v != null && v >= 0 && v <= 100 ? v : undefined
}
export function Instruments({
  x,
  units,
  points,
  state,
}: {
  x: Reading
  units: string
  points: Point[]
  state: string
}) {
  const peak = points.reduce((n, p) => Math.max(n, p.rpm ?? 0), 0)
  const segments = peak ? Math.round(((x.rpm ?? 0) * 16) / peak) : 0
  const values = [
    ["Speed", x.speed != null ? speedValue(x.speed, units) : "—", units],
    ["Gear", x.gear ?? "—", ""],
    ["Engine speed", x.rpm?.toLocaleString("en-US") ?? "—", "RPM"],
  ]
  return (
    <>
      <Panel
        title="Live Telemetry"
        icon="pulse"
        extra={
          <Badge
            tone={state === "LIVE" ? "text-ok" : state === "WAITING" ? "text-muted" : "text-warn"}
            dot="bg-current"
          >
            {state}
          </Badge>
        }
      >
        <div className="p-4 @container">
          <div className="grid grid-cols-[1fr_.7fr_1.25fr] divide-x divide-edge @min-[475px]:grid-cols-3">
            {values.map(([title, val, unit], i) => (
              <div key={title} className={i === 0 ? "pr-1" : "pl-2 @min-[475px]:pl-4"}>
                <div className="text-xs font-medium text-muted @min-[400px]:text-sm">{title}</div>
                <div
                  className={
                    "mt-1 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[clamp(1.15rem,6.1cqw,2.5rem)] leading-none font-semibold tracking-tight " +
                    (i === 1 ? "text-signal" : "")
                  }
                >
                  {val}
                  {unit && (
                    <span className="text-xs font-normal tracking-normal text-muted @min-[520px]:text-sm">
                      {unit}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div
            className="mt-4 grid grid-cols-16 gap-1"
            role="img"
            aria-label={"RPM relative to 30 second peak: " + segments + " of 16"}
          >
            {Array.from({ length: 16 }, (_, i) => (
              <div key={i} className={"h-1.5 rounded-[2px] " + (i < segments ? "bg-ok" : "bg-edge")} />
            ))}
          </div>
          <p className="mt-1 text-right font-mono text-[10px] text-muted">30 S PEAK · {peak || "—"} RPM</p>
          <div className="mt-2 grid gap-3 border-t border-edge pt-3 @min-[420px]:grid-cols-3">
            {(["throttle", "brake"] as const).map((key) => (
              <Meter
                key={key}
                title={key === "throttle" ? "Throttle" : "Brake"}
                value={percent(x[key])}
                display={percent(x[key]) == null ? "—" : Math.round(x[key]!) + "%"}
                color={key === "throttle" ? "bg-ok" : "bg-critical"}
              />
            ))}
            <Meter
              title="Fuel"
              value={fuelPercent(x)}
              display={
                x.fuel != null &&
                Number.isFinite(x.fuel) &&
                x.fuel >= 0 &&
                (!x.fuelCapacity || x.fuel <= x.fuelCapacity)
                  ? x.fuel.toFixed(1) + " L"
                  : "—"
              }
              color="bg-signal"
            />
          </div>
        </div>
      </Panel>
      <Suspense fallback={<p>Loading trace…</p>}>
        <Trace points={points} units={units} />
      </Suspense>
    </>
  )
}
