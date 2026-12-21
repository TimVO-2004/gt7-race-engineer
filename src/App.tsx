import type { GT7ConnectionStatus, GT7StatusEvent } from "./types/electron"
import Shell, { type Page } from "./pitwall/Shell"
import Board from "./pitwall/Board"
import { Panel, Icon, Modal } from "./pitwall/UI"
import { useSharing } from "./cloud/useSharing"
import { appendPoint, type Point } from "./pitwall/readings"
import Sharing from "./cloud/Sharing"
import { empty, update } from "./pitwall/liveView"
import { encode, valid, type Sample } from "./cloud/frame"

import RaceHistory from "./components/RaceHistory"
import { useEffect, useRef, useState } from "react"
import type { SavedRace } from "./types/raceHistory"
import Settings from "./components/Settings"
import { DEFAULT_SETTINGS, type AppSettings } from "./types/settings"

import { lazy, Suspense } from "react"
import type { TelemetrySample } from "./components/TelemetryGraphs"

import RaceStrategy, { type FuelLapRecord } from "./components/RaceStrategy"

import LapTimeAnalysis, { type LapRecord } from "./components/LapTimeAnalysis"

import PitstopStrategy from "./components/PitstopStrategy"

import {
  createEngineerState,
  createSessionStartMessage,
  processEngineerMessages,
  type EngineerMessage,
} from "./engineer/messageEngine"

import {
  createInitialTelemetry,
  generateTelemetry,
  getCompletedLaps,
  getLapEndTime,
  SIMULATED_LAP_TIMES,
  RACE_DURATION,
  TOTAL_LAPS,
} from "./simulation/telemetry"

const TelemetryGraphs = lazy(() => import("./components/TelemetryGraphs"))

const HISTORY_DURATION = 60
const MAX_MESSAGES = 100

/** Controleer IPC-data voordat deze in React wordt gebruikt. */
function isSample(value: unknown): value is Sample {
  if (typeof value !== "object" || value === null) return false
  const data = value as Record<string, unknown>
  return (
    [
      "speed",
      "rpm",
      "fuel",
      "throttle",
      "brake",
      "fuelCapacity",
      "currentLap",
      "totalLaps",
      "lastLapMs",
      "bestLapMs",
    ].every((key) => typeof data[key] === "number" && Number.isFinite(data[key])) &&
    (typeof data.gear === "number" || typeof data.gear === "string")
  )
}

/**
 * Hoofdcomponent van de GT7 Race Engineer.
 *
 * De simulatie wordt hier beheerd, zodat deze
 * actief blijft wanneer de gebruiker wisselt
 * tussen de verschillende tabbladen.
 */
function App() {
  // Verhoog deze waarde wanneer de racegeschiedenis vernieuwd moet worden.
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)

  // Centrale instellingen voor alle strategiecomponenten.
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS })

  // Status van de echte GT7 UDP-verbinding, los van de simulatie.
  const [gt7Status, setGT7Status] = useState<GT7ConnectionStatus>("disconnected")
  const [gt7PacketCount, setGT7PacketCount] = useState(0)
  const [gt7Message, setGT7Message] = useState("")
  const [gt7Busy, setGT7Busy] = useState(false)
  // Live-modus staat los van de bestaande simulatie.
  const [liveMode, setLiveMode] = useState(false)
  const [liveView, setLiveView] = useState(empty)
  const [liveTelemetry, setLiveTelemetry] = useState<Sample | null>(null)
  const liveModeRef = useRef(false)

  const [points, setPoints] = useState<Point[]>([])
  const [current, setCurrent] = useState(0)
  const [stale, setStale] = useState(false)
  const lastPacket = useRef(0)

  // Ontvang maximaal de reeds door Electron begrensde live-updates.
  useEffect(() => {
    const unsubscribe = window.electronAPI.onGT7Telemetry((data: unknown) => {
      if (liveModeRef.current && isSample(data)) {
        const now = Date.now()
        const frame = encode(data, false, now)
        if (!valid(frame)) return
        lastPacket.current = now
        setStale(false)
        setLiveView((prev) => update(prev, frame, now))
        setLiveTelemetry(data)
      }
    })
    return unsubscribe
  }, [])

  // Luister naar statusberichten vanuit het Electron-hoofdproces.
  useEffect(() => {
    const unsubscribe = window.electronAPI.onGT7Status((event: GT7StatusEvent) => {
      setGT7Status(event.status)
      if (typeof event.packetCount === "number") {
        setGT7PacketCount(event.packetCount)
      }
      if (event.message) setGT7Message(event.message)
    })
    return unsubscribe
  }, [])

  // Start de UDP-ontvanger. Dit schakelt nog niet over naar live dashboarddata.
  async function connectPS5() {
    setGT7Busy(true)
    setGT7Message("")
    // Voorkom dat gesimuleerde waarden livegegevens overschrijven.
    setIsSimulating(false)
    liveModeRef.current = true
    resetSource()
    setLiveMode(true)
    setLiveTelemetry(null)
    try {
      const result = await window.electronAPI.connectGT7()
      setGT7Status(result.status as GT7ConnectionStatus)
      if (result.message) setGT7Message(result.message)
    } catch (error) {
      liveModeRef.current = false
      resetSource()
      setLiveMode(false)
      setGT7Status("error")
      setGT7Message(error instanceof Error ? error.message : "GT7 connection failed.")
    } finally {
      setGT7Busy(false)
    }
  }

  // Stop de UDP-verbinding zonder de bestaande simulatie te wijzigen.
  async function disconnectPS5() {
    setGT7Busy(true)
    try {
      await window.electronAPI.disconnectGT7()
      resetSource()
      liveModeRef.current = false
      setLiveMode(false)
      setLiveTelemetry(null)
      setTelemetry(createInitialTelemetry())
      setGT7Status("disconnected")
      setGT7PacketCount(0)
      setGT7Message("Disconnected from GT7.")
    } catch (error) {
      setGT7Message(error instanceof Error ? error.message : "Disconnect failed.")
    } finally {
      setGT7Busy(false)
    }
  }

  // Actief tabblad.
  const [activeTab, setActiveTab] = useState<Page>("Dashboard")
  const [sharing, setSharing] = useState(false)
  const [units, setUnits] = useState(() => (localStorage.getItem("speedUnits") === "mph" ? "mph" : "km/h"))
  useEffect(() => {
    if (!liveMode) return
    const timer = setInterval(() => {
      if (lastPacket.current && Date.now() - lastPacket.current > 3000) {
        setStale(true)
        setLiveView(empty)
        setLiveTelemetry(null)
        lastPacket.current = 0
      }
    }, 250)
    return () => clearInterval(timer)
  }, [liveMode])
  function resetSource() {
    setLiveView(empty)
    lastPacket.current = 0
    setStale(false)
    setPoints([])
    setHistory([])
    setMessages([])
    setLapHistory([])
    setFuelHistory([])
    setCurrent(0)
  }
  // Simulatie en telemetrie.
  const [isSimulating, setIsSimulating] = useState(false)
  const [telemetry, setTelemetry] = useState(createInitialTelemetry)

  // Geschiedenis voor analyses.
  const [history, setHistory] = useState<TelemetrySample[]>([])
  const [fuelHistory, setFuelHistory] = useState<FuelLapRecord[]>([])
  const [lapHistory, setLapHistory] = useState<LapRecord[]>([])

  // Berichten van de Race Engineer.
  const [messages, setMessages] = useState<EngineerMessage[]>([])

  // Interne gegevens van de simulatie.
  const startTimeRef = useRef(0)
  const lapStartFuelRef = useRef(createInitialTelemetry().fuel)
  const recordedLaps = useRef<LapRecord[]>([])
  const recordedFuel = useRef<FuelLapRecord[]>([])
  const engineerStateRef = useRef(createEngineerState())
  // Voorkom dat dezelfde racesessie meerdere keren wordt opgeslagen.
  const raceSavedRef = useRef(false)

  /** Laad de opgeslagen instellingen bij het openen van de applicatie. */
  useEffect(() => {
    let active = true

    async function loadAppSettings() {
      try {
        const savedSettings = await window.electronAPI.getSettings()
        if (active) setSettings(savedSettings)
      } catch (error) {
        console.error("Failed to load app settings:", error)
      }
    }

    void loadAppSettings()
    return () => {
      active = false
    }
  }, [])

  /**
   * Voeg berichten toe aan het overzicht.
   * De nieuwste meldingen komen bovenaan.
   */
  function addMessages(newMessages: EngineerMessage[]) {
    if (newMessages.length === 0) {
      return
    }

    setMessages((previous) => [...newMessages.slice().reverse(), ...previous].slice(0, MAX_MESSAGES))
  }

  /**
   * Start of stop een simulatiesessie.
   */
  function toggleSimulation() {
    // Tijdens een liveverbinding is simulatie niet beschikbaar.
    if (liveMode) return
    resetSource()
    if (isSimulating) {
      setIsSimulating(false)
      setTelemetry(createInitialTelemetry())

      engineerStateRef.current = createEngineerState()
      return
    }

    // Een nieuwe simulatie mag opnieuw worden opgeslagen.
    raceSavedRef.current = false
    startTimeRef.current = performance.now()
    lapStartFuelRef.current = createInitialTelemetry().fuel
    recordedLaps.current = []
    recordedFuel.current = []
    engineerStateRef.current = createEngineerState()

    setTelemetry(createInitialTelemetry())
    setMessages([createSessionStartMessage()])

    setIsSimulating(true)
  }

  /**
   * Sla een afgeronde simulatie op via Electron.
   *
   * De gegevens worden als JSON bewaard in de
   * gebruikersdatamap van de applicatie.
   */
  async function saveCompletedRace(finalTelemetry: ReturnType<typeof generateTelemetry>) {
    // Controleer of alle rondetijden beschikbaar zijn.
    const laps = SIMULATED_LAP_TIMES.map((lapTimeMs, index) => {
      const lapNumber = index + 1

      // Bepaal het brandstofniveau aan het begin van de ronde.
      const startTime = lapNumber === 1 ? 0 : getLapEndTime(lapNumber - 1)

      const endTime = getLapEndTime(lapNumber)

      const startingFuel = generateTelemetry(startTime).fuel
      const endingFuel = generateTelemetry(endTime).fuel

      return {
        lap: lapNumber,
        lapTimeMs,
        fuelUsed: Math.max(0, startingFuel - endingFuel),
      }
    })

    // Bereken de totale racetijd.
    const totalTimeMs = laps.reduce((total, lap) => total + lap.lapTimeMs, 0)

    // Bereken de totale hoeveelheid verbruikte brandstof.
    const totalFuelUsed = laps.reduce((total, lap) => total + lap.fuelUsed, 0)

    // Stel de gegevens van de opgeslagen race samen.
    const savedRace: SavedRace = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      source: "simulation",

      totalLaps: finalTelemetry.totalLaps,
      completedLaps: laps.length,

      totalTimeMs,

      bestLapMs: Math.min(...laps.map((lap) => lap.lapTimeMs)),

      averageLapMs: totalTimeMs / laps.length,

      startingFuel: createInitialTelemetry().fuel,
      remainingFuel: finalTelemetry.fuel,
      totalFuelUsed,

      laps,
    }

    try {
      // Verstuur de racegegevens naar het Electron-hoofdproces.
      await window.electronAPI.saveRace(savedRace)

      // Laat Race History de nieuwe gegevens ophalen.
      setHistoryRefreshKey((previous) => previous + 1)
    } catch (error) {
      console.error("Failed to save race:", error)
    }
  }

  /**
   * Simuleer nieuwe telemetrie elke 100 ms.
   *
   * Deze useEffect staat in App en niet in
   * een afzonderlijk tabblad. Daardoor loopt
   * de simulatie door tijdens navigatie.
   */
  useEffect(() => {
    if (!isSimulating) {
      return
    }

    const interval = window.setInterval(() => {
      const elapsedSeconds = Math.min((performance.now() - startTimeRef.current) / 1000, RACE_DURATION)

      const newTelemetry = generateTelemetry(elapsedSeconds)

      setTelemetry(newTelemetry)
      setPoints((prev) => appendPoint(prev, newTelemetry, elapsedSeconds))

      // Bewaar de laatste 60 seconden.
      const sample: TelemetrySample = {
        time: Number(elapsedSeconds.toFixed(2)),
        fuel: newTelemetry.fuel,
        speed: newTelemetry.speed,
        rpm: newTelemetry.rpm,
        throttle: newTelemetry.throttle,
        brake: newTelemetry.brake,
      }

      setHistory((previous) => {
        const minimumTime = elapsedSeconds - HISTORY_DURATION

        return [...previous.filter((point) => point.time >= minimumTime), sample]
      })

      // Verwerk nieuwe afgeronde ronden.
      const completedLaps = getCompletedLaps(elapsedSeconds)

      setCurrent(Math.round(1000 * (elapsedSeconds - getLapEndTime(completedLaps))))
      // De engine en UI gebruiken dezelfde records. Alleen bij een rondewissel is er nieuw werk.
      if (recordedLaps.current.length < completedLaps) {
        const laps = recordedLaps.current.slice()
        const fuel = recordedFuel.current.slice()
        while (laps.length < completedLaps) {
          const lap = laps.length + 1
          const end = generateTelemetry(getLapEndTime(lap)).fuel
          const fuelUsed = lapStartFuelRef.current - end
          laps.push({ lap, lapTimeMs: SIMULATED_LAP_TIMES[lap - 1] })
          if (fuelUsed > 0) fuel.push({ lap, fuelUsed })
          lapStartFuelRef.current = end
        }
        recordedLaps.current = laps
        recordedFuel.current = fuel
        setLapHistory(laps)
        setFuelHistory(fuel)
      }

      const raceFinished = elapsedSeconds >= RACE_DURATION

      const result = processEngineerMessages(
        newTelemetry,
        recordedLaps.current,
        recordedFuel.current,
        engineerStateRef.current,
        raceFinished,
        settings,
      )

      engineerStateRef.current = result.state
      addMessages(result.messages)

      // Sla de race precies één keer op wanneer de finish is bereikt.
      if (raceFinished) {
        if (!raceSavedRef.current) {
          raceSavedRef.current = true

          void saveCompletedRace(newTelemetry)
        }

        setIsSimulating(false)
      }
    }, settings.telemetryUpdateInterval)

    return () => window.clearInterval(interval)
  }, [isSimulating, settings])

  // Gemiddelde rondetijd.
  const averageLapMs =
    lapHistory.length > 0 ? lapHistory.reduce((sum, lap) => sum + lap.lapTimeMs, 0) / lapHistory.length : 0

  // Livegegevens alleen tonen wanneer de decoder geldige data heeft geleverd.
  const liveReady = liveMode && gt7Status === "connected" && liveTelemetry !== null

  const finished = !isSimulating && lapHistory.length === TOTAL_LAPS
  const sim = isSimulating || finished
  const live = liveReady ? liveTelemetry : null
  const active = !!live || sim
  const expired = stale && liveMode
  const source = expired
    ? "Stale"
    : liveMode
      ? "GT7"
      : isSimulating
        ? "Simulation"
        : finished
          ? "Simulation finished"
          : "Idle"
  const cloud = useSharing(undefined, isSimulating ? telemetry : live, isSimulating)
  const data = live ?? (sim ? telemetry : {})
  const ps5 =
    gt7Status === "waiting" ? "Waiting for telemetry" : gt7Status[0].toUpperCase() + gt7Status.slice(1)
  const session = expired
    ? "Stale telemetry"
    : finished
      ? "Finished"
      : active
        ? "Active"
        : liveMode || cloud.joined
          ? "Waiting for telemetry"
          : "Idle"
  return (
    <Shell
      page={activeTab}
      navigate={setActiveTab}
      firebase={cloud.status}
      ps5={ps5}
      source={source}
      session={session}
      controls={
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            disabled={gt7Busy}
            onClick={() => void (liveMode ? disconnectPS5() : connectPS5())}
          >
            {gt7Busy ? "Connecting…" : liveMode ? "Disconnect PS5" : "Connect PS5"}
          </button>
          <button className={isSimulating ? "btn" : "primary"} disabled={liveMode} onClick={toggleSimulation}>
            {isSimulating ? "Stop Simulation" : "Start Simulation"}
          </button>
        </div>
      }
      action={
        activeTab === "Dashboard" && (
          <button className="btn" onClick={() => setSharing(true)}>
            <Icon name="share" />
            Session sharing{cloud.joined ? " · " + cloud.status : ""}
          </button>
        )
      }
    >
      {sharing && (
        <Modal title="Session sharing" onClose={() => setSharing(false)}>
          <Sharing cloud={cloud} driver />
        </Modal>
      )}
      {activeTab === "Dashboard" && (
        <>
          {(liveMode || gt7Message) && (
            <p className="mb-3 text-muted" role="status">
              {ps5} · {gt7PacketCount} packets · {gt7Message}
            </p>
          )}
          <Board
            x={data}
            units={units}
            points={live ? liveView.points : active ? points : []}
            state={
              expired ? "STALE" : !active ? "WAITING" : finished ? "FINISHED" : sim ? "SIMULATION" : "LIVE"
            }
            source={source}
            code={cloud.joined ? cloud.race : ""}
            position={sim ? telemetry.position + " / " + telemetry.totalCars : undefined}
            settings={settings}
            completed={sim ? lapHistory.length : undefined}
            current={sim && !finished ? current : undefined}
            average={sim ? averageLapMs : undefined}
            fuelHistory={live ? liveView.history : fuelHistory}
            notes={{ messages, onClear: () => setMessages([]) }}
          >
            {sim && (
              <Panel title="Tyre Temperatures" icon="pulse">
                <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
                  {["FL", "FR", "RL", "RR"].map((name, i) => (
                    <div key={name}>
                      <span className="text-muted">{name}</span>{" "}
                      <span className="font-mono">{telemetry.tyreTemperatures[i].toFixed(1)}°C</span>
                    </div>
                  ))}
                </div>
              </Panel>
            )}
          </Board>
        </>
      )}
      {activeTab === "Strategy" && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {sim && <RaceStrategy telemetry={telemetry} fuelHistory={live ? liveView.history : fuelHistory} />}
          <PitstopStrategy
            telemetry={data}
            fuelHistory={live ? liveView.history : fuelHistory}
            completedLaps={live ? live.currentLap - 1 : lapHistory.length}
            settings={settings}
          />
          {!sim && (
            <p className="text-muted">
              Fuel estimates use measured laps. Live data requires two consecutive lap crossings.
            </p>
          )}
        </div>
      )}
      {activeTab === "Coaching" &&
        (sim ? (
          <div className="grid gap-4">
            <LapTimeAnalysis laps={lapHistory} />
            <Suspense fallback={<p>Loading graphs…</p>}>
              <TelemetryGraphs laps={lapHistory} units={units} history={history} />
            </Suspense>
          </div>
        ) : (
          <p className="text-muted">Start a simulation to review laps and driving telemetry.</p>
        ))}
      {activeTab === "Race History" && <RaceHistory refreshKey={historyRefreshKey} />}
      {activeTab === "Settings" && (
        <Settings
          onSettingsSaved={setSettings}
          units={units}
          changeUnits={(v) => {
            localStorage.setItem("speedUnits", v)
            setUnits(v)
          }}
        />
      )}
    </Shell>
  )
}
export default App
