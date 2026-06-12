import { createClient } from "@/lib/supabase/server";
import { applyForShift } from "@/lib/worker/actions";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { DAY_NAMES, addDays, formatShort, formatTime, toISODate } from "@/lib/dates";

const ERRORS: Record<string, string> = {
  invalid: "Zahtev nije ispravan.",
  unavailable: "Smena više nije dostupna.",
  full: "Smena je u međuvremenu popunjena.",
  already: "Već ste prijavljeni na ovu smenu.",
  save: "Prijava nije uspela. Pokušajte ponovo.",
};

type ShiftRow = {
  id: string;
  pool: Pool;
  shift_type: ShiftType;
  date: string;
  start_time: string;
  end_time: string;
  max_workers: number;
  notes: string | null;
  shift_assignments: { status: string; user_id: string }[];
};

function dayLabel(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${DAY_NAMES[(d.getDay() + 6) % 7]} ${formatShort(d)}`;
}

export default async function AvailableShiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ applied?: string; error?: string }>;
}) {
  const { applied, error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const today = toISODate(new Date());
  const horizon = toISODate(addDays(new Date(), 27));

  const { data } = await supabase
    .from("shifts")
    .select(
      "id, pool, shift_type, date, start_time, end_time, max_workers, notes, shift_assignments(status, user_id)"
    )
    .eq("status", "active")
    .gte("date", today)
    .lte("date", horizon)
    .order("date")
    .order("start_time");

  const shifts = ((data ?? []) as ShiftRow[]).filter((s) => {
    const approved = s.shift_assignments.filter(
      (a) => a.status === "approved"
    ).length;
    const mine = s.shift_assignments.some(
      (a) => a.user_id === user?.id && a.status !== "rejected"
    );
    return approved < s.max_workers && !mine;
  });

  const byDate = new Map<string, ShiftRow[]>();
  for (const s of shifts) {
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-slate-100">Slobodne smene</h1>
      <p className="mt-1 text-sm text-slate-400">
        Naredne 4 sedmice. Prijava čeka odobrenje menadžera.
      </p>

      {applied && (
        <p className="mt-4 rounded-lg bg-green-500/10 px-3 py-2 text-sm text-green-300">
          Prijava je poslata — čeka odobrenje menadžera. ✅
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {ERRORS[error] ?? ERRORS.save}
        </p>
      )}

      {shifts.length === 0 ? (
        <p className="mt-6 text-slate-400">
          Trenutno nema slobodnih smena. Proverite kasnije. 🌊
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {Array.from(byDate.entries()).map(([date, dayShifts]) => (
            <section key={date}>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                {dayLabel(date)}
              </h2>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {dayShifts.map((s) => {
                  const approved = s.shift_assignments.filter(
                    (a) => a.status === "approved"
                  ).length;
                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl border border-slate-800 bg-slate-900 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                              s.pool === "zatvoreni"
                                ? "bg-indigo-500/15 text-indigo-300"
                                : "bg-cyan-500/15 text-cyan-300"
                            }`}
                          >
                            {POOL_LABELS[s.pool]}
                          </span>
                          <h3 className="mt-2 font-semibold text-slate-100">
                            {TYPE_LABELS[s.shift_type]}
                          </h3>
                          <p className="text-sm text-slate-300">
                            {formatTime(s.start_time)}–{formatTime(s.end_time)}
                          </p>
                        </div>
                        <form action={applyForShift}>
                          <input type="hidden" name="shift_id" value={s.id} />
                          <button
                            type="submit"
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
                          >
                            Prijavi se
                          </button>
                        </form>
                      </div>
                      <p className="mt-2 text-sm text-slate-400">
                        🛟 {approved}/{s.max_workers} popunjeno
                      </p>
                      {s.notes && (
                        <p className="mt-1 text-sm italic text-slate-500">
                          {s.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
