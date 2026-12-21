import { Badge, Panel, Icon } from "../pitwall/UI"

import { useEffect, useState } from "react"

import type { SavedRace } from "../types/raceHistory"
import { formatLapTime } from "../lapTime"

interface RaceHistoryProps {
  // Wordt verhoogd wanneer een nieuwe race is opgeslagen.
  refreshKey: number
}

/**
 * Race History
 *
 * Toont lokaal opgeslagen races en maakt het mogelijk
 * om resultaten te bekijken en races te verwijderen.
 */
export default function RaceHistory({ refreshKey }: RaceHistoryProps) {
  const [races, setRaces] = useState<SavedRace[]>([])
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  /**
   * Haal de opgeslagen races op via Electron.
   */
  useEffect(() => {
    let active = true

    async function loadRaces() {
      setIsLoading(true)
      setError(null)

      try {
        const result = await window.electronAPI.getRaceHistory()

        if (active) {
          setRaces(result)
        }
      } catch (err) {
        console.error("Could not load race history:", err)

        if (active) {
          setError("Failed to load saved races.")
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void loadRaces()

    return () => {
      active = false
    }
  }, [refreshKey])

  /**
   * Verwijder één opgeslagen race.
   */
  async function handleDelete(raceId: string) {
    const confirmed = window.confirm("Are you sure you want to delete this race?")

    if (!confirmed) {
      return
    }

    try {
      const updatedRaces = await window.electronAPI.deleteRace(raceId)

      setRaces(updatedRaces)

      if (selectedRaceId === raceId) {
        setSelectedRaceId(null)
      }
    } catch (err) {
      console.error("Could not delete race:", err)
      setError("Failed to delete the selected race.")
    }
  }

  const selectedRace = races.find((race) => race.id === selectedRaceId) ?? null

  const [search, setSearch] = useState("")
  const date = (r: SavedRace) => new Date(r.date).toLocaleString()
  const found = races.filter((r) =>
    [date(r), r.date, r.source, r.id, formatLapTime(r.bestLapMs)]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  const r = selectedRace
  return (
    <div className="grid gap-4">
      {error && (
        <p role="alert" className="text-critical">
          {error}
        </p>
      )}
      {r ? (
        <>
          <div className="flex flex-wrap justify-between gap-2">
            <button className="btn" onClick={() => setSelectedRaceId(null)}>
              Back to race history
            </button>
            <button className="btn text-critical" onClick={() => void handleDelete(r.id)}>
              Delete race
            </button>
          </div>
          <Panel title="Session summary" icon="flag" extra={<Badge>{r.source.toUpperCase()}</Badge>}>
            <dl className="grid gap-4 p-4 sm:grid-cols-3">
              {[
                ["Race date", date(r)],
                ["Laps", r.completedLaps + " / " + r.totalLaps],
                ["Total time", formatLapTime(r.totalTimeMs)],
                ["Best lap", formatLapTime(r.bestLapMs)],
                ["Average lap", formatLapTime(r.averageLapMs)],
                ["Starting fuel", r.startingFuel.toFixed(2) + " L"],
                ["Remaining fuel", r.remainingFuel.toFixed(2) + " L"],
                ["Fuel used", r.totalFuelUsed.toFixed(2) + " L"],
              ].map(([key, v]) => (
                <div key={key}>
                  <dt className="text-muted">{key}</dt>
                  <dd className="mt-1 font-mono">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Lap history" icon="clock">
            <table>
              <thead>
                <tr>
                  <th>Lap</th>
                  <th>Time</th>
                  <th>Fuel used</th>
                </tr>
              </thead>
              <tbody>
                {r.laps.map((l) => (
                  <tr key={l.lap}>
                    <td>{l.lap}</td>
                    <td className={l.lapTimeMs === r.bestLapMs ? "text-ok" : ""}>
                      {formatLapTime(l.lapTimeMs)}
                    </td>
                    <td>{l.fuelUsed.toFixed(2)} L</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      ) : (
        <Panel title="Race sessions" icon="history" extra={<Badge>{found.length} SESSIONS</Badge>}>
          <div className="p-4">
            <label className="text-muted">
              Find a race
              <input
                className="field max-w-md sm:ml-3"
                placeholder="Search date, source, ID or best lap"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
          {isLoading ? (
            <p className="p-4">Loading…</p>
          ) : found.length ? (
            <ul className="divide-y divide-edge border-t border-edge">
              {found.map((item) => (
                <li key={item.id}>
                  <button
                    className="flex min-h-16 w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-base"
                    onClick={() => setSelectedRaceId(item.id)}
                  >
                    <span>
                      <span className="block font-semibold">{date(item)}</span>
                      <span className="text-muted">
                        {item.source.toUpperCase()} · {item.completedLaps} laps
                      </span>
                    </span>
                    <span className="flex items-center gap-3 font-mono">
                      Best {formatLapTime(item.bestLapMs)} <Icon name="arrow" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div role="status" className="border-t border-edge p-6">
              {races.length ? (
                <>
                  <p>No matching races</p>
                  <button className="btn mt-3" onClick={() => setSearch("")}>
                    Clear search
                  </button>
                </>
              ) : (
                <p>No saved races yet. Complete a simulation to save a race.</p>
              )}
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}
