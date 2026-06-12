// Obračun radnih sati iz vremena smene ("06:00:00" formata iz baze).

/** "06:00:00" → 6.0; "20:30:00" → 20.5 */
export function toHours(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h + m / 60;
}

export function shiftDuration(start: string, end: string): number {
  return toHours(end) - toHours(start);
}

/** 7.5 → "7h 30min" */
export function formatHours(h: number): string {
  const whole = Math.floor(h);
  const minutes = Math.round((h - whole) * 60);
  return minutes > 0 ? `${whole}h ${minutes}min` : `${whole}h`;
}
