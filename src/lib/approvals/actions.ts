"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/auth/require-manager";
import { notifyUser } from "@/lib/notifications/notify";
import { reassignSwap } from "@/lib/swaps/finalize";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Decision = "approved" | "rejected";

function parseDecision(formData: FormData): { id: string; decision: Decision } {
  const id = String(formData.get("id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!UUID_RE.test(id) || !["approved", "rejected"].includes(decision)) {
    redirect("/approvals?error=invalid");
  }
  return { id, decision: decision as Decision };
}

export async function decideAssignment(formData: FormData) {
  const { id, decision } = parseDecision(formData);
  const managerId = await requireManager();
  const supabase = await createClient();

  if (decision === "approved") {
    // Smena ne sme biti otkazana ni već popunjena.
    const { data: assignment } = await supabase
      .from("shift_assignments")
      .select("shift_id, shifts(status, max_workers)")
      .eq("id", id)
      .single();

    if (!assignment) redirect("/approvals?error=invalid");

    const shift = assignment.shifts as unknown as {
      status: string;
      max_workers: number;
    };
    if (shift.status !== "active") redirect("/approvals?error=cancelled");

    const { count } = await supabase
      .from("shift_assignments")
      .select("id", { count: "exact", head: true })
      .eq("shift_id", assignment.shift_id)
      .eq("status", "approved");

    if ((count ?? 0) >= shift.max_workers) {
      redirect("/approvals?error=full");
    }
  }

  const { error } = await supabase
    .from("shift_assignments")
    .update({
      status: decision,
      decided_by: managerId,
      decided_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "pending");

  if (error) redirect("/approvals?error=save");

  const { data: a } = await supabase
    .from("shift_assignments")
    .select("user_id")
    .eq("id", id)
    .single();
  if (a) {
    await notifyUser(a.user_id, {
      type: "assignment_decision",
      title: decision === "approved" ? "Smena odobrena" : "Prijava odbijena",
      link: "/my-schedule",
    });
  }

  revalidatePath("/approvals");
  revalidatePath("/shifts");
  redirect("/approvals?done=1");
}

export async function decideSwap(formData: FormData) {
  const { id, decision } = parseDecision(formData);
  const managerId = await requireManager();
  const supabase = await createClient();

  const { data: swap } = await supabase
    .from("swap_requests")
    .select("assignment_id, target_user_id, requester_id, status, target_status")
    .eq("id", id)
    .eq("status", "pending")
    .single();

  if (!swap || !swap.target_user_id) {
    redirect("/approvals?error=invalid");
  }

  // Zabeleži odluku menadžera.
  const { error } = await supabase
    .from("swap_requests")
    .update({
      status: decision,
      decided_by: managerId,
      decided_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "pending");

  if (error) redirect("/approvals?error=save");

  if (decision === "rejected") {
    await notifyUser(swap.requester_id, {
      type: "swap_decision",
      title: "Zamena odbijena",
      body: "Menadžer je odbio zamenu",
      link: "/requests",
    });
    revalidatePath("/approvals");
    redirect("/approvals?done=1");
  }

  // Odobreno od menadžera. Izvrši zamenu samo ako je i kolega prihvatio.
  if (swap.target_status === "accepted") {
    const result = await reassignSwap(swap.assignment_id, swap.target_user_id);
    if (result !== "ok") {
      // Ne može da se prebaci → poništi zamenu i obavesti.
      await supabase
        .from("swap_requests")
        .update({ status: "rejected" })
        .eq("id", id);
      await notifyUser(swap.requester_id, {
        type: "swap_decision",
        title: "Zamena nije moguća",
        body: "Kolega već radi tu smenu",
        link: "/requests",
      });
      redirect("/approvals?error=conflict");
    }

    await notifyUser(swap.requester_id, {
      type: "swap_decision",
      title: "Zamena odobrena",
      body: "Kolega i menadžer su odobrili",
      link: "/requests",
    });
  } else {
    // Čeka se još kolega.
    await notifyUser(swap.requester_id, {
      type: "swap_progress",
      title: "Menadžer odobrio zamenu",
      body: "Čeka se još potvrda kolege",
      link: "/requests",
    });
  }

  revalidatePath("/approvals");
  revalidatePath("/shifts");
  redirect("/approvals?done=1");
}

export async function decideTimeOff(formData: FormData) {
  const { id, decision } = parseDecision(formData);
  const managerId = await requireManager();
  const supabase = await createClient();

  const { error } = await supabase
    .from("time_off_requests")
    .update({
      status: decision,
      decided_by: managerId,
      decided_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("status", "pending");

  if (error) redirect("/approvals?error=save");

  const { data: t } = await supabase
    .from("time_off_requests")
    .select("user_id")
    .eq("id", id)
    .single();
  if (t) {
    await notifyUser(t.user_id, {
      type: "timeoff_decision",
      title:
        decision === "approved"
          ? "Slobodan dan odobren"
          : "Slobodan dan odbijen",
      link: "/requests",
    });
  }

  revalidatePath("/approvals");
  redirect("/approvals?done=1");
}
