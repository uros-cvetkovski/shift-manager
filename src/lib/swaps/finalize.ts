import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Pokušava da prebaci smenu (assignment) na kolegu.
 * - "conflict": kolega već ima prijavu (pending/approved) na toj smeni
 * - "error": tehnička greška
 * - "ok": uspešno prebačeno
 */
export async function reassignSwap(
  assignmentId: string,
  targetUserId: string
): Promise<"ok" | "conflict" | "error"> {
  const admin = createAdminClient();

  const { data: a } = await admin
    .from("shift_assignments")
    .select("shift_id")
    .eq("id", assignmentId)
    .single();
  if (!a) return "error";

  const { data: existing } = await admin
    .from("shift_assignments")
    .select("id")
    .eq("shift_id", a.shift_id)
    .eq("user_id", targetUserId)
    .in("status", ["pending", "approved"])
    .maybeSingle();
  if (existing) return "conflict";

  const { error } = await admin
    .from("shift_assignments")
    .update({ user_id: targetUserId })
    .eq("id", assignmentId);

  return error ? "error" : "ok";
}
