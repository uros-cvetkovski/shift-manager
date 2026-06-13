import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { cancelShift } from "@/lib/shifts/actions";
import DeleteShiftButton from "@/components/shifts/DeleteShiftButton";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { DAY_NAMES, formatTime, nowTimeStr, toISODate } from "@/lib/dates";
import { allApprovedWorked, shiftEnded } from "@/lib/shift-status";

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

type HistoryStatus = "otkazana" | "odradjena" | "utoku" | "predstojeca";

const STATUS_BADGES: Record<HistoryStatus, { label: string; cls: string }> = {
  odradjena: { label: "Odrađena", cls: "bg-green-100 text-green-700" },
  utoku: { label: "U toku", cls: "bg-blue-100 text-blue-700 animate-pulse" },
  predstojeca: { label: "Predstojeća", cls: "bg-zinc-100 text-zinc-600" },
  otkazana: { label: "Otkazana", cls: "bg-red-100 text-red-700" },
};

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Svi statusi" },
  { value: "odradjena", label: "Odrađene" },
  { value: "utoku", label: "U toku" },
  { value: "predstojeca", label: "Predstojeće" },
  { value: "otkazana", label: "Otkazane" },
];

type ShiftRow = {
  id: string;
  pool: Pool;
  shift_type: ShiftType;
  date: string;
  start_time: string;
  end_time: string;
  max_workers: number;
  status: "active" | "cancelled";
  shift_assignments: {
    status: string;
    worked: boolean | null;
    user: { full_name: string } | null;
  }[];
};

function deriveStatus(
  s: ShiftRow,
  today: string,
  nowTime: string
): HistoryStatus {
  if (s.status === "cancelled") return "otkazana";
  // Ručno overeno (svi prisutni) → odrađena bez obzira na vreme.
  if (allApprovedWorked(s.shift_assignments)) return "odradjena";
  if (shiftEnded(s.date, s.end_time, today, nowTime)) return "odradjena";
  if (s.date === today && s.start_time <= nowTime) return "utoku";
  return "predstojeca";
}

function formatDateSr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${DAY_NAMES[(d.getDay() + 6) % 7]}, ${String(d.getDate()).padStart(
    2,
    "0"
  )}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}.`;
}

export default async function ShiftsHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    pool?: string;
    status?: string;
    cancelled?: string;
    deleted?: string;
    error?: string;
  }>;
}) {
  const sp = await searchParams;
  const poolFilter: Pool | "" =
    sp.pool === "zatvoreni" || sp.pool === "otvoreni" ? sp.pool : "";
  const statusFilter = STATUS_FILTERS.some((f) => f.value === sp.status)
    ? (sp.status as HistoryStatus | "")
    : "";

  const today = toISODate(new Date());
  const nowTime = nowTimeStr();
  const supabase = await createClient();

  let query = supabase
    .from("shifts")
    .select(
      "id, pool, shift_type, date, start_time, end_time, max_workers, status, shift_assignments(status, worked, user:profiles!user_id(full_name))"
    )
    .order("date", { ascending: false })
    .order("start_time")
    .limit(200);

  if (poolFilter) query = query.eq("pool", poolFilter);

  const { data } = await query;
  const all = (data ?? []) as unknown as ShiftRow[];
  const rows = statusFilter
    ? all.filter((s) => deriveStatus(s, today, nowTime) === statusFilter)
    : all;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-zinc-900">Istorija smena</h1>
        <Link
          href="/dashboard?new=1"
          className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          + Dodaj smenu
        </Link>
      </div>

      {sp.cancelled && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Smena je otkazana. ✅
        </p>
      )}
      {sp.deleted && (
        <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Smena je trajno obrisana. 🗑️
        </p>
      )}
      {sp.error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Akcija nije uspela. Pokušajte ponovo.
        </p>
      )}

      <form
        method="get"
        className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-200 bg-white p-4"
      >
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Bazen</span>
          <select name="pool" defaultValue={poolFilter} className={inputCls}>
            <option value="">Oba bazena</option>
            {(Object.keys(POOL_LABELS) as Pool[]).map((p) => (
              <option key={p} value={p}>
                {POOL_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-zinc-700">Status</span>
          <select
            name="status"
            defaultValue={statusFilter}
            className={inputCls}
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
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

      {rows.length === 0 ? (
        <p className="mt-6 text-zinc-500">Nema smena za izabrane filtere.</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-zinc-500">
                <th className="px-4 py-3 font-medium">Datum</th>
                <th className="px-4 py-3 font-medium">Bazen</th>
                <th className="px-4 py-3 font-medium">Smena</th>
                <th className="px-4 py-3 font-medium">Vreme</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Spasioci</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const st = deriveStatus(s, today, nowTime);
                const badge = STATUS_BADGES[st];
                const workers = s.shift_assignments
                  .filter((a) => a.status === "approved")
                  .map((a) => a.user?.full_name ?? "?");
                const canCancel = st === "utoku" || st === "predstojeca";

                return (
                  <tr
                    key={s.id}
                    className={`border-b border-zinc-100 ${
                      st === "otkazana" ? "opacity-60" : ""
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-zinc-900">
                      <Link
                        href={`/shifts/${s.id}`}
                        className="hover:text-blue-700 hover:underline"
                      >
                        {formatDateSr(s.date)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-zinc-600">
                      {POOL_LABELS[s.pool]}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-zinc-600">
                      {TYPE_LABELS[s.shift_type].replace(" smena", "")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-zinc-600">
                      {formatTime(s.start_time)}–{formatTime(s.end_time)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-600">
                      {workers.length > 0 ? (
                        workers.join(", ")
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {canCancel && (
                          <form action={cancelShift}>
                            <input type="hidden" name="id" value={s.id} />
                            <button
                              type="submit"
                              className="rounded-lg border border-amber-200 px-2.5 py-1 text-xs text-amber-700 hover:bg-amber-50"
                            >
                              Otkaži
                            </button>
                          </form>
                        )}
                        <DeleteShiftButton id={s.id} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-xs text-zinc-400">
        Prikazano poslednjih {rows.length} smena • klik na datum otvara detalje
        sa svim prijavljenima
      </p>
    </div>
  );
}
