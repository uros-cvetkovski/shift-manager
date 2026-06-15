import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  applyForShift,
  withdrawApplication,
  requestSwap,
  cancelApprovedShift,
} from "@/lib/worker/actions";
import {
  POOL_LABELS,
  TYPE_LABELS,
  TYPES_BY_POOL,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import {
  DAY_NAMES,
  SHORT_DAY_NAMES,
  addDays,
  formatShort,
  formatTime,
  startOfWeek,
  toISODate,
} from "@/lib/dates";
import { MONTHS, TYPE_STYLES, weekLabel } from "@/lib/calendar-ui";

const ERRORS: Record<string, string> = {
  invalid: "Zahtev nije ispravan.",
  unavailable: "Smena više nije dostupna.",
  full: "Smena je u međuvremenu popunjena.",
  already: "Već ste prijavljeni na ovu smenu.",
  reason: "Unesite razlog odustajanja od smene.",
  onshift: "Taj kolega već radi ovu smenu.",
  timeoff: "Imate odobren slobodan dan u tom periodu — prijava nije moguća.",
  save: "Čuvanje nije uspelo. Pokušajte ponovo.",
};

const inputCls =
  "rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

type CalShift = {
  id: string;
  shift_type: ShiftType;
  date: string;
  start_time: string;
  end_time: string;
  max_workers: number;
  shift_assignments: { status: string; user_id: string }[];
};

type MyAssignment = {
  id: string;
  status: "pending" | "approved";
  shift: {
    id: string;
    pool: Pool;
    shift_type: ShiftType;
    date: string;
    start_time: string;
    end_time: string;
    status: string;
  };
};

export default async function MySchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    week?: string;
    pool?: string;
    shift?: string;
    applied?: string;
    withdrawn?: string;
    swap?: string;
    cancelled?: string;
    error?: string;
  }>;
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
  const backUrl = `/my-schedule?week=${weekStartStr}&pool=${pool}`;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const myId = user!.id;

  const [calRes, myRes, colleaguesRes, timeOffRes] = await Promise.all([
    // Sve aktivne smene izabranog bazena za nedelju (za kalendar).
    supabase
      .from("shifts")
      .select(
        "id, shift_type, date, start_time, end_time, max_workers, shift_assignments(status, user_id)"
      )
      .eq("pool", pool)
      .eq("status", "active")
      .gte("date", weekStartStr)
      .lte("date", weekEndStr)
      .order("start_time"),
    // Moje smene za nedelju (za listu sa povlačenjem/zamenom).
    supabase
      .from("shift_assignments")
      .select(
        "id, status, shift:shifts!inner(id, pool, shift_type, date, start_time, end_time, status)"
      )
      .eq("user_id", myId)
      .in("status", ["pending", "approved"])
      .gte("shift.date", weekStartStr)
      .lte("shift.date", weekEndStr),
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "worker")
      .eq("is_active", true)
      .neq("id", myId)
      .order("full_name"),
    // Odobreni slobodni dani koji se preklapaju sa nedeljom.
    supabase
      .from("time_off_requests")
      .select("date_from, date_to")
      .eq("user_id", myId)
      .eq("status", "approved")
      .lte("date_from", weekEndStr)
      .gte("date_to", weekStartStr),
  ]);

  const calShifts = (calRes.data ?? []) as unknown as CalShift[];
  const byCell = new Map<string, CalShift[]>();
  for (const s of calShifts) {
    const key = `${s.date}|${s.shift_type}`;
    const list = byCell.get(key) ?? [];
    list.push(s);
    byCell.set(key, list);
  }

  const myAssignments = (myRes.data ?? []) as unknown as MyAssignment[];
  const colleagues = colleaguesRes.data ?? [];

  // Da li je dati dan pokriven odobrenim slobodnim danom?
  const timeOff = (timeOffRes.data ?? []) as {
    date_from: string;
    date_to: string;
  }[];
  const isOffDay = (dateStr: string) =>
    timeOff.some((t) => t.date_from <= dateStr && dateStr <= t.date_to);

  // Detalji smene za modal (klik na termin u kalendaru).
  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const shiftId = sp.shift && UUID_RE.test(sp.shift) ? sp.shift : undefined;
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  let detail: any = null;
  if (shiftId) {
    const { data } = await supabase
      .from("shifts")
      .select(
        "id, pool, shift_type, date, start_time, end_time, max_workers, status, shift_assignments(id, status, user_id, user:profiles!user_id(full_name))"
      )
      .eq("id", shiftId)
      .single();
    detail = data;
  }
  const byDate = new Map<string, MyAssignment[]>();
  for (const a of myAssignments) {
    const list = byDate.get(a.shift.date) ?? [];
    list.push(a);
    byDate.set(a.shift.date, list);
  }

  const types = TYPES_BY_POOL[pool];
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 text-zinc-600 hover:bg-zinc-100";

  return (
    <div className="flex flex-col gap-6">
      {/* ===== Kalendar ===== */}
      <div className="rounded-2xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-lg font-semibold text-zinc-900">Raspored</h1>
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
            <div className="flex overflow-hidden rounded-lg border border-zinc-300">
              {(Object.keys(POOL_LABELS) as Pool[]).map((p) => (
                <Link
                  key={p}
                  href={`/my-schedule?week=${weekStartStr}&pool=${p}`}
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
                href={`/my-schedule?week=${prevWeek}&pool=${pool}`}
                className={navBtn}
              >
                ‹
              </Link>
              <Link
                href={`/my-schedule?pool=${pool}`}
                className="text-sm font-medium text-zinc-700 hover:text-blue-700"
              >
                {weekLabel(weekStart, weekEnd)}
              </Link>
              <Link
                href={`/my-schedule?week=${nextWeek}&pool=${pool}`}
                className={navBtn}
              >
                ›
              </Link>
            </div>
          </div>
        </div>

        {sp.applied && (
          <p className="mx-5 mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Prijava je poslata — čeka odobrenje menadžera. ✅
          </p>
        )}
        {sp.cancelled && (
          <p className="mx-5 mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Smena je otkazana. Menadžer je obavešten. ✅
          </p>
        )}
        {sp.error && (
          <p className="mx-5 mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {ERRORS[sp.error] ?? ERRORS.save}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200">
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Smena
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
              {types.map((type) => (
                <tr key={type} className="border-b border-zinc-100">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-2 font-medium text-zinc-900">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${TYPE_STYLES[type].dot}`}
                      />
                      {TYPE_LABELS[type].replace(" smena", "")}
                    </span>
                  </td>
                  {days.map((day) => {
                    const dayStr = toISODate(day);
                    const cell = byCell.get(`${dayStr}|${type}`) ?? [];
                    const isPast = dayStr < todayStr;
                    const off = isOffDay(dayStr);

                    return (
                      <td key={dayStr} className="px-2 py-3 align-middle">
                        {cell.length === 0 ? (
                          <div className="rounded-xl bg-zinc-50 px-2 py-3 text-center text-zinc-300">
                            —
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            {cell.map((s) => {
                              const approved = s.shift_assignments.filter(
                                (a) => a.status === "approved"
                              ).length;
                              const mine = s.shift_assignments.find(
                                (a) =>
                                  a.user_id === myId &&
                                  (a.status === "approved" ||
                                    a.status === "pending")
                              );
                              const full = approved >= s.max_workers;
                              const time = `${formatTime(
                                s.start_time
                              )}–${formatTime(s.end_time)}`;

                              let label = `Slobodno (${approved}/${s.max_workers})`;
                              let cls = TYPE_STYLES[type].pill;
                              if (mine) {
                                const ok = mine.status === "approved";
                                label = ok ? "Vi radite" : "Na čekanju";
                                cls = ok
                                  ? "border-green-300 bg-green-50 text-green-700"
                                  : "border-amber-300 bg-amber-50 text-amber-700";
                              } else if (off) {
                                label = "Slobodan dan";
                                cls =
                                  "border-zinc-200 bg-zinc-50 text-zinc-400";
                              } else if (full || isPast) {
                                label = full ? "Popunjeno" : "Isteklo";
                                cls =
                                  "border-zinc-200 bg-zinc-50 text-zinc-400";
                              }

                              return (
                                <Link
                                  key={s.id}
                                  href={`/my-schedule?week=${weekStartStr}&pool=${pool}&shift=${s.id}`}
                                  className={`block rounded-xl border px-2 py-2 text-center text-xs transition-opacity hover:opacity-80 ${cls}`}
                                >
                                  <span className="block font-semibold">
                                    {time}
                                  </span>
                                  <span className="block">{label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="px-5 py-3 text-xs text-zinc-400">
          Klik na slobodan termin šalje prijavu menadžeru na odobrenje • zeleno
          = vi radite • žuto = vaša prijava čeka • sivo = popunjeno/isteklo
        </p>
      </div>

      {/* ===== Moje smene ove sedmice ===== */}
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">
          Moje smene ove sedmice
        </h2>

        {sp.withdrawn && (
          <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Prijava je povučena. ✅
          </p>
        )}
        {sp.swap && (
          <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Zahtev za zamenu je poslat menadžeru. ✅
          </p>
        )}

        {myAssignments.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-400">
            Nemate smena ove sedmice. Prijavite se na slobodan termin u
            kalendaru.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            {Array.from({ length: 7 }, (_, i) => {
              const day = addDays(weekStart, i);
              const dayStr = toISODate(day);
              const items = byDate.get(dayStr) ?? [];
              if (items.length === 0) return null;

              return (
                <section key={dayStr}>
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
                    {DAY_NAMES[i]} {formatShort(day)}
                  </h3>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {items.map((a) => {
                      const cancelled = a.shift.status === "cancelled";
                      const future = a.shift.date >= todayStr;
                      return (
                        <div
                          key={a.id}
                          className={`rounded-2xl border border-zinc-200 bg-white p-4 ${
                            cancelled ? "opacity-50" : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span
                                className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                                  a.shift.pool === "zatvoreni"
                                    ? "bg-indigo-100 text-indigo-700"
                                    : "bg-cyan-100 text-cyan-700"
                                }`}
                              >
                                {POOL_LABELS[a.shift.pool]}
                              </span>
                              <h4 className="mt-2 font-semibold text-zinc-900">
                                {TYPE_LABELS[a.shift.shift_type]}{" "}
                                {cancelled && (
                                  <span className="text-sm font-normal text-red-500">
                                    (otkazana)
                                  </span>
                                )}
                              </h4>
                              <p className="text-sm text-zinc-600">
                                {formatTime(a.shift.start_time)}–
                                {formatTime(a.shift.end_time)}
                              </p>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                a.status === "approved"
                                  ? "bg-green-100 text-green-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                            >
                              {a.status === "approved"
                                ? "Odobreno"
                                : "Na čekanju"}
                            </span>
                          </div>

                          {a.status === "pending" && !cancelled && (
                            <form action={withdrawApplication} className="mt-3">
                              <input type="hidden" name="id" value={a.id} />
                              <button
                                type="submit"
                                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100"
                              >
                                Povuci prijavu
                              </button>
                            </form>
                          )}

                          {a.status === "approved" &&
                            !cancelled &&
                            future &&
                            colleagues.length > 0 && (
                              <details className="mt-3">
                                <summary className="cursor-pointer text-sm text-blue-700">
                                  Zatraži zamenu
                                </summary>
                                <form
                                  action={requestSwap}
                                  className="mt-3 flex flex-col gap-2"
                                >
                                  <input
                                    type="hidden"
                                    name="assignment_id"
                                    value={a.id}
                                  />
                                  <select
                                    name="target_user_id"
                                    required
                                    className={inputCls}
                                  >
                                    <option value="">
                                      — izaberi kolegu —
                                    </option>
                                    {colleagues.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.full_name}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    name="message"
                                    maxLength={300}
                                    placeholder="Poruka (opciono)"
                                    className={inputCls}
                                  />
                                  <button
                                    type="submit"
                                    className="self-start rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                                  >
                                    Pošalji zahtev
                                  </button>
                                </form>
                              </details>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* ===== Modal: detalji smene + prijava ===== */}
      {detail &&
        (() => {
          const approvedItems = (detail.shift_assignments ?? []).filter(
            (a: { status: string }) => a.status === "approved"
          );
          const approvedNames = approvedItems.map(
            (a: { user: { full_name: string } | null }) =>
              a.user?.full_name ?? "?"
          );
          const approved = approvedItems.length;
          const full = approved >= detail.max_workers;
          const mine = (detail.shift_assignments ?? []).find(
            (a: { id: string; status: string; user_id: string }) =>
              a.user_id === myId &&
              (a.status === "approved" || a.status === "pending")
          );
          const isFuture = detail.date >= todayStr;
          const offDay = isOffDay(detail.date);
          const canApply =
            detail.status === "active" && isFuture && !full && !mine && !offDay;
          // Kolege koji već rade ovu smenu ne mogu biti meta zamene.
          const busyIds = new Set(
            (detail.shift_assignments ?? [])
              .filter(
                (a: { status: string }) =>
                  a.status === "approved" || a.status === "pending"
              )
              .map((a: { user_id: string }) => a.user_id)
          );
          const swapColleagues = colleagues.filter((c) => !busyIds.has(c.id));
          const d = new Date(`${detail.date}T00:00:00`);
          const dateStr = `${DAY_NAMES[(d.getDay() + 6) % 7]}, ${String(
            d.getDate()
          ).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(
            2,
            "0"
          )}.${d.getFullYear()}.`;

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <Link
                href={backUrl}
                aria-label="Zatvori"
                className="absolute inset-0 bg-black/40"
              />
              <div className="relative z-10 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-zinc-900">
                    Detalji smene
                  </h2>
                  <Link
                    href={backUrl}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                  >
                    ✕
                  </Link>
                </div>

                <div className="mt-4 space-y-1">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      detail.pool === "zatvoreni"
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-cyan-100 text-cyan-700"
                    }`}
                  >
                    {POOL_LABELS[detail.pool as Pool]}
                  </span>
                  <h3 className="text-lg font-semibold text-zinc-900">
                    {TYPE_LABELS[detail.shift_type as ShiftType]}
                  </h3>
                  <p className="text-sm text-zinc-600">{dateStr}</p>
                  <p className="text-sm text-zinc-600">
                    {formatTime(detail.start_time)}–
                    {formatTime(detail.end_time)}
                  </p>
                  <p className="text-sm text-zinc-500">
                    🛟 {approved}/{detail.max_workers} popunjeno
                  </p>
                </div>

                {approvedNames.length > 0 && (
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                      Već radi
                    </p>
                    <p className="mt-1 text-sm text-zinc-700">
                      {approvedNames.join(", ")}
                    </p>
                  </div>
                )}

                <div className="mt-5">
                  {canApply ? (
                    <form action={applyForShift}>
                      <input type="hidden" name="shift_id" value={detail.id} />
                      <input type="hidden" name="back" value={backUrl} />
                      <button
                        type="submit"
                        className="w-full rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
                      >
                        Prijavi me u smenu
                      </button>
                    </form>
                  ) : mine && mine.status === "pending" ? (
                    <div className="space-y-2">
                      <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-sm text-amber-700">
                        Vaša prijava čeka odobrenje.
                      </p>
                      <form action={withdrawApplication}>
                        <input type="hidden" name="id" value={mine.id} />
                        <input type="hidden" name="back" value={backUrl} />
                        <button
                          type="submit"
                          className="w-full rounded-lg border border-red-300 px-4 py-2.5 font-medium text-red-700 hover:bg-red-50"
                        >
                          Otkaži prijavu
                        </button>
                      </form>
                    </div>
                  ) : mine && mine.status === "approved" ? (
                    <div className="space-y-2">
                      <p className="rounded-lg bg-green-50 px-3 py-2 text-center text-sm text-green-700">
                        Vi radite na ovoj smeni.
                      </p>
                      {isFuture && swapColleagues.length > 0 && (
                        <details>
                          <summary className="cursor-pointer rounded-lg border border-blue-300 px-4 py-2.5 text-center font-medium text-blue-700 hover:bg-blue-50">
                            Zatraži zamenu
                          </summary>
                          <form
                            action={requestSwap}
                            className="mt-2 flex flex-col gap-2"
                          >
                            <input
                              type="hidden"
                              name="assignment_id"
                              value={mine.id}
                            />
                            <input type="hidden" name="back" value={backUrl} />
                            <select
                              name="target_user_id"
                              required
                              className={inputCls}
                            >
                              <option value="">— izaberi kolegu —</option>
                              {swapColleagues.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.full_name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              name="message"
                              maxLength={300}
                              placeholder="Poruka (opciono)"
                              className={inputCls}
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                            >
                              Pošalji zahtev
                            </button>
                          </form>
                        </details>
                      )}
                      {isFuture && (
                        <details>
                          <summary className="cursor-pointer rounded-lg border border-red-300 px-4 py-2.5 text-center font-medium text-red-700 hover:bg-red-50">
                            Otkaži smenu
                          </summary>
                          <form
                            action={cancelApprovedShift}
                            className="mt-2 flex flex-col gap-2"
                          >
                            <input type="hidden" name="id" value={mine.id} />
                            <input
                              type="hidden"
                              name="back"
                              value={backUrl}
                            />
                            <textarea
                              name="reason"
                              required
                              minLength={3}
                              maxLength={300}
                              rows={2}
                              placeholder="Razlog odustajanja (obavezno)…"
                              className={inputCls}
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700"
                            >
                              Potvrdi otkazivanje
                            </button>
                          </form>
                        </details>
                      )}
                    </div>
                  ) : offDay ? (
                    <p className="rounded-lg bg-zinc-100 px-3 py-2 text-center text-sm text-zinc-600">
                      Imate odobren slobodan dan — prijava nije moguća.
                    </p>
                  ) : full ? (
                    <p className="rounded-lg bg-zinc-100 px-3 py-2 text-center text-sm text-zinc-600">
                      Smena je popunjena.
                    </p>
                  ) : (
                    <p className="rounded-lg bg-zinc-100 px-3 py-2 text-center text-sm text-zinc-600">
                      Smena više nije dostupna za prijavu.
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
