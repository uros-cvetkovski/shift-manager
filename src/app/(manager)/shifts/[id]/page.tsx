import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { DAY_NAMES, formatTime, startOfWeek, toISODate } from "@/lib/dates";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_LABELS: Record<string, string> = {
  approved: "Odobreni",
  pending: "Na čekanju",
  rejected: "Odbijeni",
  cancelled: "Odustali",
};

type AssignmentRow = {
  id: string;
  status: string;
  created_at: string;
  user: { full_name: string; email: string } | null;
};

function formatDateSr(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  const dayName = DAY_NAMES[(d.getDay() + 6) % 7];
  return `${dayName}, ${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}.`;
}

export default async function ShiftDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const supabase = await createClient();
  const { data: shift } = await supabase
    .from("shifts")
    .select(
      "id, pool, shift_type, date, start_time, end_time, max_workers, notes, status, shift_assignments(id, status, created_at, user:profiles!user_id(full_name, email))"
    )
    .eq("id", id)
    .single();

  if (!shift) notFound();

  const assignments =
    (shift.shift_assignments as unknown as AssignmentRow[]) ?? [];
  const groups = (["approved", "pending", "rejected", "cancelled"] as const)
    .map((status) => ({
      status,
      items: assignments.filter((a) => a.status === status),
    }))
    .filter((g) => g.items.length > 0);

  const approvedCount =
    assignments.filter((a) => a.status === "approved").length;
  const weekParam = toISODate(startOfWeek(new Date(`${shift.date}T00:00:00`)));

  return (
    <div>
      <Link
        href={`/shifts?week=${weekParam}`}
        className="text-sm text-cyan-400 hover:underline"
      >
        ← Nazad na smene
      </Link>

      <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <span
          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
            shift.pool === "zatvoreni"
              ? "bg-indigo-500/15 text-indigo-300"
              : "bg-cyan-500/15 text-cyan-300"
          }`}
        >
          {POOL_LABELS[shift.pool as Pool]}
        </span>
        <h1 className="mt-2 text-xl font-semibold text-slate-100">
          {TYPE_LABELS[shift.shift_type as ShiftType]}{" "}
          {shift.status === "cancelled" && (
            <span className="text-base font-normal text-red-400">
              (otkazana)
            </span>
          )}
        </h1>
        <p className="mt-1 text-slate-300">{formatDateSr(shift.date)}</p>
        <p className="text-slate-300">
          {formatTime(shift.start_time)}–{formatTime(shift.end_time)}
        </p>
        <p className="mt-2 text-sm text-slate-400">
          🛟 {approvedCount}/{shift.max_workers} odobreno
        </p>
        {shift.notes && (
          <p className="mt-2 text-sm italic text-slate-500">{shift.notes}</p>
        )}
      </div>

      {assignments.length === 0 ? (
        <p className="mt-6 text-slate-400">
          Još niko nije prijavljen na ovu smenu.
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.status} className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
              {STATUS_LABELS[g.status]} ({g.items.length})
            </h2>
            <div className="mt-2 flex flex-col gap-2">
              {g.items.map((a) => (
                <div
                  key={a.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 ${
                    g.status === "rejected" || g.status === "cancelled"
                      ? "opacity-60"
                      : ""
                  }`}
                >
                  <div>
                    <p className="font-medium text-slate-100">
                      {a.user?.full_name ?? "Nepoznat"}
                    </p>
                    <p className="text-sm text-slate-400">{a.user?.email}</p>
                  </div>
                  {g.status === "pending" && (
                    <Link
                      href="/approvals"
                      className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
                    >
                      Odluči u Odobrenjima →
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
