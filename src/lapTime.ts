/**
 * Zet een rondetijd om naar minuten:seconden.milliseconden.
 */
export function formatLapTime(milliseconds: number): string {
  if (milliseconds <= 0) {
    return "--:--.---";
  }

  const minutes = Math.floor(milliseconds / 60000);
  const seconds = Math.floor((milliseconds % 60000) / 1000);
  const ms = Math.floor(milliseconds % 1000);

  return (
    `${minutes}:` +
    `${String(seconds).padStart(2, "0")}.` +
    `${String(ms).padStart(3, "0")}`
  );
}

