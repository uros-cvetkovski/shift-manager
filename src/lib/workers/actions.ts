"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Vraća id ulogovanog menadžera ili prekida zahtev. */
async function requireManager(): Promise<string> {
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

  if (!profile || profile.role !== "manager" || !profile.is_active) {
    redirect("/");
  }
  return user.id;
}

export async function createWorker(formData: FormData) {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const valid =
    fullName.length >= 2 &&
    fullName.length <= 100 &&
    EMAIL_RE.test(email) &&
    password.length >= 8 &&
    password.length <= 72;

  if (!valid) redirect("/workers?error=invalid");

  // KRITIČNO: admin klijent se sme upotrebiti tek posle ove provere.
  await requireManager();

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (error) {
    const exists =
      error.message.toLowerCase().includes("already") ||
      error.code === "email_exists";
    redirect(`/workers?error=${exists ? "exists" : "save"}`);
  }

  revalidatePath("/workers");
  redirect("/workers?created=1");
}

export async function toggleWorkerActive(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const activate = String(formData.get("activate") ?? "") === "true";

  if (!UUID_RE.test(id)) redirect("/workers?error=invalid");

  const managerId = await requireManager();

  // Menadžer ne može da deaktivira sam sebe (zaključao bi ceo sistem).
  if (id === managerId) redirect("/workers?error=self");

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: activate })
    .eq("id", id);

  if (error) redirect("/workers?error=save");

  revalidatePath("/workers");
  redirect("/workers");
}
