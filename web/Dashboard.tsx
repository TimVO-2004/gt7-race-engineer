import { useState } from "react"
import Shell from "../src/pitwall/Shell"
import Board from "../src/pitwall/Board"
import { Panel, Modal, Icon } from "../src/pitwall/UI"
import { fromFrame } from "../src/pitwall/readings"
import Sharing from "../src/cloud/Sharing"
import { useSharing } from "../src/cloud/useSharing"
import { empty, update } from "../src/pitwall/liveView"
import { fuelSummary } from "../src/fuel"
import { STRATEGY_DEFAULTS } from "../src/types/settings"

export default function Dashboard() {
  const [{ frame: x, history, expired, points }, setView] = useState(empty)
  const [confirm, setConfirm] = useState(false)
  const cloud = useSharing((data, now) => {
    if (!data) setConfirm(false)
    setView((prev) => update(prev, data, now))
  })
  const mean = fuelSummary(history)?.fuelPerLap
  const source = expired
    ? "Stale"
    : !x
      ? cloud.joined
        ? "Waiting"
        : "Not joined"
      : x.s
        ? "Simulation"
        : "GT7"
  const low = !!(mean && x && x.f <= mean * 2)
  const notes = x
    ? [
        {
          id: "estimate",
          type: low ? ("warning" as const) : ("info" as const),
          title: "Local estimate",
          lap: x.l,
          timestamp: "",
          text: !mean
            ? "Waiting for two consecutive lap crossings to measure fuel use."
            : low
              ? "Low fuel — plan a stop"
              : "Estimated range: " + (x.f / mean).toFixed(1) + " laps",
        },
      ]
    : []
  return (
    <Shell
      source={source}
      firebase={cloud.status}
      session={
        !cloud.joined ? "Not joined" : expired ? "Stale telemetry" : x ? "Active" : "Waiting for telemetry"
      }
      action={
        cloud.joined && (
          <button className="btn" onClick={() => setConfirm(true)}>
            <Icon name="exit" />
            Leave session
          </button>
        )
      }
    >
      {cloud.joined ? (
        <Board
          engineer
          source={source}
          code={cloud.race}
          units="km/h"
          x={x ? fromFrame(x) : {}}
          points={points}
          state={expired ? "STALE" : !x ? "WAITING" : x.s ? "SIMULATION" : "LIVE"}
          settings={STRATEGY_DEFAULTS}
          fuelHistory={history}
          notes={{ messages: notes }}
        />
      ) : (
        <div className="mx-auto mt-5 max-w-lg">
          <Panel title="Join a race session" icon="radio">
            <div className="p-5">
              <Sharing cloud={cloud} />
            </div>
          </Panel>
        </div>
      )}
      {confirm && cloud.joined && (
        <Modal title="Leave race session?" onClose={() => setConfirm(false)}>
          <p className="text-muted">You’ll return to sign-in. The Driver can continue sharing.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button className="btn" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                cloud.stop()
                setConfirm(false)
              }}
            >
              Leave session
            </button>
          </div>
        </Modal>
      )}
    </Shell>
  )
}
