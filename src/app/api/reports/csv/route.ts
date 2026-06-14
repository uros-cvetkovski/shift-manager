import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { shiftDuration } from "@/lib/hours";
import { addDays, nowTimeStr, toISODate } from "@/lib/dates";
import { assignmentCountsHours, shiftEnded } from "@/lib/shift-status";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CSV polje: navodnici oko vrednosti, dupli navodnici unutra. */
function csvField(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

/** "2026-05-01" -> "01.05." */
function ddmm(dateStr: string): string {
  const [, m, d] = dateStr.split("-");
  return `${d}.${m}.`;
}

/** Broj koji ne sili decimalu ako je ceo: 4 -> "4", 2.5 -> "2.5" */
function hoursStr(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

type AggRow = {
  worked: boolean | null;
  user_id: string;
  user: { full_name: string } | null;
  shift: { date: string; start_time: string; end_time: string } | null;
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

  // Kolone = svi dani u periodu (DD.MM.)
  const dates: string[] = [];
  let cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  while (cursor <= end) {
    dates.push(toISODate(cursor));
    cursor = addDays(cursor, 1);
  }

  // Spasioci (redovi) — svi radnici, ili samo izabrani.
  let workersQuery = supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "worker")
    .order("full_name");
  if (worker) workersQuery = workersQuery.eq("id", worker);

  // Odrađeni sati u periodu.
  let dataQuery = supabase
    .from("shift_assignments")
    .select(
      "worked, user_id, user:profiles!user_id(full_name), shift:shifts!inner(date, start_time, end_time)"
    )
    .eq("status", "approved")
    .eq("shift.status", "active")
    .gte("shift.date", from)
    .lte("shift.date", to);
  if (worker) dataQuery = dataQuery.eq("user_id", worker);

  const [workersRes, dataRes] = await Promise.all([workersQuery, dataQuery]);
  if (dataRes.error || workersRes.error) {
    return new NextResponse("Server error", { status: 500 });
  }

  const workers = workersRes.data ?? [];
  const rows = (dataRes.data ?? []) as unknown as AggRow[];

  // agg[user_id][date] = suma sati tog dana
  const agg = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!r.shift) continue;
    if (
      !assignmentCountsHours(
        r.worked,
        shiftEnded(r.shift.date, r.shift.end_time, today, nowTime)
      )
    ) {
      continue;
    }
    const hours = shiftDuration(r.shift.start_time, r.shift.end_time);
    const byDate = agg.get(r.user_id) ?? new Map<string, number>();
    byDate.set(r.shift.date, (byDate.get(r.shift.date) ?? 0) + hours);
    agg.set(r.user_id, byDate);
  }

  // Zaglavlje: PREZIME i IME | 01.05. | 02.05. | … | Ukupno:
  const header = ["PREZIME i IME", ...dates.map(ddmm), "Ukupno:"];
  const lines = [header.map(csvField).join(",")];

  for (const w of workers) {
    const byDate = agg.get(w.id);
    let total = 0;
    const cells = dates.map((d) => {
      const h = byDate?.get(d) ?? 0;
      total += h;
      return h > 0 ? hoursStr(h) : "";
    });
    lines.push(
      [
        csvField(w.full_name),
        ...cells.map(csvField),
        csvField(hoursStr(total)),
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
