import { type Frame, stale, consumption } from "../cloud/frame.ts"
import type { FuelLapRecord } from "../fuel"
import { appendPoint, fromFrame, type Point } from "./readings.ts"
type View = { frame?: Frame; anchor?: Frame; history: FuelLapRecord[]; expired?: boolean; points: Point[] }
export const empty: View = { history: [], points: [] }

export function update(prev: View, frame: Frame | null, now: number): View {
  if (!frame) return empty
  if (stale(frame, now)) return prev.expired ? prev : { ...empty, expired: true }
  const old = prev.frame
  if (old === frame) return prev
  const reset =
    !old ||
    old.s !== frame.s ||
    old.n !== frame.n ||
    old.l > frame.l ||
    frame.l > old.l + 1 ||
    frame.f > old.f ||
    frame.t - old.t > 3000 ||
    frame.t < old.t
  const points = appendPoint(reset ? [] : prev.points, fromFrame(frame), frame.t / 1000)
  if (reset) return { frame, history: [], points }
  if (frame.l === old.l) return { ...prev, frame, points }
  const lap = prev.anchor && consumption(prev.anchor, frame)
  return { frame, points, anchor: frame, history: lap ? [...prev.history.slice(-9), lap] : [] }
}
