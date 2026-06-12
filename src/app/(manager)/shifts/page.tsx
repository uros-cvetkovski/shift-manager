import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { cancelShift } from "@/lib/shifts/actions";
import NewShiftForm from "@/components/shifts/NewShiftForm";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import {
  DAY_NAMES,
  addDays,
  formatShort,
  formatTime,
  startOfWeek,
  toISODate,
} from "@/lib/dates";

type ShiftRow = {
  id: string;
  pool: Pool;
  shift_type: ShiftType;
  date: string;
  start_time: string;
  end_time: string;
  max_workers: number;
  notes: string | null;
  status: "active" | "cancelled";
  shift_assignments: { status: string }[];
};

export default async function ShiftsPage({
  searchParams,
}: {
  searchParams: Promise<{
    week?: string;
    created?: string;
    error?: string;
    new?: string;
    pool?: string;
    type?: string;
    date?: string;
  }>;
}) {
  const { week, created, error, ...sp } = await searchParams;

  // Prefill iz kalendara na početnoj (dugme + na terminu).
  const initialPool: Pool | undefined =
    sp.pool === "zatvoreni" || sp.pool === "otvoreni"
      ? (sp.pool as Pool)
      : undefined;
  const initialType: ShiftType | undefined =
    sp.type && Object.keys(TYPE_LABELS).includes(sp.type)
      ? (sp.type as ShiftType)
      : undefined;
  const initialDate =
    sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const openForm = sp.new === "1";

  const weekStart = startOfWeek(
    initialDate
      ? new Date(`${initialDate}T00:00:00`)
      : week && /^\d{4}-\d{2}-\d{2}$/.test(week)
        ? new Date(`${week}T00:00:00`)
        : new Date()
  );
  const weekStartStr = toISODate(weekStart);
  const weekEndStr = toISODate(addDays(weekStart, 6));
  const prevWeek = toISODate(addDays(weekStart, -7));
  const nextWeek = toISODate(addDays(weekStart, 7));

  const supabase = await createClient();
  const { data } = await supabase
    .from("shifts")
    .select(
      "id, pool, shift_type, date, start_time, end_time, max_workers, notes, status, shift_assignments(status)"
    )
    .gte("date", weekStartStr)
    .lte("date", weekEndStr)
    .order("date")
    .order("start_time");

  const shifts = (data ?? []) as ShiftRow[];
  const byDate = new Map<string, ShiftRow[]>();
  for (const s of shifts) {
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }

  const todayStr = toISODate(new Date());

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-zinc-900">Smene</h1>
        <div className="flex items-center gap-2 text-sm">
          <Link
            href={`/shifts?week=${prevWeek}`}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100"
          >
            ◀ Prethodna
          </Link>
          <Link
            href="/shifts"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100"
          >
            Danas
          </Link>
          <Link
            href={`/shifts?week=${nextWeek}`}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100"
          >
            Sledeća ▶
          </Link>
        </div>
      </div>

      {created && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Smena je sačuvana. ✅
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error === "invalid"
            ? "Podaci nisu ispravni — proverite unos."
            : error === "exists"
              ? "Smena tog tipa već postoji za izabrani dan — može postojati samo jedna."
              : "Čuvanje nije uspelo. Pokušajte ponovo."}
        </p>
      )}

      <details
        open={openForm}
        className="mt-4 rounded-2xl border border-zinc-200 bg-white p-5"
      >
        <summary className="cursor-pointer font-medium text-blue-700">
          ➕ Nova smena
        </summary>
        <div className="mt-4">
          <NewShiftForm
            initialPool={initialPool}
            initialType={initialType}
            initialDate={initialDate}
          />
        </div>
      </details>

      <div className="mt-6 flex flex-col gap-6">
        {Array.from({ length: 7 }, (_, i) => {
          const day = addDays(weekStart, i);
          const dayStr = toISODate(day);
          const dayShifts = byDate.get(dayStr) ?? [];
          const isToday = dayStr === todayStr;

          return (
            <section key={dayStr}>
              <h2
                className={`text-sm font-semibold uppercase tracking-wide ${
                  isToday ? "text-blue-700" : "text-zinc-500"
                }`}
              >
                {DAY_NAMES[i]} {formatShort(day)}
                {isToday && " — danas"}
              </h2>

              {dayShifts.length === 0 ? (
                <p className="mt-2 text-sm text-zinc-400">Nema smena.</p>
              ) : (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {dayShifts.map((s) => {
                    const approved = s.shift_assignments.filter(
                      (a) => a.status === "approved"
                    ).length;
                    const pending = s.shift_assignments.filter(
                      (a) => a.status === "pending"
                    ).length;
                    const cancelled = s.status === "cancelled";

                    return (
                      <div
                        key={s.id}
                        className={`rounded-2xl border bg-white p-4 ${
                          cancelled
                            ? "border-zinc-200 opacity-50"
                            : "border-zinc-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link href={`/shifts/${s.id}`} className="group">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                                s.pool === "zatvoreni"
                                  ? "bg-indigo-100 text-indigo-700"
                                  : "bg-cyan-100 text-cyan-700"
                              }`}
                            >
                              {POOL_LABELS[s.pool]}
                            </span>
                            <h3 className="mt-2 font-semibold text-zinc-900 group-hover:text-blue-700 group-hover:underline">
                              {TYPE_LABELS[s.shift_type]}{" "}
                              {cancelled && (
                                <span className="text-sm font-normal text-red-500">
                                  (otkazana)
                                </span>
                              )}
                            </h3>
                            <p className="text-sm text-zinc-600">
                              {formatTime(s.start_time)}–{formatTime(s.end_time)}
                            </p>
                          </Link>
                          {!cancelled && (
                            <form action={cancelShift}>
                              <input type="hidden" name="id" value={s.id} />
                              <input
                                type="hidden"
                                name="week"
                                value={weekStartStr}
                              />
                              <button
                                type="submit"
                                className="rounded-lg border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                              >
                                Otkaži
                              </button>
                            </form>
                          )}
                        </div>
                        <p className="mt-2 text-sm text-zinc-500">
                          🛟 {approved}/{s.max_workers} odobreno
                          {pending > 0 && ` • ${pending} na čekanju`}
                        </p>
                        {s.notes && (
                          <p className="mt-1 text-sm italic text-zinc-400">
                            {s.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
