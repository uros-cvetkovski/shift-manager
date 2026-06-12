import { createClient } from "@/lib/supabase/server";
import { requestTimeOff } from "@/lib/worker/actions";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { formatTime, toISODate } from "@/lib/dates";

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  pending: { label: "Na čekanju", cls: "bg-amber-100 text-amber-700" },
  approved: { label: "Odobreno", cls: "bg-green-100 text-green-700" },
  rejected: { label: "Odbijeno", cls: "bg-red-100 text-red-700" },
};

function formatDateSr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}.`;
}

function StatusBadge({ status }: { status: string }) {
  const badge = STATUS_BADGES[status] ?? STATUS_BADGES.pending;
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}
    >
      {badge.label}
    </span>
  );
}

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { sent, error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [timeOffRes, swapsRes] = await Promise.all([
    supabase
      .from("time_off_requests")
      .select("id, date_from, date_to, reason, status, created_at")
      .eq("user_id", user!.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("swap_requests")
      .select(
        "id, message, status, created_at, target:profiles!target_user_id(full_name), assignment:shift_assignments(shift:shifts(date, pool, shift_type, start_time, end_time))"
      )
      .eq("requester_id", user!.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const timeOffs = timeOffRes.data ?? [];
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const swaps = (swapsRes.data ?? []) as any[];

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900">Zahtevi</h1>

      {sent && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Zahtev je poslat menadžeru. ✅
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error === "invalid"
            ? "Podaci nisu ispravni — datumi ne smeju biti u prošlosti."
            : "Slanje nije uspelo. Pokušajte ponovo."}
        </p>
      )}

      <details className="mt-4 rounded-2xl border border-zinc-200 bg-white p-5">
        <summary className="cursor-pointer font-medium text-blue-700">
          🏖️ Zahtev za slobodne dane
        </summary>
        <form
          action={requestTimeOff}
          className="mt-4 grid gap-4 sm:grid-cols-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">Od</span>
            <input
              type="date"
              name="date_from"
              required
              min={toISODate(new Date())}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">Do</span>
            <input
              type="date"
              name="date_to"
              required
              min={toISODate(new Date())}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700">
              Razlog (opciono)
            </span>
            <input
              type="text"
              name="reason"
              maxLength={300}
              className={inputCls}
            />
          </label>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
            >
              Pošalji zahtev
            </button>
          </div>
        </form>
      </details>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Slobodni dani
        </h2>
        {timeOffs.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">Nema zahteva.</p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {timeOffs.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3"
              >
                <div>
                  <p className="font-medium text-zinc-900">
                    {formatDateSr(t.date_from)}
                    {t.date_from !== t.date_to &&
                      ` — ${formatDateSr(t.date_to)}`}
                  </p>
                  {t.reason && (
                    <p className="text-sm italic text-zinc-400">„{t.reason}”</p>
                  )}
                </div>
                <StatusBadge status={t.status} />
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Zamene smena
        </h2>
        {swaps.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">
            Nema zahteva. Zamenu tražite sa stranice „Raspored”.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {swaps.map((s) => {
              const shift = s.assignment?.shift as
                | {
                    date: string;
                    pool: Pool;
                    shift_type: ShiftType;
                    start_time: string;
                    end_time: string;
                  }
                | undefined;
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3"
                >
                  <div>
                    <p className="font-medium text-zinc-900">
                      → {s.target?.full_name ?? "?"}
                    </p>
                    {shift && (
                      <p className="text-sm text-zinc-600">
                        {formatDateSr(shift.date)} • {POOL_LABELS[shift.pool]} •{" "}
                        {TYPE_LABELS[shift.shift_type]} (
                        {formatTime(shift.start_time)}–
                        {formatTime(shift.end_time)})
                      </p>
                    )}
                    {s.message && (
                      <p className="text-sm italic text-zinc-400">
                        „{s.message}”
                      </p>
                    )}
                  </div>
                  <StatusBadge status={s.status} />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
