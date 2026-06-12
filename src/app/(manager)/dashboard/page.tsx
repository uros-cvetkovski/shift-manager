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
  SHORT_DAY_NAMES,
  addDays,
  formatShort,
  formatTime,
  startOfWeek,
  toISODate,
} from "@/lib/dates";

type ShiftRow = {
  id: string;
  shift_type: ShiftType;
  date: string;
  start_time: string;
  end_time: string;
  max_workers: number;
  status: "active" | "cancelled";
  shift_assignments: { status: string }[];
};

function formatDateSr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}.`;
}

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
  const weekStartStr = toISODate(weekStart);
  const weekEndStr = toISODate(addDays(weekStart, 6));
  const prevWeek = toISODate(addDays(weekStart, -7));
  const nextWeek = toISODate(addDays(weekStart, 7));
  const todayStr = toISODate(new Date());

  const supabase = await createClient();
  const { data } = await supabase
    .from("shifts")
    .select(
      "id, shift_type, date, start_time, end_time, max_workers, status, shift_assignments(status)"
    )
    .eq("pool", pool)
    .gte("date", weekStartStr)
    .lte("date", weekEndStr)
    .order("start_time");

  const shifts = (data ?? []) as ShiftRow[];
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
    "rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:bg-slate-800";

  return (
    <div>
      {/* Gornji red: naslov levo, kontrole desno */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">
            Nedeljni kalendar
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            {formatDateSr(weekStartStr)} — {formatDateSr(weekEndStr)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/dashboard?week=${prevWeek}&pool=${pool}`} className={navBtn}>
            ◀
          </Link>
          <Link href={`/dashboard?pool=${pool}`} className={navBtn}>
            Danas
          </Link>
          <Link href={`/dashboard?week=${nextWeek}&pool=${pool}`} className={navBtn}>
            ▶
          </Link>

          {/* Prekidač bazena */}
          <div className="flex overflow-hidden rounded-lg border border-slate-700">
            {(Object.keys(POOL_LABELS) as Pool[]).map((p) => (
              <Link
                key={p}
                href={`/dashboard?week=${weekStartStr}&pool=${p}`}
                className={`px-3 py-1.5 text-sm font-medium ${
                  p === pool
                    ? "bg-red-600 text-white"
                    : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {POOL_LABELS[p]}
              </Link>
            ))}
          </div>

          <Link
            href={`/shifts?new=1&pool=${pool}&week=${weekStartStr}`}
            className="rounded-lg bg-red-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-red-700"
          >
            ➕ Dodaj smenu
          </Link>
        </div>
      </div>

      {/* Kalendarska mreža */}
      <div className="mt-6 overflow-x-auto">
        <div
          className="grid min-w-[840px] gap-1.5"
          style={{ gridTemplateColumns: "110px repeat(7, 1fr)" }}
        >
          {/* Zaglavlje: ugao + dani */}
          <div />
          {days.map((day, i) => {
            const dayStr = toISODate(day);
            const isToday = dayStr === todayStr;
            return (
              <div
                key={dayStr}
                className={`rounded-lg px-2 py-2 text-center text-sm font-semibold ${
                  isToday ? "bg-red-600 text-white" : "bg-slate-800 text-slate-300"
                }`}
              >
                {SHORT_DAY_NAMES[i]}
                <span
                  className={`block text-xs font-normal ${
                    isToday ? "text-red-100" : "text-slate-400"
                  }`}
                >
                  {formatShort(day)}
                </span>
              </div>
            );
          })}

          {/* Redovi po tipu smene */}
          {types.map((type) => (
            <div key={type} className="contents">
              <div className="flex items-center rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-slate-300">
                {TYPE_LABELS[type]}
              </div>

              {days.map((day) => {
                const dayStr = toISODate(day);
                const cellShifts = byCell.get(`${dayStr}|${type}`) ?? [];
                const isToday = dayStr === todayStr;

                return (
                  <div
                    key={`${dayStr}-${type}`}
                    className={`flex min-h-[72px] flex-col gap-1.5 rounded-lg border p-1.5 ${
                      isToday
                        ? "border-cyan-500/30 bg-cyan-500/10"
                        : "border-slate-800 bg-slate-900"
                    }`}
                  >
                    {cellShifts.map((s) => {
                      const approved = s.shift_assignments.filter(
                        (a) => a.status === "approved"
                      ).length;
                      const pending = s.shift_assignments.filter(
                        (a) => a.status === "pending"
                      ).length;
                      const cancelled = s.status === "cancelled";
                      const full = approved >= s.max_workers;

                      return (
                        <Link
                          key={s.id}
                          href={`/shifts/${s.id}`}
                          className={`rounded-md border px-2 py-1.5 text-xs transition-colors ${
                            cancelled
                              ? "border-slate-800 bg-slate-950 text-slate-500 line-through"
                              : full
                                ? "border-green-500/30 bg-green-500/10 text-green-300 hover:bg-green-500/100/100/20"
                                : "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                          }`}
                        >
                          <span className="font-medium">
                            {formatTime(s.start_time)}–{formatTime(s.end_time)}
                          </span>
                          <span className="mt-0.5 block">
                            🛟 {approved}/{s.max_workers}
                            {pending > 0 && (
                              <span className="ml-1 font-medium text-amber-400">
                                • {pending} čeka
                              </span>
                            )}
                          </span>
                        </Link>
                      );
                    })}

                    <Link
                      href={`/shifts?new=1&pool=${pool}&type=${type}&date=${dayStr}`}
                      className={`flex flex-1 items-center justify-center rounded-md border border-dashed border-slate-800 text-slate-600 transition-colors hover:border-cyan-500/40 hover:text-cyan-300 ${
                        cellShifts.length > 0 ? "min-h-[24px]" : ""
                      }`}
                      title="Dodaj smenu za ovaj termin"
                    >
                      +
                    </Link>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-500">
        Klik na termin otvara detalje sa prijavljenima • zeleno = popunjeno •
        žuto = prijave čekaju odobrenje • + dodaje smenu za taj termin
      </p>
    </div>
  );
}
