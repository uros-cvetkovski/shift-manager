import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  POOL_LABELS,
  TYPE_LABELS,
  TYPES_BY_POOL,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import {
  SHORT_DAY_NAMES,
  addDays,
  formatTime,
  startOfWeek,
  toISODate,
} from "@/lib/dates";

const MONTHS = [
  "januar",
  "februar",
  "mart",
  "april",
  "maj",
  "jun",
  "jul",
  "avgust",
  "septembar",
  "oktobar",
  "novembar",
  "decembar",
];

// Boje pilula po tipu smene (svetla tema).
const TYPE_STYLES: Record<ShiftType, { pill: string; dot: string }> = {
  prva: {
    pill: "border-sky-300 bg-sky-50 text-sky-700",
    dot: "bg-sky-500",
  },
  druga: {
    pill: "border-amber-300 bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
  },
  jutarnja: {
    pill: "border-blue-300 bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
  },
  dnevna: {
    pill: "border-yellow-400 bg-yellow-50 text-yellow-700",
    dot: "bg-yellow-500",
  },
  nocna: {
    pill: "border-violet-300 bg-violet-50 text-violet-700",
    dot: "bg-violet-500",
  },
};

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-700",
  "bg-green-100 text-green-700",
  "bg-amber-100 text-amber-700",
  "bg-violet-100 text-violet-700",
  "bg-rose-100 text-rose-700",
  "bg-cyan-100 text-cyan-700",
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

function avatarColor(name: string): string {
  const sum = Array.from(name).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

/** "9–15. jun 2026." ili "30. jun – 6. jul 2026." */
function weekLabel(start: Date, end: Date): string {
  const sm = start.getMonth();
  const em = end.getMonth();
  if (sm === em) {
    return `${start.getDate()}–${end.getDate()}. ${MONTHS[sm]} ${end.getFullYear()}.`;
  }
  return `${start.getDate()}. ${MONTHS[sm]} – ${end.getDate()}. ${MONTHS[em]} ${end.getFullYear()}.`;
}

type AssignmentRow = {
  status: "pending" | "approved";
  user_id: string;
  shift: {
    id: string;
    shift_type: ShiftType;
    date: string;
    start_time: string;
    end_time: string;
  };
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; pool?: string }>;
}) {
  const sp = await searchParams;
  const pool: Pool = sp.pool === "otvoreni" ? "otvoreni" : "zatvoreni";

  const weekStart = startOfWeek(
    sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week)
      ? new Date(`${sp.week}T00:00:00`)
      : new Date()
  );
  const weekEnd = addDays(weekStart, 6);
  const weekStartStr = toISODate(weekStart);
  const weekEndStr = toISODate(weekEnd);
  const prevWeek = toISODate(addDays(weekStart, -7));
  const nextWeek = toISODate(addDays(weekStart, 7));
  const todayStr = toISODate(new Date());

  const supabase = await createClient();
  const [workersRes, assignmentsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "worker")
      .eq("is_active", true)
      .order("full_name"),
    supabase
      .from("shift_assignments")
      .select(
        "status, user_id, shift:shifts!inner(id, shift_type, date, start_time, end_time)"
      )
      .in("status", ["pending", "approved"])
      .eq("shifts.pool", pool)
      .eq("shifts.status", "active")
      .gte("shifts.date", weekStartStr)
      .lte("shifts.date", weekEndStr),
  ]);

  const workers = workersRes.data ?? [];
  const assignments = (assignmentsRes.data ?? []) as unknown as AssignmentRow[];

  // worker id + datum → prijave
  const byCell = new Map<string, AssignmentRow[]>();
  for (const a of assignments) {
    const key = `${a.user_id}|${a.shift.date}`;
    const list = byCell.get(key) ?? [];
    list.push(a);
    byCell.set(key, list);
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const types = TYPES_BY_POOL[pool];
  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 text-zinc-600 hover:bg-zinc-100";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white">
      {/* Zaglavlje */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="text-lg font-semibold text-zinc-900">
            Sedmični raspored
          </h1>
          <div className="flex items-center gap-3">
            {types.map((t) => (
              <span
                key={t}
                className="flex items-center gap-1.5 text-sm text-zinc-500"
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${TYPE_STYLES[t].dot}`}
                />
                {TYPE_LABELS[t].replace(" smena", "")}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Prekidač bazena */}
          <div className="flex overflow-hidden rounded-lg border border-zinc-300">
            {(Object.keys(POOL_LABELS) as Pool[]).map((p) => (
              <Link
                key={p}
                href={`/dashboard?week=${weekStartStr}&pool=${p}`}
                className={`px-3 py-1.5 text-sm font-medium ${
                  p === pool
                    ? "bg-blue-600 text-white"
                    : "bg-white text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                {POOL_LABELS[p]}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/dashboard?week=${prevWeek}&pool=${pool}`}
              className={navBtn}
            >
              ‹
            </Link>
            <Link
              href={`/dashboard?pool=${pool}`}
              className="text-sm font-medium text-zinc-700 hover:text-blue-700"
              title="Vrati na tekuću sedmicu"
            >
              {weekLabel(weekStart, weekEnd)}
            </Link>
            <Link
              href={`/dashboard?week=${nextWeek}&pool=${pool}`}
              className={navBtn}
            >
              ›
            </Link>
          </div>

          <Link
            href={`/shifts?new=1&pool=${pool}&week=${weekStartStr}`}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            + Dodaj smenu
          </Link>
        </div>
      </div>

      {/* Tabela */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-200">
              <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Spasilac
              </th>
              {days.map((day, i) => {
                const dayStr = toISODate(day);
                const isToday = dayStr === todayStr;
                return (
                  <th key={dayStr} className="px-2 py-3 text-center">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      {SHORT_DAY_NAMES[i]}
                    </span>
                    <span
                      className={`mt-1 inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                        isToday ? "bg-blue-600 text-white" : "text-zinc-700"
                      }`}
                    >
                      {day.getDate()}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {workers.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-8 text-center text-zinc-400">
                  Nema aktivnih radnika — dodajte ih na stranici Radnici.
                </td>
              </tr>
            ) : (
              workers.map((w) => (
                <tr key={w.id} className="border-b border-zinc-100">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${avatarColor(
                          w.full_name
                        )}`}
                      >
                        {initials(w.full_name)}
                      </span>
                      <span className="font-medium text-zinc-900">
                        {w.full_name}
                      </span>
                    </div>
                  </td>
                  {days.map((day) => {
                    const dayStr = toISODate(day);
                    const cell = byCell.get(`${w.id}|${dayStr}`) ?? [];
                    return (
                      <td key={dayStr} className="px-2 py-3 align-middle">
                        {cell.length === 0 ? (
                          <div className="rounded-xl bg-zinc-50 px-2 py-3 text-center text-zinc-300">
                            —
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            {cell.map((a, i) => {
                              const style = TYPE_STYLES[a.shift.shift_type];
                              const pendingCls =
                                a.status === "pending"
                                  ? "border-dashed opacity-60"
                                  : "";
                              return (
                                <Link
                                  key={i}
                                  href={`/shifts/${a.shift.id}`}
                                  className={`block rounded-xl border px-2 py-2 text-center transition-opacity hover:opacity-80 ${style.pill} ${pendingCls}`}
                                >
                                  <span className="block text-xs font-semibold">
                                    {TYPE_LABELS[a.shift.shift_type].replace(
                                      " smena",
                                      ""
                                    )}
                                    {a.status === "pending" && " (čeka)"}
                                  </span>
                                  <span className="block text-xs">
                                    {formatTime(a.shift.start_time)}–
                                    {formatTime(a.shift.end_time)}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="px-5 py-3 text-xs text-zinc-400">
        Klik na smenu otvara detalje • isprekidana ivica = prijava čeka
        odobrenje • smene bez prijavljenih radnika vidite na stranici Smene
      </p>
    </div>
  );
}
