"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/auth/require-manager";
import {
  POOL_LABELS,
  TYPE_LABELS,
  TYPES_BY_POOL,
  templateFor,
  type Pool,
  type ShiftType,
} from "@/lib/shift-templates";
import { formatTime, startOfWeek, toISODate } from "@/lib/dates";
import { notifyUsers } from "@/lib/notifications/notify";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function weekParam(dateStr: string): string {
  return toISODate(startOfWeek(new Date(`${dateStr}T00:00:00`)));
}

export async function createShift(formData: FormData) {
  const pool = String(formData.get("pool") ?? "") as Pool;
  const shiftType = String(formData.get("shift_type") ?? "") as ShiftType;
  const date = String(formData.get("date") ?? "");
  const startTime = String(formData.get("start_time") ?? "");
  const endTime = String(formData.get("end_time") ?? "");
  const maxWorkers = Number(formData.get("max_workers") ?? 0);
  const notes = String(formData.get("notes") ?? "").trim();

  // Server-side validacija — forma se ne sme slepo verovati.
  const valid =
    (TYPES_BY_POOL[pool] ?? []).includes(shiftType) &&
    DATE_RE.test(date) &&
    !Number.isNaN(new Date(`${date}T00:00:00`).getTime()) &&
    TIME_RE.test(startTime) &&
    TIME_RE.test(endTime) &&
    startTime < endTime &&
    Number.isInteger(maxWorkers) &&
    maxWorkers >= 1 &&
    maxWorkers <= 20 &&
    notes.length <= 500;

  if (!valid) {
    // Ponovo otvori modal na Početnoj sa porukom o grešci.
    redirect(`/dashboard?new=1&error=invalid`);
  }

  // Kombinacija bazen+tip+dan mora postojati po pravilima rasporeda
  // (npr. zatvoreni bazen vikendom nema prvu smenu).
  if (!templateFor(pool, shiftType, date)) {
    redirect(
      `/dashboard?week=${weekParam(date)}&pool=${pool}&error=rule`
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Najviše jedna aktivna smena po bazenu, tipu i danu
  // (u bazi to garantuje parcijalni unique indeks).
  const { data: existing } = await supabase
    .from("shifts")
    .select("id")
    .eq("pool", pool)
    .eq("shift_type", shiftType)
    .eq("date", date)
    .eq("status", "active")
    .limit(1);

  if (existing && existing.length > 0) {
    redirect(`/dashboard?week=${weekParam(date)}&pool=${pool}&error=exists`);
  }

  const { error } = await supabase.from("shifts").insert({
    pool,
    shift_type: shiftType,
    date,
    start_time: startTime,
    end_time: endTime,
    max_workers: maxWorkers,
    notes: notes || null,
    created_by: user.id,
  });

  if (error) {
    // 23505 = unique indeks (paralelno kreiranje istog termina).
    const exists = error.code === "23505";
    redirect(
      `/dashboard?week=${weekParam(date)}&pool=${pool}&error=${exists ? "exists" : "save"}`
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/shifts");
  redirect(`/dashboard?week=${weekParam(date)}&pool=${pool}&created=1`);
}

const CANCEL_REASONS: Record<string, string> = {
  greska: "Greška pri pravljenju",
  vreme: "Loši vremenski uslovi",
};

export async function cancelShift(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const week = String(formData.get("week") ?? "");
  const reasonType = String(formData.get("reason_type") ?? "");
  const reasonOther = String(formData.get("reason_other") ?? "").trim();
  const rawBack = String(formData.get("back") ?? "");
  // Povratak na kalendar (dashboard) kad se otkazuje iz modala.
  const back =
    rawBack.startsWith("/dashboard") || rawBack.startsWith("/shifts")
      ? rawBack
      : "";
  const errSep = back
    ? back.includes("?")
      ? "&"
      : "?"
    : "?";
  const errBase = back || "/shifts";

  if (!UUID_RE.test(id)) redirect("/shifts?error=invalid");

  // Razlog otkazivanja je obavezan.
  let reason: string;
  if (reasonType === "drugo") {
    if (reasonOther.length < 3 || reasonOther.length > 300) {
      redirect(`${errBase}${errSep}error=reason`);
    }
    reason = reasonOther;
  } else if (CANCEL_REASONS[reasonType]) {
    reason = CANCEL_REASONS[reasonType];
  } else {
    redirect(`${errBase}${errSep}error=reason`);
  }

  const supabase = await createClient();

  // Podaci o smeni + prijavljeni (da ih obavestimo o otkazivanju).
  const { data: shift } = await supabase
    .from("shifts")
    .select(
      "pool, shift_type, date, start_time, end_time, shift_assignments(user_id, status)"
    )
    .eq("id", id)
    .single();

  const { error } = await supabase
    .from("shifts")
    .update({ status: "cancelled", cancel_reason: reason })
    .eq("id", id);

  if (error) redirect("/shifts?error=save");

  // Obavesti sve prijavljene (na čekanju i odobrene).
  if (shift) {
    const affected = (shift.shift_assignments ?? [])
      .filter(
        (a: { status: string }) =>
          a.status === "pending" || a.status === "approved"
      )
      .map((a: { user_id: string }) => a.user_id);

    const d = new Date(`${shift.date}T00:00:00`);
    const dateStr = `${String(d.getDate()).padStart(2, "0")}.${String(
      d.getMonth() + 1
    ).padStart(2, "0")}.`;
    await notifyUsers(affected, {
      type: "shift_cancelled",
      title: "Smena je otkazana",
      body: `${POOL_LABELS[shift.pool as Pool]} • ${TYPE_LABELS[
        shift.shift_type as ShiftType
      ].replace(" smena", "")} (${dateStr} ${formatTime(
        shift.start_time
      )}–${formatTime(shift.end_time)}) — razlog: ${reason}`,
      link: "/my-schedule",
    });
  }

  revalidatePath("/dashboard");
  revalidatePath("/shifts");

  if (back) {
    const sep = back.includes("?") ? "&" : "?";
    redirect(`${back}${sep}cancelled=1`);
  }
  redirect(DATE_RE.test(week) ? `/shifts?week=${week}` : "/shifts?cancelled=1");
}

export async function deleteShift(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/shifts?error=invalid");

  // Trajno brisanje sme samo menadžer; prijave na smeni se brišu kaskadno.
  await requireManager();

  const supabase = await createClient();

  // Pre brisanja: prijavljeni (da ih obavestimo) + podaci o smeni.
  const { data: shift } = await supabase
    .from("shifts")
    .select(
      "pool, shift_type, date, start_time, end_time, shift_assignments(user_id, status)"
    )
    .eq("id", id)
    .single();

  const { error } = await supabase.from("shifts").delete().eq("id", id);

  if (error) redirect("/shifts?error=save");

  if (shift) {
    const affected = (shift.shift_assignments ?? [])
      .filter(
        (a: { status: string }) =>
          a.status === "pending" || a.status === "approved"
      )
      .map((a: { user_id: string }) => a.user_id);

    const d = new Date(`${shift.date}T00:00:00`);
    const dateStr = `${String(d.getDate()).padStart(2, "0")}.${String(
      d.getMonth() + 1
    ).padStart(2, "0")}.`;
    await notifyUsers(affected, {
      type: "shift_cancelled",
      title: "Smena je otkazana",
      body: `${POOL_LABELS[shift.pool as Pool]} • ${TYPE_LABELS[
        shift.shift_type as ShiftType
      ].replace(" smena", "")} (${dateStr} ${formatTime(
        shift.start_time
      )}–${formatTime(shift.end_time)})`,
      link: "/my-schedule",
    });
  }

  revalidatePath("/dashboard");
  revalidatePath("/shifts");
  redirect("/shifts?deleted=1");
}
