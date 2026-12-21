import type { TelemetryData } from "../simulation/telemetry"

export type Sample = Pick<TelemetryData, "speed" | "rpm" | "fuel" | "fuelCapacity" | "throttle" | "brake" | "currentLap" | "totalLaps" | "lastLapMs" | "bestLapMs"> & {gear: string | number}

export function encode(x: Sample, simulated: boolean, time: number) {
  return {t:time, s:simulated, v:x.speed, r:x.rpm, g:x.gear, f:x.fuel, c:x.fuelCapacity,
    a:x.throttle, b:x.brake, l:x.currentLap, n:x.totalLaps,
    p:Math.max(0,x.lastLapMs), h:Math.max(0,x.bestLapMs)}
}
export type Frame = ReturnType<typeof encode>
const bounds = {"v":[0,1500],"r":[0,100000],"f":[0,5000],"c":[0,5000],"a":[0,100],"b":[0,100],"l":[-1,32767],"n":[-1,32767],"p":[0,86400000],"h":[0,86400000]}

export function valid(x: Frame): boolean {
  return !!x && Object.keys(x).length === 13 && Number.isSafeInteger(x.t) && typeof x.s === "boolean" &&
    (x.g === "N" || x.g === "R" || (typeof x.g === "number" && Number.isInteger(x.g) && x.g >= 0 && x.g <= 14)) &&
    Object.entries(bounds).every(([key,[min,max]]) => {
      const n = x[key as keyof typeof bounds]
      return Number.isFinite(n) && n >= min && n <= max && (!"lnph".includes(key) || Number.isInteger(n))
    })
}

export function stale(x: Frame, now: number) {
  return now - x.t > 3000 || x.t > now + 1000
}

export function consumption(start: Frame, end: Frame) {
  if (start.s !== end.s || start.l < 1 || end.l !== start.l + 1 || start.f <= end.f) return null
  return {lap:start.l, fuelUsed:start.f - end.f}
}
