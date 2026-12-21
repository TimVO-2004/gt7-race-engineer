import {useState} from "react"
import "../src/App.css"
import Sharing from "../src/cloud/Sharing"
import {type Frame, stale, consumption} from "../src/cloud/frame"
import TelemetryCard from "../src/components/TelemetryCard"
import PitstopStrategy from "../src/components/PitstopStrategy"
import {fuelSummary,type FuelLapRecord} from "../src/fuel"
import {formatLapTime} from "../src/lapTime"
import {STRATEGY_DEFAULTS} from "../src/types/settings"

type View = {frame?:Frame, anchor?:Frame, history:FuelLapRecord[], expired?:boolean}

function update(prev:View, frame:Frame|null, now:number): View {
  if (!frame || stale(frame,now)) return {history:[], expired:!!frame}
  const old = prev.frame
  if (old === frame) return prev
  if (!old || old.s !== frame.s || old.n !== frame.n || old.l > frame.l ||
      frame.l > old.l+1 || frame.f > old.f || frame.t-old.t > 3000) return {frame,history:[]}
  if (frame.l === old.l) return {...prev,frame}
  const lap = prev.anchor && consumption(prev.anchor,frame)
  return {frame,anchor:frame,history:lap ? [...prev.history.slice(-9),lap] : []}
}

export default function Dashboard() {
  const [{frame:x,history,expired},setView] = useState<View>({history:[]})
  const mean = fuelSummary(history)?.fuelPerLap
  return <main className="app online">
    <span className="subtitle">GT7 RACE ENGINEER / REMOTE</span>
    <Sharing receive={(data,now)=>setView(prev=>update(prev,data,now))}/>
    {expired && <h2 role="alert">Stale telemetry · waiting for driver</h2>}
    {!x && !expired && <p>No telemetry received</p>}
    {x && <>
      <h2>{x.s ? "Simulation" : "GT7"} · received telemetry</h2>
      <div className="readings">
        <TelemetryCard title="Speed" value={x.v} unit="km/h"/>
        <TelemetryCard title="RPM" value={x.r}/>
        <TelemetryCard title="Gear" value={x.g}/>
        <TelemetryCard title="Fuel" value={x.f.toFixed(2)} unit="L"/>
        <TelemetryCard title="Throttle" value={x.a} unit="%"/>
        <TelemetryCard title="Brake" value={x.b} unit="%"/>
        <TelemetryCard title="Lap" value={`${x.l>0?x.l:"—"} / ${x.n>0?x.n:"—"}`}/>
        <TelemetryCard title="Last lap" value={formatLapTime(x.p)}/>
        <TelemetryCard title="Best lap" value={formatLapTime(x.h)}/>
      </div>
      <h2>Engineer · local estimates</h2>
      <p role="status">{mean ?
        `${mean.toFixed(2)} L/lap · ${x.f <= mean*2 ? "Low fuel — plan a stop" : "Estimated range: "+(x.f/mean).toFixed(1)+" laps"}` :
        "Waiting for two consecutive lap crossings to measure fuel use."}</p>
      {history.length>0 && x.l>0 && x.n>=x.l && x.c>0 &&
        <PitstopStrategy settings={STRATEGY_DEFAULTS} telemetry={{fuel:x.f,fuelCapacity:x.c,totalLaps:x.n}}
          completedLaps={x.l-1} fuelHistory={history}/>}
    </>}
  </main>
}
