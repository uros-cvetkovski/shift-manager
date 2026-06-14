import type { ShiftType } from "@/lib/shift-templates";

export const MONTHS = [
  "januar",
  "februar",
  "mart",
  "april",
  "maj",
  "jun",
  "jul",
  "avgust",
  "septembar",
  "oktobar",
  "novembar",
  "decembar",
];

/** "9–15. jun 2026." ili "30. jun – 6. jul 2026." */
export function weekLabel(start: Date, end: Date): string {
  const sm = start.getMonth();
  const em = end.getMonth();
  if (sm === em) {
    return `${start.getDate()}–${end.getDate()}. ${MONTHS[sm]} ${end.getFullYear()}.`;
  }
  return `${start.getDate()}. ${MONTHS[sm]} – ${end.getDate()}. ${MONTHS[em]} ${end.getFullYear()}.`;
}

// Boje pilula po tipu smene — konzistentno za oba bazena i obe uloge.
export const TYPE_STYLES: Record<ShiftType, { pill: string; dot: string }> = {
  prva: { pill: "border-sky-300 bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  druga: {
    pill: "border-amber-300 bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
  },
  jutarnja: {
    pill: "border-blue-300 bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
  },
  dnevna: {
    pill: "border-yellow-400 bg-yellow-50 text-yellow-700",
    dot: "bg-yellow-500",
  },
  nocna: {
    pill: "border-violet-300 bg-violet-50 text-violet-700",
    dot: "bg-violet-500",
  },
};
