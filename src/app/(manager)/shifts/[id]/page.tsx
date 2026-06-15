import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  POOL_LABELS,
  TYPE_LABELS,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { DAY_NAMES, formatTime } from "@/lib/dates";
import { effectiveLeadUserId } from "@/lib/lead";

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
  user_id: string;
  user: { full_name: string; email: string; experience: number } | null;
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
      "id, pool, shift_type, date, start_time, end_time, max_workers, notes, status, cancel_reason, lead_user_id, shift_assignments(id, status, created_at, user_id, user:profiles!user_id(full_name, email, experience))"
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
  const leadId = effectiveLeadUserId(assignments, shift.lead_user_id);

  return (
    <div>
      <Link
        href="/shifts"
        className="text-sm text-blue-700 hover:underline"
      >
        ← Nazad na istoriju
      </Link>

      <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-5">
        <span
          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
            shift.pool === "zatvoreni"
              ? "bg-indigo-100 text-indigo-700"
              : "bg-cyan-100 text-cyan-700"
          }`}
        >
          {POOL_LABELS[shift.pool as Pool]}
        </span>
        <h1 className="mt-2 text-xl font-semibold text-zinc-900">
          {TYPE_LABELS[shift.shift_type as ShiftType]}{" "}
          {shift.status === "cancelled" && (
            <span className="text-base font-normal text-red-500">
              (otkazana)
            </span>
          )}
        </h1>
        <p className="mt-1 text-zinc-600">{formatDateSr(shift.date)}</p>
        <p className="text-zinc-600">
          {formatTime(shift.start_time)}–{formatTime(shift.end_time)}
        </p>
        <p className="mt-2 text-sm text-zinc-500">
          🛟 {approvedCount}/{shift.max_workers} odobreno
        </p>
        {shift.status === "cancelled" && shift.cancel_reason && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Razlog otkazivanja: {shift.cancel_reason}
          </p>
        )}
        {shift.notes && (
          <p className="mt-2 text-sm italic text-zinc-400">{shift.notes}</p>
        )}
      </div>

      {assignments.length === 0 ? (
        <p className="mt-6 text-zinc-500">
          Još niko nije prijavljen na ovu smenu.
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.status} className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
              {STATUS_LABELS[g.status]} ({g.items.length})
            </h2>
            <div className="mt-2 flex flex-col gap-2">
              {g.items.map((a) => (
                <div
                  key={a.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 ${
                    g.status === "rejected" || g.status === "cancelled"
                      ? "opacity-60"
                      : ""
                  }`}
                >
                  <div>
                    <p className="font-medium text-zinc-900">
                      {a.user_id === leadId && g.status === "approved" && (
                        <span className="mr-1" title="Glavni spasilac">
                          ⭐
                        </span>
                      )}
                      {a.user?.full_name ?? "Nepoznat"}
                    </p>
                    <p className="text-sm text-zinc-500">{a.user?.email}</p>
                  </div>
                  {g.status === "pending" && (
                    <Link
                      href="/approvals"
                      className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100"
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
