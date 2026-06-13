"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/auth/require-manager";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ručno postavljanje glavnog spasioca za smenu.
 * value = UUID radnika (mora biti odobren na toj smeni) ili "auto"
 * za povratak na automatski izbor (po iskustvu).
 */
export async function setShiftLead(formData: FormData) {
  const shiftId = String(formData.get("shift_id") ?? "");
  const value = String(formData.get("value") ?? "");
  const back = String(formData.get("back") ?? "/dashboard");

  const safeBack =
    back.startsWith("/dashboard") || back.startsWith("/shifts")
      ? back
      : "/dashboard";

  const isAuto = value === "auto";
  if (!UUID_RE.test(shiftId) || (!isAuto && !UUID_RE.test(value))) {
    redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}error=invalid`);
  }

  await requireManager();
  const supabase = await createClient();

  // Ručni glavni mora biti odobren upravo na toj smeni.
  if (!isAuto) {
    const { data: ok } = await supabase
      .from("shift_assignments")
      .select("id")
      .eq("shift_id", shiftId)
      .eq("user_id", value)
      .eq("status", "approved")
      .limit(1);

    if (!ok || ok.length === 0) {
      redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}error=invalid`);
    }
  }

  const { error } = await supabase
    .from("shifts")
    .update({ lead_user_id: isAuto ? null : value })
    .eq("id", shiftId);

  if (error) {
    redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}error=save`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/shifts");
  redirect(safeBack);
}
