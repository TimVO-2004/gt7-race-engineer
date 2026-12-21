import {formatLapTime} from "../lapTime"

import { useMemo } from "react";

// Eén afgeronde ronde.
export interface LapRecord {
  lap: number;
  lapTimeMs: number;
}

interface LapTimeAnalysisProps {
  laps: LapRecord[];
}

/**
 * Analyseert afgeronde rondetijden.
 *
 * Later kunnen we dezelfde component gebruiken
 * voor echte GT7-rondetijden.
 */
export default function LapTimeAnalysis({
  laps,
}: LapTimeAnalysisProps) {
  const statistics = useMemo(() => {
    if (laps.length === 0) {
      return null;
    }

    const totalTime = laps.reduce(
      (sum, lap) => sum + lap.lapTimeMs,
      0
    );

    const average = totalTime / laps.length;
    const best = Math.min(...laps.map((lap) => lap.lapTimeMs));
    const last = laps[laps.length - 1].lapTimeMs;

    return {
      average,
      best,
      last,
    };
  }, [laps]);

  return (
    <section className="panel lap-analysis-panel">
      <div className="lap-analysis-heading">
        <div>
          <h2>Lap Time Analysis</h2>
          <p>Lap times and consistency</p>
        </div>

        <span className="strategy-label">
          {laps.length} completed laps
        </span>
      </div>

      <div className="lap-stats-grid">
        <div className="strategy-stat">
          <span>Last Lap</span>
          <strong>
            {statistics
              ? formatLapTime(statistics.last)
              : "--:--.---"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Best Lap</span>
          <strong>
            {statistics
              ? formatLapTime(statistics.best)
              : "--:--.---"}
          </strong>
        </div>

        <div className="strategy-stat">
          <span>Average Lap Time</span>
          <strong>
            {statistics
              ? formatLapTime(statistics.average)
              : "--:--.---"}
          </strong>
        </div>
      </div>

      <div className="lap-table-container">
        <table className="lap-table">
          <thead>
            <tr>
              <th>Lap</th>
              <th>Lap Time</th>
              <th>Difference to Best</th>
            </tr>
          </thead>

          <tbody>
            {laps.length === 0 ? (
              <tr>
                <td colSpan={3} className="lap-empty">
                  Complete a lap to see lap time analysis.
                </td>
              </tr>
            ) : (
              laps.map((lap) => {
                const difference =
                  lap.lapTimeMs - (statistics?.best ?? 0);

                return (
                  <tr key={lap.lap}>
                    <td>{lap.lap}</td>
                    <td>{formatLapTime(lap.lapTimeMs)}</td>
                    <td>
                      {difference === 0
                        ? "BEST"
                        : `+${(difference / 1000).toFixed(3)}s`}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
