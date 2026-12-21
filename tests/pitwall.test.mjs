import test from "node:test"
import assert from "node:assert/strict"
import { appendPoint, fuelPercent, fromFrame, speedValue } from "../src/pitwall/readings.ts"
import { empty, update } from "../src/pitwall/liveView.ts"
import { encode } from "../src/cloud/frame.ts"
import { generateTelemetry } from "../src/simulation/telemetry.ts"

test("display units leave Firebase readings untouched; tank size is not assumed", () => {
  const frame = encode(generateTelemetry(8), true, 100)
  const x = fromFrame(frame)
  assert.equal(speedValue(161, "mph"), 100)
  assert.equal(speedValue(161, "km/h"), 161)
  assert.deepEqual(encode(x, true, 100), frame)
  assert.equal(fuelPercent({ fuel: 15, fuelCapacity: 60 }), 25)
  assert.equal(fuelPercent({ fuel: 0, fuelCapacity: 60 }), 0)
  for (const fuelCapacity of [undefined, 0, -1, NaN, Infinity, 10]) {
    assert.equal(fuelPercent({ fuel: 15, fuelCapacity }), undefined)
  }
})

test("trace is bounded by both time and count; interruptions clear it", () => {
  let points = []
  for (let i = 0; i < 1300; i++) points = appendPoint(points, { speed: i }, i / 40)
  assert.equal(points.length, 600)
  assert.equal(points.at(-1).speed, 1299)
  for (let i = 33; i < 80; i++) points = appendPoint(points, { rpm: 100 }, i)
  assert.equal(points[0].time, 49)
  assert.equal(appendPoint(points, {}, 83).length, 1)
  assert.equal(appendPoint(points, {}, 0).length, 1)
})

test("no stale values, repeated ticks or partial laps in estimates", () => {
  const first = encode(generateTelemetry(35), true, 1000)
  const second = encode(generateTelemetry(91), true, 2000)
  const third = encode(generateTelemetry(180), true, 3000)
  let view = update(empty, first, 1000)
  assert.equal(update(view, first, 1200), view)
  view = update(view, second, 2000)
  assert.equal(view.history.length, 0)
  view = update(view, third, 3000)
  assert.deepEqual(view.history, [{ lap: 2, fuelUsed: second.f - third.f }])
  for (const change of [{ s: false }, { f: third.f + 2 }, { l: 1 }, { l: 6 }]) {
    const reset = update(view, { ...third, ...change, t: 3100 }, 3100)
    assert.equal(reset.history.length, 0)
    assert.equal(reset.points.length, 1)
  }
  assert.deepEqual(update(view, third, 6001), { ...empty, expired: true })
  assert.equal(update(view, null, 3000), empty)
})
