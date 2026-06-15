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
  timeoff: "Imate odobren slobodan dan u tom periodu — prijava nije moguća.",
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

  const [shiftsRes, timeOffRes] = await Promise.all([
    supabase
      .from("shifts")
      .select(
        "id, pool, shift_type, date, start_time, end_time, max_workers, notes, shift_assignments(status, user_id)"
      )
      .eq("status", "active")
      .gte("date", today)
      .lte("date", horizon)
      .order("date")
      .order("start_time"),
    supabase
      .from("time_off_requests")
      .select("date_from, date_to")
      .eq("user_id", user!.id)
      .eq("status", "approved")
      .gte("date_to", today),
  ]);

  const timeOff = (timeOffRes.data ?? []) as {
    date_from: string;
    date_to: string;
  }[];
  const isOffDay = (dateStr: string) =>
    timeOff.some((t) => t.date_from <= dateStr && dateStr <= t.date_to);

  const shifts = ((shiftsRes.data ?? []) as ShiftRow[]).filter((s) => {
    const approved = s.shift_assignments.filter(
      (a) => a.status === "approved"
    ).length;
    const mine = s.shift_assignments.some(
      (a) => a.user_id === user?.id && a.status !== "rejected"
    );
    // Sakrij smene na danima kada radnik ima odobren slobodan dan.
    return approved < s.max_workers && !mine && !isOffDay(s.date);
  });

  const byDate = new Map<string, ShiftRow[]>();
  for (const s of shifts) {
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900">Slobodne smene</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Naredne 4 sedmice. Prijava čeka odobrenje menadžera.
      </p>

      {applied && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Prijava je poslata — čeka odobrenje menadžera. ✅
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {ERRORS[error] ?? ERRORS.save}
        </p>
      )}

      {shifts.length === 0 ? (
        <p className="mt-6 text-zinc-500">
          Trenutno nema slobodnih smena. Proverite kasnije. 🌊
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {Array.from(byDate.entries()).map(([date, dayShifts]) => (
            <section key={date}>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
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
                      className="rounded-2xl border border-zinc-200 bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                              s.pool === "zatvoreni"
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-cyan-100 text-cyan-700"
                            }`}
                          >
                            {POOL_LABELS[s.pool]}
                          </span>
                          <h3 className="mt-2 font-semibold text-zinc-900">
                            {TYPE_LABELS[s.shift_type]}
                          </h3>
                          <p className="text-sm text-zinc-600">
                            {formatTime(s.start_time)}–{formatTime(s.end_time)}
                          </p>
                        </div>
                        <form action={applyForShift}>
                          <input type="hidden" name="shift_id" value={s.id} />
                          <button
                            type="submit"
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                          >
                            Prijavi se
                          </button>
                        </form>
                      </div>
                      <p className="mt-2 text-sm text-zinc-500">
                        🛟 {approved}/{s.max_workers} popunjeno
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
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
