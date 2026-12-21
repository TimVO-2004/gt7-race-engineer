import type { Sample, Frame } from "../cloud/frame"
export type Reading = Partial<Sample>
export type Point = Reading & { time: number }
export function fromFrame(x: Frame): Sample {
  return {
    speed: x.v,
    gear: x.g,
    rpm: x.r,
    fuel: x.f,
    fuelCapacity: x.c,
    throttle: x.a,
    brake: x.b,
    currentLap: x.l,
    totalLaps: x.n,
    lastLapMs: x.p,
    bestLapMs: x.h,
  }
}
export function appendPoint(points: Point[], x: Reading, time: number) {
  const last = points.at(-1)
  const keep = last && time >= last.time && time - last.time <= 3
  const start = keep ? points.findIndex((p) => time - p.time <= 30) : -1
  const next = start < 0 ? [] : points.slice(Math.max(start, points.length - 599))
  next.push({ ...x, time })
  return next
}
export function fuelPercent({ fuel, fuelCapacity }: Reading) {
  if (
    fuel == null ||
    !fuelCapacity ||
    !Number.isFinite(fuel) ||
    !Number.isFinite(fuelCapacity) ||
    fuel < 0 ||
    fuel > fuelCapacity
  )
    return
  return (100 * fuel) / fuelCapacity
}
export function speedValue(speed: number, units: string) {
  return Math.round(units === "mph" ? speed / 1.609344 : speed)
}
