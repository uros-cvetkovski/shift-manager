// Šabloni smena — radna vremena po bazenu, tipu smene i danu u nedelji.
// Zatvoreni bazen radi radnim danima; trajanje prve smene zavisi od dana.
// Otvoreni bazen ima ista vremena svakog dana.

export type Pool = "zatvoreni" | "otvoreni";
export type ShiftType = "prva" | "druga" | "jutarnja" | "dnevna" | "nocna";

export const POOL_LABELS: Record<Pool, string> = {
  zatvoreni: "Zatvoreni bazen",
  otvoreni: "Otvoreni bazen",
};

export const TYPE_LABELS: Record<ShiftType, string> = {
  prva: "Prva smena",
  druga: "Druga smena",
  jutarnja: "Jutarnja smena",
  dnevna: "Dnevna smena",
  nocna: "Noćna smena",
};

export const TYPES_BY_POOL: Record<Pool, ShiftType[]> = {
  zatvoreni: ["prva", "druga"],
  otvoreni: ["jutarnja", "dnevna", "nocna"],
};

/** ISO dan u nedelji: 1 = ponedeljak ... 7 = nedelja */
function isoWeekday(dateStr: string): number {
  const day = new Date(`${dateStr}T00:00:00`).getDay();
  return day === 0 ? 7 : day;
}

/**
 * Vraća radno vreme iz šablona za dati bazen, tip smene i datum,
 * ili null ako šablon za taj dan ne postoji (npr. zatvoreni vikendom).
 */
export function templateFor(
  pool: Pool,
  type: ShiftType,
  dateStr: string
): { start: string; end: string } | null {
  const wd = isoWeekday(dateStr);

  if (pool === "zatvoreni") {
    if (wd > 5) return null; // vikendom ne radi
    if (type === "prva") {
      // pon/sre/pet 06–10, uto/čet 06–09
      return [1, 3, 5].includes(wd)
        ? { start: "06:00", end: "10:00" }
        : { start: "06:00", end: "09:00" };
    }
    if (type === "druga") return { start: "13:00", end: "18:00" };
    return null;
  }

  // otvoreni bazen — svaki dan ista vremena
  switch (type) {
    case "jutarnja":
      return { start: "06:00", end: "09:00" };
    case "dnevna":
      return { start: "10:00", end: "19:00" };
    case "nocna":
      return { start: "20:30", end: "23:00" };
    default:
      return null;
  }
}
