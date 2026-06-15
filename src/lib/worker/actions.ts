"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toISODate } from "@/lib/dates";
import { notifyManagers, notifyUser } from "@/lib/notifications/notify";
import { reassignSwap } from "@/lib/swaps/finalize";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Prekida zahtev ako pozivalac nije aktivan radnik; vraća njegov id. */
async function requireActiveWorker(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) redirect("/");
  if (profile.role !== "worker") redirect("/dashboard");
  return user.id;
}

export async function applyForShift(formData: FormData) {
  const shiftId = String(formData.get("shift_id") ?? "");
  // Povratna adresa: stranica sa koje je prijava poslata.
  const rawBack = String(formData.get("back") ?? "/available-shifts");
  const back =
    rawBack.startsWith("/my-schedule") || rawBack.startsWith("/available-shifts")
      ? rawBack
      : "/available-shifts";
  const sep = back.includes("?") ? "&" : "?";

  if (!UUID_RE.test(shiftId)) redirect(`${back}${sep}error=invalid`);

  const userId = await requireActiveWorker();
  const supabase = await createClient();

  const { data: shift } = await supabase
    .from("shifts")
    .select("date, status, max_workers, shift_assignments(status)")
    .eq("id", shiftId)
    .single();

  if (!shift || shift.status !== "active" || shift.date < toISODate(new Date())) {
    redirect(`${back}${sep}error=unavailable`);
  }

  const approved = (shift.shift_assignments ?? []).filter(
    (a: { status: string }) => a.status === "approved"
  ).length;
  if (approved >= shift.max_workers) {
    redirect(`${back}${sep}error=full`);
  }

  // Odobren slobodan dan koji pokriva datum smene → prijava nije moguća.
  const { data: timeoff } = await supabase
    .from("time_off_requests")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "approved")
    .lte("date_from", shift.date)
    .gte("date_to", shift.date)
    .maybeSingle();
  if (timeoff) redirect(`${back}${sep}error=timeoff`);

  // Da li već postoji red za ovu smenu i radnika (unique shift_id+user_id)?
  const { data: existing } = await supabase
    .from("shift_assignments")
    .select("id, status")
    .eq("shift_id", shiftId)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    if (existing.status === "pending" || existing.status === "approved") {
      redirect(`${back}${sep}error=already`);
    }
    // Stara odbijena/otkazana prijava — reaktiviraj je u 'pending'.
    // (RLS dozvoljava update samo menadžeru, pa ide admin klijent;
    //  server je već proverio da je to ovaj radnik i da je smena slobodna.)
    const admin = createAdminClient();
    const { error } = await admin
      .from("shift_assignments")
      .update({
        status: "pending",
        decided_by: null,
        decided_at: null,
        worked: null,
      })
      .eq("id", existing.id);
    if (error) redirect(`${back}${sep}error=save`);
  } else {
    // RLS dozvoljava insert samo za sebe i samo kao 'pending'.
    const { error } = await supabase
      .from("shift_assignments")
      .insert({ shift_id: shiftId, user_id: userId });
    if (error) {
      const duplicate = error.code === "23505";
      redirect(`${back}${sep}error=${duplicate ? "already" : "save"}`);
    }
  }

  const { data: me } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  await notifyManagers({
    type: "assignment",
    title: "Nova prijava na smenu",
    body: me?.full_name ?? undefined,
    link: "/approvals",
  });

  revalidatePath("/available-shifts");
  revalidatePath("/my-schedule");
  redirect(`${back}${sep}applied=1`);
}

export async function withdrawApplication(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const rawBack = String(formData.get("back") ?? "/my-schedule");
  const back = rawBack.startsWith("/my-schedule") ? rawBack : "/my-schedule";
  const sep = back.includes("?") ? "&" : "?";

  if (!UUID_RE.test(id)) redirect(`${back}${sep}error=invalid`);

  const userId = await requireActiveWorker();
  const supabase = await createClient();

  // Brisati sme samo svoju pending prijavu (i RLS to garantuje).
  const { error } = await supabase
    .from("shift_assignments")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "pending");

  if (error) redirect(`${back}${sep}error=save`);

  revalidatePath("/my-schedule");
  revalidatePath("/available-shifts");
  redirect(`${back}${sep}withdrawn=1`);
}

export async function requestSwap(formData: FormData) {
  const assignmentId = String(formData.get("assignment_id") ?? "");
  const targetUserId = String(formData.get("target_user_id") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  const rawBack = String(formData.get("back") ?? "/my-schedule");
  const back = rawBack.startsWith("/my-schedule") ? rawBack : "/my-schedule";
  const sep = back.includes("?") ? "&" : "?";

  if (
    !UUID_RE.test(assignmentId) ||
    !UUID_RE.test(targetUserId) ||
    message.length > 300
  ) {
    redirect(`${back}${sep}error=invalid`);
  }

  const userId = await requireActiveWorker();
  if (targetUserId === userId) redirect(`${back}${sep}error=invalid`);

  const supabase = await createClient();

  // Zamena važi samo za sopstvenu odobrenu smenu koja nije prošla.
  const { data: assignment } = await supabase
    .from("shift_assignments")
    .select("shift_id, user_id, status, shifts(date, status)")
    .eq("id", assignmentId)
    .single();

  const shift = assignment?.shifts as unknown as
    | { date: string; status: string }
    | null;

  if (
    !assignment ||
    assignment.user_id !== userId ||
    assignment.status !== "approved" ||
    !shift ||
    shift.status !== "active" ||
    shift.date < toISODate(new Date())
  ) {
    redirect(`${back}${sep}error=invalid`);
  }

  // Kolega mora biti aktivan radnik.
  const { data: target } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", targetUserId)
    .single();

  if (!target || target.role !== "worker" || !target.is_active) {
    redirect(`${back}${sep}error=invalid`);
  }

  // Kolega ne sme već raditi tu smenu (inače zamena nema smisla).
  const { data: clash } = await supabase
    .from("shift_assignments")
    .select("id")
    .eq("shift_id", assignment.shift_id)
    .eq("user_id", targetUserId)
    .in("status", ["pending", "approved"])
    .maybeSingle();
  if (clash) redirect(`${back}${sep}error=onshift`);

  const { data: inserted, error } = await supabase
    .from("swap_requests")
    .insert({
      assignment_id: assignmentId,
      requester_id: userId,
      target_user_id: targetUserId,
      message: message || null,
      status: "pending",
    })
    .select("id")
    .single();

  if (error) redirect(`${back}${sep}error=save`);

  const { data: me } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  const requester = me?.full_name ?? "Kolega";
  await notifyManagers({
    type: "swap",
    title: "Novi zahtev za zamenu",
    body: `${requester} (čeka i kolegu i menadžera)`,
    link: "/approvals",
  });
  // Kolega koji preuzima dobija obaveštenje sa formom za odluku.
  await notifyUser(targetUserId, {
    type: "swap_target",
    title: "Predloženi ste za zamenu",
    body: `${requester} želi da vam prepusti smenu`,
    link: `/requests?swap=${inserted!.id}`,
  });

  revalidatePath("/my-schedule");
  revalidatePath("/requests");
  redirect(`${back}${sep}swap=1`);
}

/** Kolega koji preuzima prihvata ili odbija zamenu. */
export async function respondToSwap(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!UUID_RE.test(id) || !["accept", "decline"].includes(decision)) {
    redirect("/requests?error=invalid");
  }

  const userId = await requireActiveWorker();
  const supabase = await createClient();

  const { data: swap } = await supabase
    .from("swap_requests")
    .select("requester_id, target_user_id, assignment_id, status, target_status")
    .eq("id", id)
    .single();

  if (
    !swap ||
    swap.target_user_id !== userId ||
    swap.status === "rejected" ||
    swap.target_status !== "pending"
  ) {
    redirect("/requests?error=invalid");
  }

  const admin = createAdminClient();

  if (decision === "decline") {
    // Kolega odbija → zamena propada.
    await admin
      .from("swap_requests")
      .update({ target_status: "declined", status: "rejected" })
      .eq("id", id);
    await notifyUser(swap.requester_id, {
      type: "swap_decision",
      title: "Zamena odbijena",
      body: "Kolega je odbio zamenu",
      link: "/requests",
    });
    revalidatePath("/requests");
    redirect("/requests?responded=1");
  }

  // Kolega prihvata.
  await admin
    .from("swap_requests")
    .update({ target_status: "accepted" })
    .eq("id", id);

  if (swap.status === "approved") {
    // Menadžer je već odobrio → izvrši zamenu.
    const result = await reassignSwap(swap.assignment_id, swap.target_user_id);
    if (result === "ok") {
      await notifyUser(swap.requester_id, {
        type: "swap_decision",
        title: "Zamena odobrena",
        body: "Kolega i menadžer su odobrili",
        link: "/requests",
      });
    } else {
      // Ne može da se prebaci (npr. već radite tu smenu) — poništi zamenu.
      await admin
        .from("swap_requests")
        .update({ status: "rejected" })
        .eq("id", id);
      await notifyUser(swap.requester_id, {
        type: "swap_decision",
        title: "Zamena nije moguća",
        body: "Kolega već radi tu smenu",
        link: "/requests",
      });
    }
  } else {
    // Čeka se još menadžer.
    await notifyUser(swap.requester_id, {
      type: "swap_progress",
      title: "Kolega prihvatio zamenu",
      body: "Čeka se još odobrenje menadžera",
      link: "/requests",
    });
    await notifyManagers({
      type: "swap",
      title: "Kolega prihvatio zamenu",
      body: "Potrebno je vaše odobrenje",
      link: "/approvals",
    });
  }

  revalidatePath("/requests");
  revalidatePath("/my-schedule");
  revalidatePath("/approvals");
  redirect("/requests?responded=1");
}

export async function cancelApprovedShift(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const rawBack = String(formData.get("back") ?? "/my-schedule");
  const back = rawBack.startsWith("/my-schedule") ? rawBack : "/my-schedule";
  const sep = back.includes("?") ? "&" : "?";

  if (!UUID_RE.test(id)) redirect(`${back}${sep}error=invalid`);
  // Razlog odustajanja je obavezan.
  if (reason.length < 3 || reason.length > 300) {
    redirect(`${back}${sep}error=reason`);
  }

  const userId = await requireActiveWorker();
  const supabase = await createClient();

  // Sme se otkazati samo sopstvena odobrena buduća smena.
  const { data: assignment } = await supabase
    .from("shift_assignments")
    .select("user_id, status, shifts(date, status)")
    .eq("id", id)
    .single();

  const shift = assignment?.shifts as unknown as
    | { date: string; status: string }
    | null;

  if (
    !assignment ||
    assignment.user_id !== userId ||
    assignment.status !== "approved" ||
    !shift ||
    shift.status !== "active" ||
    shift.date < toISODate(new Date())
  ) {
    redirect(`${back}${sep}error=invalid`);
  }

  // RLS dozvoljava radniku update samo nad pending; odobrenu otkazuje
  // admin klijent (server je već proverio vlasništvo i uslove).
  const admin = createAdminClient();
  const { error } = await admin
    .from("shift_assignments")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("status", "approved");

  if (error) redirect(`${back}${sep}error=save`);

  const { data: me } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  await notifyManagers({
    type: "assignment_cancelled",
    title: "Spasilac je otkazao smenu",
    body: `${me?.full_name ?? "Spasilac"} — razlog: ${reason}`,
    link: "/approvals",
  });

  revalidatePath("/my-schedule");
  revalidatePath("/dashboard");
  redirect(`${back}${sep}cancelled=1`);
}

export async function requestTimeOff(formData: FormData) {
  const dateFrom = String(formData.get("date_from") ?? "");
  const dateTo = String(formData.get("date_to") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  const today = toISODate(new Date());
  const valid =
    DATE_RE.test(dateFrom) &&
    DATE_RE.test(dateTo) &&
    dateFrom <= dateTo &&
    dateFrom >= today &&
    reason.length <= 300;

  if (!valid) redirect("/requests?error=invalid");

  const userId = await requireActiveWorker();
  const supabase = await createClient();

  const { error } = await supabase.from("time_off_requests").insert({
    user_id: userId,
    date_from: dateFrom,
    date_to: dateTo,
    reason: reason || null,
    status: "pending",
  });

  if (error) redirect("/requests?error=save");

  const { data: me } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .single();
  await notifyManagers({
    type: "time_off",
    title: "Novi zahtev za slobodan dan",
    body: me?.full_name ?? undefined,
    link: "/approvals",
  });

  revalidatePath("/requests");
  redirect("/requests?sent=1");
}
