import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

// Eén meetmoment uit de simulatie.
export interface TelemetrySample {
  time: number
  speed: number
  rpm: number
  throttle: number
  brake: number
  fuel: number
}

// Instellingen voor één grafiek.
interface GraphConfig {
  title: string
  dataKey: "speed" | "rpm" | "throttle" | "brake" | "fuel" | "lapTime"
  color: string
  unit: string
  max?: number
}

const graphs: GraphConfig[] = [
  {
    title: "Speed",
    dataKey: "speed",
    color: "var(--color-signal)",
    unit: "km/h",
    max: 350,
  },
  {
    title: "Engine RPM",
    dataKey: "rpm",
    color: "var(--color-rpm)",
    unit: "RPM",
    max: 10000,
  },
  {
    title: "Throttle",
    dataKey: "throttle",
    color: "var(--color-ok)",
    unit: "%",
    max: 100,
  },
  {
    title: "Brake",
    dataKey: "brake",
    color: "var(--color-critical)",
    unit: "%",
    max: 100,
  },
  { title: "Fuel remaining", dataKey: "fuel", color: "var(--color-signal)", unit: "L" },
  { title: "Lap times", dataKey: "lapTime", color: "var(--color-rpm)", unit: "s" },
]
interface TelemetryGraphsProps {
  laps: { lap: number; lapTimeMs: number }[]
  units: string
  history: TelemetrySample[]
}

/**
 * Toont grafieken op basis van telemetriegegevens.
 *
 * De component genereert zelf geen gegevens.
 * Hierdoor kunnen we later dezelfde grafieken
 * gebruiken voor echte GT7-telemetrie.
 */
export default function TelemetryGraphs({ history, units, laps }: TelemetryGraphsProps) {
  return (
    <section className="graphs-section">
      <div className="graphs-heading">
        <div>
          <h2>Live Telemetry</h2>
          <p>Last 60 seconds and completed laps</p>
        </div>

        <span className="graphs-sample-count">{history.length} samples</span>
      </div>

      <div className="graphs-grid">
        {graphs.map((graph) => (
          <div className="panel graph-card" key={graph.dataKey}>
            <h3>{graph.title}</h3>

            <div className="graph-container">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart<TelemetrySample | { time: number; lapTime: number }>
                  data={
                    graph.dataKey === "lapTime"
                      ? laps.map((l) => ({ time: l.lap, lapTime: l.lapTimeMs / 1000 }))
                      : graph.dataKey === "speed" && units === "mph"
                        ? history.map((p) => ({ ...p, speed: p.speed / 1.609344 }))
                        : history
                  }
                  margin={{
                    top: 10,
                    right: 15,
                    left: -15,
                    bottom: 0,
                  }}
                >
                  <CartesianGrid stroke="#273244" strokeDasharray="3 3" />

                  <XAxis
                    dataKey="time"
                    type="number"
                    allowDecimals={graph.dataKey !== "lapTime"}
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={(value: number) =>
                      graph.dataKey === "lapTime" ? "L" + value : `${Math.round(value)}s`
                    }
                    stroke="#64748b"
                    fontSize={11}
                    tickCount={5}
                  />

                  <YAxis domain={[0, graph.max ?? "auto"]} stroke="#64748b" fontSize={11} width={45} />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e1520",
                      border: "1px solid #334155",
                      borderRadius: "8px",
                      color: "#f1f5f9",
                    }}
                    labelFormatter={(value) =>
                      graph.dataKey === "lapTime" ? "Lap " + value : `Time: ${Number(value).toFixed(1)}s`
                    }
                    formatter={(value) => [
                      `${Number(value).toFixed(graph.dataKey === "lapTime" ? 3 : 1)} ${graph.dataKey === "speed" ? units : graph.unit}`,
                      graph.title,
                    ]}
                  />

                  <Line
                    type="monotone"
                    dataKey={graph.dataKey}
                    stroke={graph.color}
                    strokeWidth={2}
                    dot={graph.dataKey === "lapTime"}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
