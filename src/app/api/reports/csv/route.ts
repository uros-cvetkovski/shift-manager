import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { POOL_LABELS, TYPE_LABELS, type Pool, type ShiftType } from "@/lib/shift-templates";
import { shiftDuration } from "@/lib/hours";
import { formatTime, nowTimeStr, toISODate } from "@/lib/dates";
import { assignmentCountsHours, shiftEnded } from "@/lib/shift-status";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CSV polje: navodnici oko vrednosti, dupli navodnici unutra. */
function csvField(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

type Row = {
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

export async function GET(request: NextRequest) {
  const supabase = await createClient();

  // Export sme samo aktivan menadžer.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "manager" || !profile.is_active) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const params = request.nextUrl.searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const worker = params.get("worker") ?? "";

  if (!DATE_RE.test(from) || !DATE_RE.test(to) || from > to) {
    return new NextResponse("Bad request", { status: 400 });
  }
  if (worker && !UUID_RE.test(worker)) {
    return new NextResponse("Bad request", { status: 400 });
  }

  const today = toISODate(new Date());
  const nowTime = nowTimeStr();

  let query = supabase
    .from("shift_assignments")
    .select(
      "worked, user:profiles!user_id(full_name, email), shift:shifts!inner(date, pool, shift_type, start_time, end_time)"
    )
    .eq("status", "approved")
    .eq("shift.status", "active")
    .gte("shift.date", from)
    .lte("shift.date", to)
    .order("shift(date)");

  if (worker) query = query.eq("user_id", worker);

  const { data, error } = await query;
  if (error) return new NextResponse("Server error", { status: 500 });

  const rows = (data ?? []) as unknown as Row[];

  const header = ["Radnik", "Email", "Datum", "Bazen", "Smena", "Od", "Do", "Sati"];
  const lines = [header.map(csvField).join(",")];

  for (const r of rows) {
    if (!r.user || !r.shift) continue;
    // Samo odrađene smene (worked=true uvek; null kad satnica istekla).
    if (
      !assignmentCountsHours(
        r.worked,
        shiftEnded(r.shift.date, r.shift.end_time, today, nowTime)
      )
    ) {
      continue;
    }
    const hours = shiftDuration(r.shift.start_time, r.shift.end_time);
    lines.push(
      [
        csvField(r.user.full_name),
        csvField(r.user.email),
        csvField(r.shift.date),
        csvField(POOL_LABELS[r.shift.pool]),
        csvField(TYPE_LABELS[r.shift.shift_type]),
        csvField(formatTime(r.shift.start_time)),
        csvField(formatTime(r.shift.end_time)),
        csvField(hours.toFixed(2)),
      ].join(",")
    );
  }

  // BOM da Excel ispravno prikaže š, đ, ž, ć, č.
  const csv = "\uFEFF" + lines.join("\r\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sati_${from}_${to}.csv"`,
    },
  });
}
