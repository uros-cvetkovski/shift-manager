import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { withdrawApplication, requestSwap } from "@/lib/worker/actions";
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

const ERRORS: Record<string, string> = {
  invalid: "Zahtev nije ispravan.",
  save: "Čuvanje nije uspelo. Pokušajte ponovo.",
};

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

type AssignmentRow = {
  id: string;
  status: "pending" | "approved";
  shift: {
    id: string;
    pool: Pool;
    shift_type: ShiftType;
    date: string;
    start_time: string;
    end_time: string;
    status: string;
  };
};

export default async function MySchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    week?: string;
    withdrawn?: string;
    swap?: string;
    error?: string;
  }>;
}) {
  const { week, withdrawn, swap, error } = await searchParams;

  const weekStart = startOfWeek(
    week && /^\d{4}-\d{2}-\d{2}$/.test(week)
      ? new Date(`${week}T00:00:00`)
      : new Date()
  );
  const weekStartStr = toISODate(weekStart);
  const weekEndStr = toISODate(addDays(weekStart, 6));
  const prevWeek = toISODate(addDays(weekStart, -7));
  const nextWeek = toISODate(addDays(weekStart, 7));
  const todayStr = toISODate(new Date());

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [assignmentsRes, colleaguesRes] = await Promise.all([
    supabase
      .from("shift_assignments")
      .select(
        "id, status, shift:shifts!inner(id, pool, shift_type, date, start_time, end_time, status)"
      )
      .eq("user_id", user!.id)
      .in("status", ["pending", "approved"])
      .gte("shifts.date", weekStartStr)
      .lte("shifts.date", weekEndStr),
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "worker")
      .eq("is_active", true)
      .neq("id", user!.id)
      .order("full_name"),
  ]);

  const assignments = (assignmentsRes.data ?? []) as unknown as AssignmentRow[];
  const colleagues = colleaguesRes.data ?? [];

  const byDate = new Map<string, AssignmentRow[]>();
  for (const a of assignments) {
    const list = byDate.get(a.shift.date) ?? [];
    list.push(a);
    byDate.set(a.shift.date, list);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-zinc-900">Moj raspored</h1>
        <div className="flex items-center gap-2 text-sm">
          <Link
            href={`/my-schedule?week=${prevWeek}`}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100"
          >
            ◀ Prethodna
          </Link>
          <Link
            href="/my-schedule"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100"
          >
            Danas
          </Link>
          <Link
            href={`/my-schedule?week=${nextWeek}`}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100"
          >
            Sledeća ▶
          </Link>
        </div>
      </div>

      {withdrawn && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Prijava je povučena. ✅
        </p>
      )}
      {swap && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Zahtev za zamenu je poslat menadžeru. ✅
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {ERRORS[error] ?? ERRORS.save}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-6">
        {Array.from({ length: 7 }, (_, i) => {
          const day = addDays(weekStart, i);
          const dayStr = toISODate(day);
          const dayItems = byDate.get(dayStr) ?? [];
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

              {dayItems.length === 0 ? (
                <p className="mt-2 text-sm text-zinc-400">Nemate smenu.</p>
              ) : (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {dayItems.map((a) => {
                    const cancelled = a.shift.status === "cancelled";
                    const future = a.shift.date >= todayStr;

                    return (
                      <div
                        key={a.id}
                        className={`rounded-2xl border border-zinc-200 bg-white p-4 ${
                          cancelled ? "opacity-50" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                                a.shift.pool === "zatvoreni"
                                  ? "bg-indigo-100 text-indigo-700"
                                  : "bg-cyan-100 text-cyan-700"
                              }`}
                            >
                              {POOL_LABELS[a.shift.pool]}
                            </span>
                            <h3 className="mt-2 font-semibold text-zinc-900">
                              {TYPE_LABELS[a.shift.shift_type]}{" "}
                              {cancelled && (
                                <span className="text-sm font-normal text-red-500">
                                  (otkazana)
                                </span>
                              )}
                            </h3>
                            <p className="text-sm text-zinc-600">
                              {formatTime(a.shift.start_time)}–
                              {formatTime(a.shift.end_time)}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              a.status === "approved"
                                ? "bg-green-100 text-green-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {a.status === "approved"
                              ? "Odobreno"
                              : "Na čekanju"}
                          </span>
                        </div>

                        {a.status === "pending" && !cancelled && (
                          <form action={withdrawApplication} className="mt-3">
                            <input type="hidden" name="id" value={a.id} />
                            <button
                              type="submit"
                              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100"
                            >
                              Povuci prijavu
                            </button>
                          </form>
                        )}

                        {a.status === "approved" &&
                          !cancelled &&
                          future &&
                          colleagues.length > 0 && (
                            <details className="mt-3">
                              <summary className="cursor-pointer text-sm text-blue-700">
                                Zatraži zamenu
                              </summary>
                              <form
                                action={requestSwap}
                                className="mt-3 flex flex-col gap-2"
                              >
                                <input
                                  type="hidden"
                                  name="assignment_id"
                                  value={a.id}
                                />
                                <select
                                  name="target_user_id"
                                  required
                                  className={inputCls}
                                >
                                  <option value="">— izaberi kolegu —</option>
                                  {colleagues.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.full_name}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  name="message"
                                  maxLength={300}
                                  placeholder="Poruka (opciono)"
                                  className={inputCls}
                                />
                                <button
                                  type="submit"
                                  className="self-start rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                                >
                                  Pošalji zahtev
                                </button>
                              </form>
                            </details>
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
