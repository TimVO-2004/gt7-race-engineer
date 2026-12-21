import { useState } from "react"
import { Panel, Dot } from "./UI"
import { speedValue, type Point } from "./readings"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

const channels = [
  { key: "speed", name: "Speed", color: "var(--color-signal)" },
  { key: "rpm", name: "RPM", color: "var(--color-rpm)" },
  { key: "throttle", name: "Throttle", color: "var(--color-ok)" },
  { key: "brake", name: "Brake", color: "var(--color-critical)" },
] as const
export default function Trace({ units, points }: { units: string; points: Point[] }) {
  const [active, setActive] = useState<(typeof channels)[number]["key"]>("speed")
  const channel = channels.find((c) => c.key === active)!
  const unit = active === "speed" ? units : active === "rpm" ? "RPM" : "%"
  const ticks =
    active === "speed"
      ? units === "mph"
        ? [0, 50, 100, 150, 200]
        : [0, 75, 150, 225, 300]
      : active === "rpm"
        ? [0, 2500, 5000, 7500, 10000]
        : [0, 25, 50, 75, 100]
  const end = points.at(-1)?.time ?? 0
  const data = points.map((d) => ({
    t: 30 + d.time - end,
    value: active === "speed" && d.speed != null ? speedValue(d.speed, units) : d[active],
  }))
  return (
    <Panel
      title="Telemetry Trace"
      icon="pulse"
      extra={<span className="font-mono text-xs text-muted">LAST 30 SEC</span>}
    >
      <div className="px-4 pb-3">
        <div aria-label="Telemetry channel" className="flex flex-wrap gap-x-2 border-b border-edge">
          {channels.map((c) => (
            <button
              key={c.key}
              onClick={() => setActive(c.key)}
              aria-pressed={active === c.key}
              className={`min-h-11 border-b-2 px-2 font-medium ${active === c.key ? "border-signal text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 font-mono text-xs text-muted">
          <span>{unit}</span>
          <span className="inline-flex items-center gap-2" style={{ color: channel.color }}>
            <Dot tone="bg-current" />
            {channel.name}
          </span>
        </div>
        <div className="mt-1 h-[158px] sm:h-[206px]">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={data} margin={{ top: 7, right: 13, bottom: 2, left: 0 }} accessibilityLayer>
              <CartesianGrid stroke="var(--color-edge)" strokeDasharray="3 4" />
              <XAxis
                dataKey="t"
                type="number"
                domain={[0, 30]}
                ticks={[0, 5, 10, 15, 20, 25, 30]}
                tickFormatter={(n) => (n === 30 ? "Now" : `−${30 - n}s`)}
                tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: "var(--color-edge)" }}
                minTickGap={12}
              />
              <YAxis
                width={active === "rpm" ? 46 : 33}
                domain={[0, ticks[ticks.length - 1]]}
                ticks={data.some((d) => (d.value ?? 0) > ticks.at(-1)!) ? undefined : ticks}
                tick={{ fill: "#94a3b8", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                labelFormatter={(n) => `${(30 - Number(n)).toFixed(1)}s ago`}
                formatter={(value) => [`${value} ${unit}`, channel.name]}
                contentStyle={{
                  background: "var(--color-base)",
                  border: "1px solid var(--color-edge)",
                  borderRadius: 6,
                  color: "var(--color-ink)",
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={channel.color}
                strokeWidth={2.2}
                fill={channel.color}
                fillOpacity={0.11}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Panel>
  )
}
