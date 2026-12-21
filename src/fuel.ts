export interface FuelLapRecord {
  lap: number
  fuelUsed: number
}

export function fuelSummary(history: FuelLapRecord[]) {
  let total = 0, count = 0
  for (const {fuelUsed} of history) {
    if (Number.isFinite(fuelUsed) && fuelUsed > 0) {
      total += fuelUsed
      count++
    }
  }
  return count ? {fuelPerLap: total / count, sampleCount: count} : null
}
