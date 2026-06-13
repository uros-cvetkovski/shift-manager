// Zajednička logika "da li je smena odrađena" i da li prijava ulazi u sate.

/** Da li je smeni istekla satnica u odnosu na sada. */
export function shiftEnded(
  date: string,
  endTime: string,
  todayStr: string,
  nowTime: string
): boolean {
  if (date < todayStr) return true;
  if (date > todayStr) return false;
  return endTime <= nowTime;
}

/** Svi odobreni spasioci ručno označeni kao prisutni (i ima ih bar jedan). */
export function allApprovedWorked(
  assignments: { status: string; worked: boolean | null }[]
): boolean {
  const approved = assignments.filter((a) => a.status === "approved");
  return approved.length > 0 && approved.every((a) => a.worked === true);
}

/**
 * Da li odobrena prijava ulazi u obračun sati:
 * - worked === false → ne (nije došao)
 * - worked === true  → da (menadžer potvrdio, bez obzira na vreme)
 * - worked === null  → samo ako je smeni istekla satnica
 */
export function assignmentCountsHours(
  worked: boolean | null,
  ended: boolean
): boolean {
  if (worked === false) return false;
  if (worked === true) return true;
  return ended;
}
