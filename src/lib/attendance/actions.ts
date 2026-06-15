"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/auth/require-manager";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ručna evidencija prisustva na odobrenoj smeni:
 * "true" = odradio, "false" = nije došao, "clear" = poništi oznaku.
 */
export async function setAttendance(formData: FormData) {
  const id = String(formData.get("assignment_id") ?? "");
  const value = String(formData.get("value") ?? "");
  const back = String(formData.get("back") ?? "/dashboard");

  // Povratna adresa sme da vodi samo unutar aplikacije.
  const safeBack =
    back.startsWith("/dashboard") || back.startsWith("/shifts")
      ? back
      : "/dashboard";

  if (!UUID_RE.test(id) || !["true", "false", "clear"].includes(value)) {
    redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}error=invalid`);
  }

  await requireManager();
  const supabase = await createClient();

  const worked = value === "clear" ? null : value === "true";

  // Prisustvo ima smisla samo za odobrene prijave.
  const { error } = await supabase
    .from("shift_assignments")
    .update({ worked })
    .eq("id", id)
    .eq("status", "approved");

  if (error) {
    redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}error=save`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/shifts");
  revalidatePath("/reports");
  redirect(safeBack);
}

/** Označava sve odobrene spasioce na smeni kao prisutne odjednom. */
export async function markAllWorked(formData: FormData) {
  const shiftId = String(formData.get("shift_id") ?? "");
  const back = String(formData.get("back") ?? "/dashboard");
  const safeBack =
    back.startsWith("/dashboard") || back.startsWith("/shifts")
      ? back
      : "/dashboard";

  if (!UUID_RE.test(shiftId)) {
    redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}error=invalid`);
  }

  await requireManager();
  const supabase = await createClient();

  const { error } = await supabase
    .from("shift_assignments")
    .update({ worked: true })
    .eq("shift_id", shiftId)
    .eq("status", "approved");

  if (error) {
    redirect(`${safeBack}${safeBack.includes("?") ? "&" : "?"}error=save`);
  }

  revalidatePath("/dashboard");
  revalidatePath("/shifts");
  revalidatePath("/reports");
  redirect(safeBack);
}
