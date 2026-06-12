import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  POOL_LABELS,
  TYPE_LABELS,
  TYPES_BY_POOL,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import {
  DAY_NAMES,
  SHORT_DAY_NAMES,
  addDays,
  formatTime,
  startOfWeek,
  toISODate,
} from "@/lib/dates";

const MONTHS = [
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

// Boje pilula po tipu smene — konzistentno za oba bazena.
const TYPE_STYLES: Record<ShiftType, { pill: string; dot: string }> = {
  prva: {
    pill: "border-sky-300 bg-sky-50 text-sky-700",
    dot: "bg-sky-500",
  },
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

/** "9–15. jun 2026." ili "30. jun – 6. jul 2026." */
function weekLabel(start: Date, end: Date): string {
  const sm = start.getMonth();
  const em = end.getMonth();
  if (sm === em) {
    return `${start.getDate()}–${end.getDate()}. ${MONTHS[sm]} ${end.getFullYear()}.`;
  }
  return `${start.getDate()}. ${MONTHS[sm]} – ${end.getDate()}. ${MONTHS[em]} ${end.getFullYear()}.`;
}

type ShiftRow = {
  id: string;
  shift_type: ShiftType;
  date: string;
  start_time: string;
  end_time: string;
  max_workers: number;
  shift_assignments: { status: string }[];
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; pool?: string }>;
}) {
  const sp = await searchParams;
  const pool: Pool = sp.pool === "otvoreni" ? "otvoreni" : "zatvoreni";

  const weekStart = startOfWeek(
    sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week)
      ? new Date(`${sp.week}T00:00:00`)
      : new Date()
  );
  const weekEnd = addDays(weekStart, 6);
  const weekStartStr = toISODate(weekStart);
  const weekEndStr = toISODate(weekEnd);
  const prevWeek = toISODate(addDays(weekStart, -7));
  const nextWeek = toISODate(addDays(weekStart, 7));
  const todayStr = toISODate(new Date());

  const supabase = await createClient();
  const [shiftsRes, todayRes] = await Promise.all([
    supabase
      .from("shifts")
      .select(
        "id, shift_type, date, start_time, end_time, max_workers, shift_assignments(status)"
      )
      .eq("pool", pool)
      .eq("status", "active")
      .gte("date", weekStartStr)
      .lte("date", weekEndStr)
      .order("start_time"),
    // Današnje smene izabranog bazena sa imenima odobrenih spasilaca.
    supabase
      .from("shifts")
      .select(
        "id, shift_type, start_time, end_time, max_workers, shift_assignments(status, user:profiles!user_id(full_name))"
      )
      .eq("pool", pool)
      .eq("status", "active")
      .eq("date", toISODate(new Date()))
      .order("start_time"),
  ]);

  const shifts = (shiftsRes.data ?? []) as ShiftRow[];
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const todayShifts = (todayRes.data ?? []) as any[];
  const byCell = new Map<string, ShiftRow[]>();
  for (const s of shifts) {
    const key = `${s.date}|${s.shift_type}`;
    const list = byCell.get(key) ?? [];
    list.push(s);
    byCell.set(key, list);
  }

  const types = TYPES_BY_POOL[pool];
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 text-zinc-600 hover:bg-zinc-100";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white">
      {/* Zaglavlje — isti raspored kontrola za oba bazena */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-lg font-semibold text-zinc-900">
            Sedmični raspored
          </h1>
          <div className="flex items-center gap-3">
            {types.map((t) => (
              <span
                key={t}
                className="flex items-center gap-1.5 text-sm text-zinc-500"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${TYPE_STYLES[t].dot}`}
                />
                {TYPE_LABELS[t].replace(" smena", "")}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-lg border border-zinc-300">
            {(Object.keys(POOL_LABELS) as Pool[]).map((p) => (
              <Link
                key={p}
                href={`/dashboard?week=${weekStartStr}&pool=${p}`}
                className={`px-3 py-1.5 text-sm font-medium ${
                  p === pool
                    ? "bg-blue-600 text-white"
                    : "bg-white text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                {POOL_LABELS[p]}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/dashboard?week=${prevWeek}&pool=${pool}`}
              className={navBtn}
            >
              ‹
            </Link>
            <Link
              href={`/dashboard?pool=${pool}`}
              className="text-sm font-medium text-zinc-700 hover:text-blue-700"
              title="Vrati na tekuću sedmicu"
            >
              {weekLabel(weekStart, weekEnd)}
            </Link>
            <Link
              href={`/dashboard?week=${nextWeek}&pool=${pool}`}
              className={navBtn}
            >
              ›
            </Link>
          </div>

          <Link
            href={`/shifts?new=1&pool=${pool}&week=${weekStartStr}`}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            + Dodaj smenu
          </Link>
        </div>
      </div>

      {/* Matrica: tipovi smena × dani */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-200">
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Smena
              </th>
              {days.map((day, i) => {
                const dayStr = toISODate(day);
                const isToday = dayStr === todayStr;
                return (
                  <th key={dayStr} className="px-2 py-3 text-center">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      {SHORT_DAY_NAMES[i]}
                    </span>
                    <span
                      className={`mt-1 inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                        isToday ? "bg-blue-600 text-white" : "text-zinc-700"
                      }`}
                    >
                      {day.getDate()}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {types.map((type) => (
              <tr key={type} className="border-b border-zinc-100">
                <td className="px-5 py-3">
                  <span className="flex items-center gap-2 font-medium text-zinc-900">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${TYPE_STYLES[type].dot}`}
                    />
                    {TYPE_LABELS[type].replace(" smena", "")}
                  </span>
                </td>
                {days.map((day) => {
                  const dayStr = toISODate(day);
                  const cell = byCell.get(`${dayStr}|${type}`) ?? [];
                  return (
                    <td key={dayStr} className="px-2 py-3 align-middle">
                      <div className="flex flex-col gap-1.5">
                        {cell.map((s) => {
                          const approved = s.shift_assignments.filter(
                            (a) => a.status === "approved"
                          ).length;
                          const pending = s.shift_assignments.filter(
                            (a) => a.status === "pending"
                          ).length;

                          return (
                            <Link
                              key={s.id}
                              href={`/shifts/${s.id}`}
                              className={`block rounded-xl border px-2 py-2 text-center transition-opacity hover:opacity-80 ${TYPE_STYLES[type].pill}`}
                            >
                              <span className="block whitespace-nowrap text-xs font-semibold">
                                {formatTime(s.start_time)}–
                                {formatTime(s.end_time)}
                              </span>
                              <span className="block whitespace-nowrap text-xs">
                                🛟 {approved}/{s.max_workers}
                                {pending > 0 && (
                                  <span className="font-semibold">
                                    {" "}
                                    • {pending} čeka
                                  </span>
                                )}
                              </span>
                            </Link>
                          );
                        })}

                        {cell.length === 0 && (
                          <Link
                            href={`/shifts?new=1&pool=${pool}&type=${type}&date=${dayStr}`}
                            title="Dodaj smenu za ovaj termin"
                            className="flex items-center justify-center rounded-xl border border-dashed border-zinc-200 py-3 text-zinc-300 transition-colors hover:border-blue-300 hover:text-blue-500"
                          >
                            +
                          </Link>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Danas radi */}
      <div className="border-t border-zinc-200 px-5 py-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          Danas radi —{" "}
          {DAY_NAMES[(new Date().getDay() + 6) % 7].toLowerCase()},{" "}
          {new Date().getDate()}. {MONTHS[new Date().getMonth()]}
        </h2>

        {/* Fiksne kolone po tipu smene — isti redosled kao u kalendaru */}
        <div
          className={`mt-3 grid gap-3 ${
            types.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"
          }`}
        >
          {types.map((type) => {
            const shift = todayShifts.find((s) => s.shift_type === type);

            if (!shift) {
              return (
                <div
                  key={type}
                  className="rounded-xl border border-dashed border-zinc-200 p-3 text-zinc-400"
                >
                  <p className="font-semibold">
                    {TYPE_LABELS[type].replace(" smena", "")}
                  </p>
                  <p className="mt-1.5 text-sm">Danas nema ove smene.</p>
                </div>
              );
            }

            const workers = (shift.shift_assignments ?? [])
              .filter((a: { status: string }) => a.status === "approved")
              .map(
                (a: { user: { full_name: string } | null }) =>
                  a.user?.full_name ?? "?"
              );

            return (
              <Link
                key={type}
                href={`/shifts/${shift.id}`}
                className={`rounded-xl border p-3 transition-opacity hover:opacity-80 ${TYPE_STYLES[type].pill}`}
              >
                <p className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {TYPE_LABELS[type].replace(" smena", "")}
                  </span>
                  <span className="whitespace-nowrap text-xs">
                    {formatTime(shift.start_time)}–{formatTime(shift.end_time)}
                  </span>
                </p>
                {workers.length > 0 ? (
                  <ul className="mt-1.5 text-sm">
                    {workers.map((name: string, i: number) => (
                      <li key={i}>{name}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm opacity-60">
                    još niko nije odobren ({shift.max_workers}{" "}
                    {shift.max_workers === 1 ? "mesto" : "mesta"})
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      <p className="px-5 py-3 text-xs text-zinc-400">
        Klik na termin otvara detalje sa prijavljenima • 🛟 odobreno/traženo •
        „čeka” = prijave za odobrenje • + dodaje smenu za taj termin
      </p>
    </div>
  );
}
