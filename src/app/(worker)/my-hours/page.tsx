import { createClient } from "@/lib/supabase/server";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { formatTime, nowTimeStr, startOfWeek, toISODate } from "@/lib/dates";
import { formatHours, shiftDuration } from "@/lib/hours";
import { assignmentCountsHours, shiftEnded } from "@/lib/shift-status";

type WorkedShift = {
  date: string;
  pool: Pool;
  shift_type: ShiftType;
  start_time: string;
  end_time: string;
};

function duration(s: WorkedShift): number {
  return shiftDuration(s.start_time, s.end_time);
}

function formatDateSr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}.`;
}

export default async function MyHoursPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const today = toISODate(new Date());
  const nowTime = nowTimeStr();

  const { data } = await supabase
    .from("shift_assignments")
    .select(
      "worked, shift:shifts!inner(date, pool, shift_type, start_time, end_time)"
    )
    .eq("user_id", user!.id)
    .eq("status", "approved")
    .eq("shift.status", "active")
    .lte("shift.date", today)
    .order("shift(date)", { ascending: false });

  // U sate ulazi: worked=true (uvek) ili worked=null kad je smeni
  // istekla satnica. worked=false (nije došao) se ne računa.
  const rows = (data ?? []) as unknown as {
    worked: boolean | null;
    shift: WorkedShift;
  }[];
  const worked = rows
    .filter((r) =>
      assignmentCountsHours(
        r.worked,
        shiftEnded(r.shift.date, r.shift.end_time, today, nowTime)
      )
    )
    .map((r) => r.shift);

  const weekStartStr = toISODate(startOfWeek(new Date()));
  const monthStartStr = today.slice(0, 8) + "01";

  const sum = (items: WorkedShift[]) =>
    items.reduce((acc, s) => acc + duration(s), 0);

  const thisWeek = sum(worked.filter((s) => s.date >= weekStartStr));
  const thisMonth = sum(worked.filter((s) => s.date >= monthStartStr));
  const total = sum(worked);

  const stats = [
    { label: "Ova sedmica", value: thisWeek },
    { label: "Ovaj mesec", value: thisMonth },
    { label: "Ukupno", value: total },
  ];

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900">Moji sati</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Računaju se odobrene smene kojima je istekla satnica ili su ručno
        overene kao odrađene.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-2xl border border-zinc-200 bg-white p-5"
          >
            <p className="text-sm text-zinc-500">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold text-zinc-900">
              {formatHours(s.value)}
            </p>
          </div>
        ))}
      </div>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Odrađene smene
        </h2>
        {worked.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">
            Još nema odrađenih smena.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {worked.slice(0, 30).map((s, i) => (
              <div
                key={`${s.date}-${i}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3"
              >
                <div>
                  <p className="font-medium text-zinc-900">
                    {formatDateSr(s.date)}
                  </p>
                  <p className="text-sm text-zinc-600">
                    {POOL_LABELS[s.pool]} • {TYPE_LABELS[s.shift_type]} (
                    {formatTime(s.start_time)}–{formatTime(s.end_time)})
                  </p>
                </div>
                <span className="font-medium text-zinc-900">
                  {formatHours(duration(s))}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
