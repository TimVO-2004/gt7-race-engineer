export default function TelemetryCard({
  title,
  value,
  unit,
}: {
  title: string;
  value: string | number;
  unit?: string;
}) {
  return (
    <div className="telemetry-card">
      <span className="card-title">{title}</span>

      <div className="card-value">
        {value}
        {unit && <small>{unit}</small>}
      </div>
    </div>
  );
}

