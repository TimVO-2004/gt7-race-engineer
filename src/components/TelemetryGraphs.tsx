
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Eén meetmoment uit de simulatie.
export interface TelemetrySample {
  time: number;
  speed: number;
  rpm: number;
  throttle: number;
  brake: number;
}

// Instellingen voor één grafiek.
interface GraphConfig {
  title: string;
  dataKey: "speed" | "rpm" | "throttle" | "brake";
  color: string;
  unit: string;
  max?: number;
}

// De vier grafieken die we willen weergeven.
const graphs: GraphConfig[] = [
  {
    title: "Speed",
    dataKey: "speed",
    color: "#38bdf8",
    unit: "km/h",
    max: 350,
  },
  {
    title: "Engine RPM",
    dataKey: "rpm",
    color: "#a78bfa",
    unit: "RPM",
    max: 10000,
  },
  {
    title: "Throttle",
    dataKey: "throttle",
    color: "#22c55e",
    unit: "%",
    max: 100,
  },
  {
    title: "Brake",
    dataKey: "brake",
    color: "#ef4444",
    unit: "%",
    max: 100,
  },
];

interface TelemetryGraphsProps {
  history: TelemetrySample[];
}

/**
 * Toont vier grafieken op basis van telemetriegegevens.
 *
 * De component genereert zelf geen gegevens.
 * Hierdoor kunnen we later dezelfde grafieken
 * gebruiken voor echte GT7-telemetrie.
 */
export default function TelemetryGraphs({
  history,
}: TelemetryGraphsProps) {
  return (
    <section className="graphs-section">
      <div className="graphs-heading">
        <div>
          <h2>Live Telemetry</h2>
          <p>Last 60 seconds of telemetry data</p>
        </div>

        <span className="graphs-sample-count">
          {history.length} samples
        </span>
      </div>

      <div className="graphs-grid">
        {graphs.map((graph) => (
          <div className="panel graph-card" key={graph.dataKey}>
            <h3>{graph.title}</h3>

            <div className="graph-container">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={history}
                  margin={{
                    top: 10,
                    right: 15,
                    left: -15,
                    bottom: 0,
                  }}
                >
                  <CartesianGrid
                    stroke="#273244"
                    strokeDasharray="3 3"
                  />

                  <XAxis
                    dataKey="time"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={(value: number) =>
                      `${Math.round(value)}s`
                    }
                    stroke="#64748b"
                    fontSize={11}
                    tickCount={5}
                  />

                  <YAxis
                    domain={[0, graph.max ?? "auto"]}
                    stroke="#64748b"
                    fontSize={11}
                    width={45}
                  />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e1520",
                      border: "1px solid #334155",
                      borderRadius: "8px",
                      color: "#f1f5f9",
                    }}
                    labelFormatter={(value) =>
                      `Time: ${Number(value).toFixed(1)}s`
                    }
                    formatter={(value) => [
                      `${Number(value).toFixed(1)} ${graph.unit}`,
                      graph.title,
                    ]}
                  />

                  <Line
                    type="monotone"
                    dataKey={graph.dataKey}
                    stroke={graph.color}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
