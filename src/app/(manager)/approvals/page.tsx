import { createClient } from "@/lib/supabase/server";
import {
  decideAssignment,
  decideSwap,
  decideTimeOff,
} from "@/lib/approvals/actions";
import { POOL_LABELS, TYPE_LABELS, type Pool, type ShiftType } from "@/lib/shift-templates";
import { formatTime } from "@/lib/dates";

const ERRORS: Record<string, string> = {
  invalid: "Zahtev nije ispravan ili više ne postoji.",
  cancelled: "Smena je u međuvremenu otkazana.",
  full: "Smena je već popunjena — odbijte prijavu ili povećajte broj spasilaca.",
  conflict: "Kolega već ima prijavu na toj smeni — zamena nije moguća.",
  save: "Čuvanje nije uspelo. Pokušajte ponovo.",
};

type ShiftInfo = {
  date: string;
  pool: Pool;
  shift_type: ShiftType;
  start_time: string;
  end_time: string;
};

function formatDateSr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}.`;
}

function ShiftLine({ shift }: { shift: ShiftInfo }) {
  return (
    <p className="text-sm text-slate-300">
      {formatDateSr(shift.date)} • {POOL_LABELS[shift.pool]} •{" "}
      {TYPE_LABELS[shift.shift_type]} ({formatTime(shift.start_time)}–
      {formatTime(shift.end_time)})
    </p>
  );
}

function DecisionButtons({
  action,
  id,
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
}) {
  return (
    <div className="flex gap-2">
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="decision" value="approved" />
        <button
          type="submit"
          className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700"
        >
          Odobri
        </button>
      </form>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="decision" value="rejected" />
        <button
          type="submit"
          className="rounded-lg border border-red-500/30 px-3 py-1.5 text-sm text-red-400 hover:bg-red-500/100/10"
        >
          Odbij
        </button>
      </form>
    </div>
  );
}

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { done, error } = await searchParams;
  const supabase = await createClient();

  const [assignmentsRes, swapsRes, timeOffRes] = await Promise.all([
    supabase
      .from("shift_assignments")
      .select(
        "id, created_at, user:profiles!user_id(full_name), shift:shifts(date, pool, shift_type, start_time, end_time)"
      )
      .eq("status", "pending")
      .order("created_at"),
    supabase
      .from("swap_requests")
      .select(
        "id, message, created_at, requester:profiles!requester_id(full_name), target:profiles!target_user_id(full_name), assignment:shift_assignments(shift:shifts(date, pool, shift_type, start_time, end_time))"
      )
      .eq("status", "pending")
      .order("created_at"),
    supabase
      .from("time_off_requests")
      .select(
        "id, date_from, date_to, reason, created_at, user:profiles!user_id(full_name)"
      )
      .eq("status", "pending")
      .order("created_at"),
  ]);

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const assignments = (assignmentsRes.data ?? []) as any[];
  const swaps = (swapsRes.data ?? []) as any[];
  const timeOffs = (timeOffRes.data ?? []) as any[];
  /* eslint-enable @typescript-eslint/no-explicit-any */

  const total = assignments.length + swaps.length + timeOffs.length;

  return (
    <div>
      <h1 className="text-xl font-semibold text-slate-100">
        Odobrenja {total > 0 && `(${total})`}
      </h1>

      {done && (
        <p className="mt-4 rounded-lg bg-green-500/10 px-3 py-2 text-sm text-green-300">
          Odluka je sačuvana. ✅
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {ERRORS[error] ?? ERRORS.save}
        </p>
      )}

      {total === 0 && (
        <p className="mt-6 text-slate-400">Nema zahteva na čekanju. 🎉</p>
      )}

      {assignments.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
            Prijave na smene ({assignments.length})
          </h2>
          <div className="mt-2 flex flex-col gap-3">
            {assignments.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4"
              >
                <div>
                  <p className="font-medium text-slate-100">
                    {a.user?.full_name}
                  </p>
                  {a.shift && <ShiftLine shift={a.shift} />}
                </div>
                <DecisionButtons action={decideAssignment} id={a.id} />
              </div>
            ))}
          </div>
        </section>
      )}

      {swaps.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
            Zamene smena ({swaps.length})
          </h2>
          <div className="mt-2 flex flex-col gap-3">
            {swaps.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4"
              >
                <div>
                  <p className="font-medium text-slate-100">
                    {s.requester?.full_name} → {s.target?.full_name ?? "?"}
                  </p>
                  {s.assignment?.shift && (
                    <ShiftLine shift={s.assignment.shift} />
                  )}
                  {s.message && (
                    <p className="mt-1 text-sm italic text-slate-500">
                      „{s.message}”
                    </p>
                  )}
                </div>
                <DecisionButtons action={decideSwap} id={s.id} />
              </div>
            ))}
          </div>
        </section>
      )}

      {timeOffs.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
            Slobodni dani ({timeOffs.length})
          </h2>
          <div className="mt-2 flex flex-col gap-3">
            {timeOffs.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4"
              >
                <div>
                  <p className="font-medium text-slate-100">
                    {t.user?.full_name}
                  </p>
                  <p className="text-sm text-slate-300">
                    {formatDateSr(t.date_from)}
                    {t.date_from !== t.date_to &&
                      ` — ${formatDateSr(t.date_to)}`}
                  </p>
                  {t.reason && (
                    <p className="mt-1 text-sm italic text-slate-500">
                      „{t.reason}”
                    </p>
                  )}
                </div>
                <DecisionButtons action={decideTimeOff} id={t.id} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
