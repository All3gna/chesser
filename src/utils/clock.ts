export function formatMatchClock(ms: number): string {
  const clamped = Math.max(0, ms);

  if (clamped >= 60_000) {
    const totalSeconds = Math.floor(clamped / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  const totalTenths = Math.floor(clamped / 100);
  const seconds = Math.floor(totalTenths / 10);
  const tenths = totalTenths % 10;
  return `${String(seconds).padStart(2, '0')}.${tenths}s`;
}

export function isUrgentClock(ms: number): boolean {
  return ms > 0 && ms < 60_000;
}
