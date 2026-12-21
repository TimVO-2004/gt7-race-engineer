
import { useEffect, useState } from "react";

import type { SavedRace } from "../types/raceHistory";
import { formatLapTime } from "../lapTime";

interface RaceHistoryProps {
  // Wordt verhoogd wanneer een nieuwe race is opgeslagen.
  refreshKey: number;
}

/**
 * Race History
 *
 * Toont lokaal opgeslagen races en maakt het mogelijk
 * om resultaten te bekijken en races te verwijderen.
 */
export default function RaceHistory({
  refreshKey,
}: RaceHistoryProps) {
  const [races, setRaces] = useState<SavedRace[]>([]);
  const [selectedRaceId, setSelectedRaceId] =
    useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Haal de opgeslagen races op via Electron.
   */
  useEffect(() => {
    let active = true;

    async function loadRaces() {
      setIsLoading(true);
      setError(null);

      try {
        const result = await window.electronAPI.getRaceHistory();

        if (active) {
          setRaces(result);
        }
      } catch (err) {
        console.error("Could not load race history:", err);

        if (active) {
          setError("Failed to load saved races.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadRaces();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  /**
   * Verwijder één opgeslagen race.
   */
  async function handleDelete(raceId: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this race?"
    );

    if (!confirmed) {
      return;
    }

    try {
      const updatedRaces =
        await window.electronAPI.deleteRace(raceId);

      setRaces(updatedRaces);

      if (selectedRaceId === raceId) {
        setSelectedRaceId(null);
      }
    } catch (err) {
      console.error("Could not delete race:", err);
      setError("Failed to delete the selected race.");
    }
  }

  const selectedRace =
    races.find((race) => race.id === selectedRaceId) ?? null;

  return (
    <section className="panel race-history-panel">
      <div className="race-history-heading">
        <div>
          <h2>Race History</h2>
          <p>Saved race sessions and lap statistics</p>
        </div>

        <span className="strategy-label">
          {races.length} saved races
        </span>
      </div>

      {error && (
        <p className="race-history-error">{error}</p>
      )}

      {isLoading ? (
        <p className="race-history-empty">
          Loading saved races...
        </p>
      ) : races.length === 0 ? (
        <p className="race-history-empty">
          No saved races yet. Complete a simulation
          to save your first race.
        </p>
      ) : (
        <div className="race-history-list">
          {races.map((race) => (
            <div
              className="race-history-item"
              key={race.id}
            >
              <div className="race-history-item-info">
                <strong>
                  {new Date(race.date).toLocaleString()}
                </strong>

                <span>
                  {race.source === "simulation"
                    ? "Simulation"
                    : "Gran Turismo 7"}
                  {" • "}
                  {race.completedLaps}/{race.totalLaps} laps
                </span>
              </div>

              <div className="race-history-actions">
                <button
                  onClick={() =>
                    setSelectedRaceId(
                      selectedRaceId === race.id
                        ? null
                        : race.id
                    )
                  }
                >
                  {selectedRaceId === race.id
                    ? "Close"
                    : "View"}
                </button>

                <button
                  className="race-history-delete"
                  onClick={() => void handleDelete(race.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detailweergave van de geselecteerde race */}
      {selectedRace && (
        <div className="race-history-details">
          <h3>Race Details</h3>

          <div className="strategy-grid">
            <div className="strategy-stat">
              <span>Total Race Time</span>
              <strong>
                {formatLapTime(selectedRace.totalTimeMs)}
              </strong>
            </div>

            <div className="strategy-stat">
              <span>Best Lap</span>
              <strong>
                {formatLapTime(selectedRace.bestLapMs)}
              </strong>
            </div>

            <div className="strategy-stat">
              <span>Average Lap</span>
              <strong>
                {formatLapTime(selectedRace.averageLapMs)}
              </strong>
            </div>

            <div className="strategy-stat">
              <span>Total Fuel Used</span>
              <strong>
                {selectedRace.totalFuelUsed.toFixed(1)} L
              </strong>
            </div>

            <div className="strategy-stat">
              <span>Remaining Fuel</span>
              <strong>
                {selectedRace.remainingFuel.toFixed(1)} L
              </strong>
            </div>
          </div>

          <div className="lap-table-container">
            <table className="lap-table">
              <thead>
                <tr>
                  <th>Lap</th>
                  <th>Lap Time</th>
                  <th>Fuel Used</th>
                </tr>
              </thead>

              <tbody>
                {selectedRace.laps.map((lap) => (
                  <tr key={lap.lap}>
                    <td>{lap.lap}</td>
                    <td>
                      {formatLapTime(lap.lapTimeMs)}
                    </td>
                    <td>
                      {lap.fuelUsed.toFixed(2)} L
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
