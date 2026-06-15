import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NewShiftForm from "@/components/shifts/NewShiftForm";
import { cancelShift } from "@/lib/shifts/actions";
import { setAttendance, markAllWorked } from "@/lib/attendance/actions";
import { setShiftLead } from "@/lib/lead/actions";
import { effectiveLeadUserId } from "@/lib/lead";
import { anyApprovedWorked, shiftEnded } from "@/lib/shift-status";
import { MONTHS, TYPE_STYLES, weekLabel } from "@/lib/calendar-ui";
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
  formatTime,
  nowTimeStr,
  startOfWeek,
  toISODate,
} from "@/lib/dates";

type ShiftRow = {
  id: string;
  shift_type: ShiftType;
  date: string;
  start_time: string;
  end_time: string;
  max_workers: number;
  shift_assignments: { status: string; worked: boolean | null }[];
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const ERRORS: Record<string, string> = {
  invalid: "Podaci nisu ispravni — proverite unos.",
  exists: "Smena tog tipa već postoji za izabrani dan — može postojati samo jedna.",
  rule: "Ta smena ne postoji po rasporedu (npr. zatvoreni bazen vikendom nema prvu smenu).",
  save: "Čuvanje nije uspelo. Pokušajte ponovo.",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    week?: string;
    pool?: string;
    new?: string;
    type?: string;
    date?: string;
    shift?: string;
    created?: string;
    cancelled?: string;
    error?: string;
  }>;
}) {
  const sp = await searchParams;
  const pool: Pool = sp.pool === "otvoreni" ? "otvoreni" : "zatvoreni";

  const weekStart = startOfWeek(
    sp.week && DATE_RE.test(sp.week)
      ? new Date(`${sp.week}T00:00:00`)
      : new Date()
  );
  const weekEnd = addDays(weekStart, 6);
  const weekStartStr = toISODate(weekStart);
  const weekEndStr = toISODate(weekEnd);
  const prevWeek = toISODate(addDays(weekStart, -7));
  const nextWeek = toISODate(addDays(weekStart, 7));
  const todayStr = toISODate(new Date());
  const nowTime = nowTimeStr();

  // Parametri modala (forma za novu smenu / detalji postojeće).
  const openNew = sp.new === "1";
  const modalType: ShiftType | undefined =
    sp.type && Object.keys(TYPE_LABELS).includes(sp.type)
      ? (sp.type as ShiftType)
      : undefined;
  const modalDate = sp.date && DATE_RE.test(sp.date) ? sp.date : undefined;
  const shiftId = sp.shift && UUID_RE.test(sp.shift) ? sp.shift : undefined;
  const baseUrl = `/dashboard?week=${weekStartStr}&pool=${pool}`;

  const supabase = await createClient();
  const [shiftsRes, todayRes] = await Promise.all([
    supabase
      .from("shifts")
      .select(
        "id, shift_type, date, start_time, end_time, max_workers, shift_assignments(status, worked)"
      )
      .eq("pool", pool)
      .eq("status", "active")
      .gte("date", weekStartStr)
      .lte("date", weekEndStr)
      .order("start_time"),
    // Današnje smene izabranog bazena sa imenima odobrenih spasilaca.
    supabase
      .from("shifts")
      .select(
        "id, shift_type, start_time, end_time, max_workers, lead_user_id, shift_assignments(status, user_id, user:profiles!user_id(full_name, experience))"
      )
      .eq("pool", pool)
      .eq("status", "active")
      .eq("date", toISODate(new Date()))
      .order("start_time"),
  ]);

  const shifts = (shiftsRes.data ?? []) as ShiftRow[];
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const todayShifts = (todayRes.data ?? []) as any[];

  // Detalji smene za modal (klik na termin u kalendaru).
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  let shiftDetail: any = null;
  if (shiftId) {
    const { data: detail } = await supabase
      .from("shifts")
      .select(
        "id, pool, shift_type, date, start_time, end_time, max_workers, notes, status, lead_user_id, shift_assignments(id, status, worked, user_id, user:profiles!user_id(full_name, email, experience))"
      )
      .eq("id", shiftId)
      .single();
    shiftDetail = detail;
  }
  // Glavni spasilac za prikazanu smenu (ručni override ili po iskustvu).
  const detailLeadId = shiftDetail
    ? effectiveLeadUserId(
        shiftDetail.shift_assignments ?? [],
        shiftDetail.lead_user_id
      )
    : null;
  const detailBackUrl = shiftDetail ? `${baseUrl}&shift=${shiftDetail.id}` : "";

  const byCell = new Map<string, ShiftRow[]>();
  for (const s of shifts) {
    const key = `${s.date}|${s.shift_type}`;
    const list = byCell.get(key) ?? [];
    list.push(s);
    byCell.set(key, list);
  }

  const types = TYPES_BY_POOL[pool];
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const navBtn =
    "flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 text-zinc-600 hover:bg-zinc-100";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white">
      {/* Zaglavlje — isti raspored kontrola za oba bazena */}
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
            <span className="flex items-center gap-1.5 text-sm text-zinc-500">
              <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
              Odrađena
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            href={`${baseUrl}&new=1`}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            + Dodaj smenu
          </Link>
        </div>
      </div>

      {sp.created && (
        <p className="mx-5 mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Smena je sačuvana. ✅
        </p>
      )}
      {sp.cancelled && (
        <p className="mx-5 mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Smena je otkazana. ✅
        </p>
      )}
      {sp.error && !openNew && (
        <p className="mx-5 mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {ERRORS[sp.error] ?? ERRORS.save}
        </p>
      )}

      {/* Matrica: tipovi smena × dani */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-sm">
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
                  return (
                    <td key={dayStr} className="px-2 py-3 align-middle">
                      <div className="flex flex-col gap-1.5">
                        {cell.map((s) => {
                          const approvedItems = s.shift_assignments.filter(
                            (a) => a.status === "approved"
                          );
                          const approved = approvedItems.length;
                          const pending = s.shift_assignments.filter(
                            (a) => a.status === "pending"
                          ).length;
                          // Odrađena = istekla satnica ILI svi ručno označeni
                          // kao prisutni. U toku = traje i nije već overena.
                          const worked = anyApprovedWorked(s.shift_assignments);
                          const timeEnded = shiftEnded(
                            s.date,
                            s.end_time,
                            todayStr,
                            nowTime
                          );
                          const ended = timeEnded || worked;
                          const inProgress =
                            !ended &&
                            s.date === todayStr &&
                            s.start_time <= nowTime &&
                            nowTime < s.end_time;

                          return (
                            <Link
                              key={s.id}
                              href={`${baseUrl}&shift=${s.id}`}
                              className={`block rounded-xl border px-2 py-2 text-center transition-opacity hover:opacity-80 ${
                                ended
                                  ? "border-green-300 bg-green-50 text-green-700"
                                  : TYPE_STYLES[type].pill
                              }`}
                            >
                              <span className="block whitespace-nowrap text-xs font-semibold">
                                {ended && "✓ "}
                                {formatTime(s.start_time)}–
                                {formatTime(s.end_time)}
                              </span>
                              <span className="block whitespace-nowrap text-xs">
                                🛟 {approved}/{s.max_workers}
                                {pending > 0 && (
                                  <span className="font-semibold">
                                    {" "}
                                    • {pending} čeka
                                  </span>
                                )}
                              </span>
                              {inProgress && (
                                <span className="mt-0.5 inline-block animate-pulse rounded-full bg-blue-100 px-1.5 text-[10px] font-bold uppercase tracking-wide text-blue-700">
                                  u toku
                                </span>
                              )}
                            </Link>
                          );
                        })}

                        {cell.length === 0 && (
                          <Link
                            href={`${baseUrl}&new=1&type=${type}&date=${dayStr}`}
                            title="Dodaj smenu za ovaj termin"
                            className="flex items-center justify-center rounded-xl border border-dashed border-zinc-200 py-3 text-zinc-300 transition-colors hover:border-blue-300 hover:text-blue-500"
                          >
                            +
                          </Link>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Danas radi */}
      <div className="border-t border-zinc-200 px-5 py-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          Danas radi —{" "}
          {DAY_NAMES[(new Date().getDay() + 6) % 7].toLowerCase()},{" "}
          {new Date().getDate()}. {MONTHS[new Date().getMonth()]}
        </h2>

        {/* Fiksne kolone po tipu smene — isti redosled kao u kalendaru */}
        <div
          className={`mt-3 grid gap-3 ${
            types.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"
          }`}
        >
          {types.map((type) => {
            const shift = todayShifts.find((s) => s.shift_type === type);

            if (!shift) {
              return (
                <div
                  key={type}
                  className="rounded-xl border border-dashed border-zinc-200 p-3 text-zinc-400"
                >
                  <p className="font-semibold">
                    {TYPE_LABELS[type].replace(" smena", "")}
                  </p>
                  <p className="mt-1.5 text-sm">Danas nema ove smene.</p>
                </div>
              );
            }

            const approvedItems = (shift.shift_assignments ?? []).filter(
              (a: { status: string }) => a.status === "approved"
            );
            const leadId = effectiveLeadUserId(
              shift.shift_assignments ?? [],
              shift.lead_user_id
            );

            return (
              <Link
                key={type}
                href={`${baseUrl}&shift=${shift.id}`}
                className={`rounded-xl border p-3 transition-opacity hover:opacity-80 ${TYPE_STYLES[type].pill}`}
              >
                <p className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {TYPE_LABELS[type].replace(" smena", "")}
                  </span>
                  <span className="whitespace-nowrap text-xs">
                    {formatTime(shift.start_time)}–{formatTime(shift.end_time)}
                  </span>
                </p>
                {approvedItems.length > 0 ? (
                  <ul className="mt-1.5 text-sm">
                    {approvedItems.map(
                      (a: {
                        user_id: string;
                        user: { full_name: string } | null;
                      }) => (
                        <li key={a.user_id}>
                          {a.user_id === leadId && (
                            <span title="Glavni spasilac">⭐ </span>
                          )}
                          {a.user?.full_name ?? "?"}
                        </li>
                      )
                    )}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm opacity-60">
                    još niko nije odobren ({shift.max_workers}{" "}
                    {shift.max_workers === 1 ? "mesto" : "mesta"})
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      <p className="px-5 py-3 text-xs text-zinc-400">
        Klik na termin otvara detalje sa prijavljenima • 🛟 odobreno/traženo •
        „čeka” = prijave za odobrenje • + dodaje smenu za taj termin
      </p>

      {/* Modal: nova smena */}
      {openNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Link
            href={baseUrl}
            aria-label="Zatvori"
            className="absolute inset-0 bg-black/40"
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-900">
                Nova smena
              </h2>
              <Link
                href={baseUrl}
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                ✕
              </Link>
            </div>
            {sp.error && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {ERRORS[sp.error] ?? ERRORS.save}
              </p>
            )}
            <div className="mt-4">
              <NewShiftForm
                initialPool={pool}
                initialType={modalType}
                initialDate={modalDate}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: detalji smene */}
      {shiftId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Link
            href={baseUrl}
            aria-label="Zatvori"
            className="absolute inset-0 bg-black/40"
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-900">
                Detalji smene
              </h2>
              <Link
                href={baseUrl}
                className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              >
                ✕
              </Link>
            </div>

            {!shiftDetail ? (
              <p className="mt-4 text-sm text-zinc-500">
                Smena nije pronađena.
              </p>
            ) : (
              <div className="mt-4">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-zinc-900">
                    {TYPE_LABELS[shiftDetail.shift_type as ShiftType]}
                    {shiftDetail.status === "cancelled" && (
                      <span className="ml-2 text-sm font-normal text-red-500">
                        (otkazana)
                      </span>
                    )}
                  </span>
                  <span className="whitespace-nowrap text-sm text-zinc-600">
                    {formatTime(shiftDetail.start_time)}–
                    {formatTime(shiftDetail.end_time)}
                  </span>
                </p>
                <p className="mt-1 text-sm text-zinc-500">
                  {POOL_LABELS[shiftDetail.pool as Pool]} •{" "}
                  {DAY_NAMES[
                    (new Date(`${shiftDetail.date}T00:00:00`).getDay() + 6) % 7
                  ]}
                  , {shiftDetail.date.split("-").reverse().join(".")}.
                </p>
                {shiftDetail.notes && (
                  <p className="mt-2 text-sm italic text-zinc-400">
                    {shiftDetail.notes}
                  </p>
                )}

                {detailLeadId && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    <span>
                      ⭐ Glavni:{" "}
                      <strong>
                        {(shiftDetail.shift_assignments ?? []).find(
                          (a: { user_id: string }) =>
                            a.user_id === detailLeadId
                        )?.user?.full_name ?? "?"}
                      </strong>{" "}
                      <span className="text-amber-600">
                        (
                        {shiftDetail.lead_user_id === detailLeadId
                          ? "ručno postavljen"
                          : "automatski — najviše iskustva"}
                        )
                      </span>
                    </span>
                    {shiftDetail.lead_user_id &&
                      shiftDetail.status === "active" && (
                        <form action={setShiftLead}>
                          <input
                            type="hidden"
                            name="shift_id"
                            value={shiftDetail.id}
                          />
                          <input type="hidden" name="value" value="auto" />
                          <input
                            type="hidden"
                            name="back"
                            value={detailBackUrl}
                          />
                          <button
                            type="submit"
                            title="Vrati na automatski izbor (po iskustvu)"
                            className="rounded-lg border border-amber-300 px-2 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-100"
                          >
                            ↩ Automatski
                          </button>
                        </form>
                      )}
                  </div>
                )}

                {/* Označi sve prisutne odjednom */}
                {shiftDetail.status === "active" &&
                  shiftDetail.date <= todayStr &&
                  (shiftDetail.shift_assignments ?? []).some(
                    (a: { status: string }) => a.status === "approved"
                  ) && (
                    <form action={markAllWorked} className="mt-4">
                      <input
                        type="hidden"
                        name="shift_id"
                        value={shiftDetail.id}
                      />
                      <input type="hidden" name="back" value={detailBackUrl} />
                      <button
                        type="submit"
                        className="w-full rounded-lg border border-green-600 bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
                      >
                        ✓ Svi su bili prisutni
                      </button>
                    </form>
                  )}

                {(
                  [
                    ["approved", "Odobreni"],
                    ["pending", "Na čekanju"],
                    ["rejected", "Odbijeni"],
                  ] as const
                ).map(([status, label]) => {
                  const items = (shiftDetail.shift_assignments ?? []).filter(
                    (a: { status: string }) => a.status === status
                  );
                  if (items.length === 0) return null;
                  return (
                    <div key={status} className="mt-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                        {label} ({items.length})
                      </h3>
                      <ul className="mt-1.5 flex flex-col gap-1">
                        {items.map(
                          (a: {
                            id: string;
                            worked: boolean | null;
                            user_id: string;
                            user: { full_name: string; email: string } | null;
                          }) => {
                            const showAttendance =
                              status === "approved" &&
                              shiftDetail.date <= todayStr &&
                              shiftDetail.status === "active";
                            const isLead =
                              status === "approved" &&
                              a.user_id === detailLeadId;
                            const canSetLead =
                              status === "approved" &&
                              shiftDetail.status === "active" &&
                              a.user_id !== detailLeadId;
                            const backUrl = detailBackUrl;

                            return (
                              <li
                                key={a.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-zinc-50 px-3 py-1.5 text-sm text-zinc-700"
                              >
                                <span>
                                  {isLead && (
                                    <span
                                      className="mr-1"
                                      title="Glavni spasilac"
                                    >
                                      ⭐
                                    </span>
                                  )}
                                  {a.user?.full_name}{" "}
                                  <span className="text-zinc-400">
                                    ({a.user?.email})
                                  </span>
                                </span>
                                <span className="flex flex-wrap items-center gap-1">
                                  {canSetLead && (
                                    <form action={setShiftLead}>
                                      <input
                                        type="hidden"
                                        name="shift_id"
                                        value={shiftDetail.id}
                                      />
                                      <input
                                        type="hidden"
                                        name="value"
                                        value={a.user_id}
                                      />
                                      <input
                                        type="hidden"
                                        name="back"
                                        value={backUrl}
                                      />
                                      <button
                                        type="submit"
                                        title="Postavi za glavnog spasioca"
                                        className="rounded-lg border border-amber-300 px-2 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-50"
                                      >
                                        ⭐ Glavni
                                      </button>
                                    </form>
                                  )}
                                  {showAttendance && (
                                    <>
                                    <form action={setAttendance}>
                                      <input
                                        type="hidden"
                                        name="assignment_id"
                                        value={a.id}
                                      />
                                      <input
                                        type="hidden"
                                        name="value"
                                        value={
                                          a.worked === true ? "clear" : "true"
                                        }
                                      />
                                      <input
                                        type="hidden"
                                        name="back"
                                        value={backUrl}
                                      />
                                      <button
                                        type="submit"
                                        title={
                                          a.worked === true
                                            ? "Poništi oznaku"
                                            : "Označi da je odradio smenu"
                                        }
                                        className={`rounded-lg border px-2 py-0.5 text-xs font-medium ${
                                          a.worked === true
                                            ? "border-green-600 bg-green-600 text-white"
                                            : "border-green-300 text-green-700 hover:bg-green-50"
                                        }`}
                                      >
                                        ✓ Odradio
                                      </button>
                                    </form>
                                    <form action={setAttendance}>
                                      <input
                                        type="hidden"
                                        name="assignment_id"
                                        value={a.id}
                                      />
                                      <input
                                        type="hidden"
                                        name="value"
                                        value={
                                          a.worked === false ? "clear" : "false"
                                        }
                                      />
                                      <input
                                        type="hidden"
                                        name="back"
                                        value={backUrl}
                                      />
                                      <button
                                        type="submit"
                                        title={
                                          a.worked === false
                                            ? "Poništi oznaku"
                                            : "Označi da nije došao (ne računa se u sate)"
                                        }
                                        className={`rounded-lg border px-2 py-0.5 text-xs font-medium ${
                                          a.worked === false
                                            ? "border-red-600 bg-red-600 text-white"
                                            : "border-red-200 text-red-600 hover:bg-red-50"
                                        }`}
                                      >
                                        ✗ Nije došao
                                      </button>
                                    </form>
                                    </>
                                  )}
                                </span>
                              </li>
                            );
                          }
                        )}
                      </ul>
                    </div>
                  );
                })}

                {(shiftDetail.shift_assignments ?? []).length === 0 && (
                  <p className="mt-4 text-sm text-zinc-400">
                    Još niko nije prijavljen na ovu smenu.
                  </p>
                )}

                <div className="mt-5 flex items-center justify-between">
                  <Link
                    href={`/shifts/${shiftDetail.id}`}
                    className="text-sm text-blue-700 hover:underline"
                  >
                    Puna stranica smene →
                  </Link>
                  {(shiftDetail.shift_assignments ?? []).some(
                    (a: { status: string }) => a.status === "pending"
                  ) && (
                    <Link
                      href="/approvals"
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                    >
                      Odluči u Odobrenjima
                    </Link>
                  )}
                </div>

                {shiftDetail.status === "active" &&
                  shiftDetail.date >= todayStr && (
                    <details className="mt-3 border-t border-zinc-100 pt-3">
                      <summary className="cursor-pointer text-center text-sm font-medium text-red-600">
                        Otkaži smenu
                      </summary>
                      <form action={cancelShift} className="mt-2">
                        <input
                          type="hidden"
                          name="id"
                          value={shiftDetail.id}
                        />
                        <input type="hidden" name="back" value={baseUrl} />
                        <p className="mb-2 text-center text-xs text-zinc-500">
                          Smena se sklanja iz kalendara (ostaje u istoriji kao
                          otkazana).
                        </p>
                        <button
                          type="submit"
                          className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                        >
                          Potvrdi otkazivanje
                        </button>
                      </form>
                    </details>
                  )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
