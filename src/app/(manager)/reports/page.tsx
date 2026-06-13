import { createClient } from "@/lib/supabase/server";
import PrintButton from "@/components/PrintButton";
import { DownloadIcon } from "@/components/icons";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { formatTime, nowTimeStr, toISODate } from "@/lib/dates";
import { formatHours, shiftDuration } from "@/lib/hours";
import { assignmentCountsHours, shiftEnded } from "@/lib/shift-status";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

type Row = {
  user_id: string;
  worked: boolean | null;
  user: { full_name: string; email: string } | null;
  shift: {
    date: string;
    pool: Pool;
    shift_type: ShiftType;
    start_time: string;
    end_time: string;
  } | null;
};

function formatDateSr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}.`;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; worker?: string }>;
}) {
  const sp = await searchParams;

  const today = new Date();
  const defaultFrom = toISODate(new Date(today.getFullYear(), today.getMonth(), 1));
  const defaultTo = toISODate(today);

  const from = sp.from && DATE_RE.test(sp.from) ? sp.from : defaultFrom;
  const to = sp.to && DATE_RE.test(sp.to) ? sp.to : defaultTo;
  const worker = sp.worker && UUID_RE.test(sp.worker) ? sp.worker : "";

  const todayStr = toISODate(today);
  const nowTime = nowTimeStr();

  const supabase = await createClient();

  let query = supabase
    .from("shift_assignments")
    .select(
      "user_id, worked, user:profiles!user_id(full_name, email), shift:shifts!inner(date, pool, shift_type, start_time, end_time)"
    )
    .eq("status", "approved")
    .eq("shift.status", "active")
    .gte("shift.date", from)
    .lte("shift.date", to)
    .order("shift(date)");

  if (worker) query = query.eq("user_id", worker);

  const [rowsRes, workersRes] = await Promise.all([
    query,
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "worker")
      .order("full_name"),
  ]);

  // Samo odrađene smene: worked=true uvek, worked=null kad je satnica
  // istekla; worked=false (nije došao) se ne računa.
  const rows = ((rowsRes.data ?? []) as unknown as Row[]).filter(
    (r) =>
      r.user &&
      r.shift &&
      assignmentCountsHours(
        r.worked,
        shiftEnded(r.shift.date, r.shift.end_time, todayStr, nowTime)
      )
  );
  const workers = workersRes.data ?? [];

  // Zbir po radniku.
  const byWorker = new Map<
    string,
    { name: string; email: string; shifts: number; hours: number }
  >();
  for (const r of rows) {
    const entry = byWorker.get(r.user_id) ?? {
      name: r.user!.full_name,
      email: r.user!.email,
      shifts: 0,
      hours: 0,
    };
    entry.shifts += 1;
    entry.hours += shiftDuration(r.shift!.start_time, r.shift!.end_time);
    byWorker.set(r.user_id, entry);
  }
  const summary = Array.from(byWorker.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "sr")
  );
  const totalHours = summary.reduce((acc, s) => acc + s.hours, 0);
  const totalShifts = summary.reduce((acc, s) => acc + s.shifts, 0);

  const csvUrl = `/api/reports/csv?from=${from}&to=${to}${
    worker ? `&worker=${worker}` : ""
  }`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-xl font-semibold text-zinc-900">Izveštaji</h1>
        <div className="flex gap-2">
          <a
            href={csvUrl}
            className="flex items-center gap-2 rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
          >
            <DownloadIcon className="h-4 w-4" />
            Preuzmi CSV
          </a>
          <PrintButton />
        </div>
      </div>

      {/* Naslov vidljiv samo pri štampi */}
      <div className="hidden print:block">
        <h1 className="text-xl font-semibold text-zinc-900">
          Izveštaj o radnim satima
        </h1>
        <p className="text-sm text-zinc-600">
          Period: {formatDateSr(from)} — {formatDateSr(to)}
        </p>
      </div>

      <form
        method="get"
        className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-200 bg-white p-4 print:hidden"
      >
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Od</span>
          <input type="date" name="from" defaultValue={from} className={inputCls} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Do</span>
          <input type="date" name="to" defaultValue={to} className={inputCls} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Radnik</span>
          <select name="worker" defaultValue={worker} className={inputCls}>
            <option value="">Svi radnici</option>
            {workers.map((w) => (
              <option key={w.id} value={w.id}>
                {w.full_name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Prikaži
        </button>
      </form>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Zbir po radniku ({formatDateSr(from)} — {formatDateSr(to)})
        </h2>
        {summary.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-400">
            Nema odrađenih smena u izabranom periodu.
          </p>
        ) : (
          <div className="mt-2 overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-zinc-500">
                  <th className="px-4 py-3 font-medium">Radnik</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 text-right font-medium">Smene</th>
                  <th className="px-4 py-3 text-right font-medium">Sati</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={s.email} className="border-b border-zinc-100">
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {s.name}
                    </td>
                    <td className="px-4 py-3 text-zinc-500">{s.email}</td>
                    <td className="px-4 py-3 text-right text-zinc-900">
                      {s.shifts}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-zinc-900">
                      {formatHours(s.hours)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-zinc-50 font-semibold text-zinc-900">
                  <td className="px-4 py-3">Ukupno</td>
                  <td className="px-4 py-3"></td>
                  <td className="px-4 py-3 text-right">{totalShifts}</td>
                  <td className="px-4 py-3 text-right">
                    {formatHours(totalHours)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {rows.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Pojedinačne smene ({rows.length})
          </h2>
          <div className="mt-2 overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-zinc-500">
                  <th className="px-4 py-3 font-medium">Datum</th>
                  <th className="px-4 py-3 font-medium">Radnik</th>
                  <th className="px-4 py-3 font-medium">Bazen</th>
                  <th className="px-4 py-3 font-medium">Smena</th>
                  <th className="px-4 py-3 font-medium">Vreme</th>
                  <th className="px-4 py-3 text-right font-medium">Sati</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-zinc-100">
                    <td className="px-4 py-3 text-zinc-900">
                      {formatDateSr(r.shift!.date)}
                    </td>
                    <td className="px-4 py-3 text-zinc-900">
                      {r.user!.full_name}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">
                      {POOL_LABELS[r.shift!.pool]}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">
                      {TYPE_LABELS[r.shift!.shift_type]}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">
                      {formatTime(r.shift!.start_time)}–
                      {formatTime(r.shift!.end_time)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-zinc-900">
                      {formatHours(
                        shiftDuration(r.shift!.start_time, r.shift!.end_time)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
