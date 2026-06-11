"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/auth/require-manager";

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

  revalidatePath("/approvals");
  revalidatePath("/shifts");
  redirect("/approvals?done=1");
}

export async function decideSwap(formData: FormData) {
  const { id, decision } = parseDecision(formData);
  const managerId = await requireManager();
  const supabase = await createClient();

  if (decision === "approved") {
    const { data: swap } = await supabase
      .from("swap_requests")
      .select("assignment_id, target_user_id")
      .eq("id", id)
      .eq("status", "pending")
      .single();

    if (!swap || !swap.target_user_id) {
      redirect("/approvals?error=invalid");
    }

    // Smena prelazi na kolegu; unique(shift_id, user_id) sprečava
    // da kolega već ima prijavu na istoj smeni.
    const { error: reassignError } = await supabase
      .from("shift_assignments")
      .update({ user_id: swap.target_user_id })
      .eq("id", swap.assignment_id);

    if (reassignError) redirect("/approvals?error=conflict");
  }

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

  revalidatePath("/approvals");
  redirect("/approvals?done=1");
}
