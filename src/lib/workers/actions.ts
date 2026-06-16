"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireManager } from "@/lib/auth/require-manager";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createWorker(formData: FormData) {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const experience = Number(formData.get("experience") ?? 0);

  const valid =
    fullName.length >= 2 &&
    fullName.length <= 100 &&
    EMAIL_RE.test(email) &&
    password.length >= 8 &&
    password.length <= 72 &&
    Number.isInteger(experience) &&
    experience >= 0 &&
    experience <= 80;

  if (!valid) redirect("/workers?error=invalid");

  // KRITIČNO: admin klijent se sme upotrebiti tek posle ove provere.
  await requireManager();

  const admin = createAdminClient();
  const { data: created, error } = await admin.auth.admin.createUser({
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

  // Profil pravi trigger; upiši iskustvo ako je uneto.
  if (experience > 0 && created?.user?.id) {
    await admin
      .from("profiles")
      .update({ experience })
      .eq("id", created.user.id);
  }

  revalidatePath("/workers");
  redirect("/workers?created=1");
}

function safeWorkersBack(raw: string): string {
  return raw.startsWith("/workers") ? raw : "/workers";
}

export async function setExperience(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const experience = Number(formData.get("experience") ?? 0);
  const back = safeWorkersBack(String(formData.get("back") ?? "/workers"));
  const sep = back.includes("?") ? "&" : "?";

  if (
    !UUID_RE.test(id) ||
    !Number.isInteger(experience) ||
    experience < 0 ||
    experience > 80
  ) {
    redirect(`${back}${sep}error=invalid`);
  }

  await requireManager();

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ experience })
    .eq("id", id);

  if (error) redirect(`${back}${sep}error=save`);

  revalidatePath("/workers");
  revalidatePath("/dashboard");
  redirect(`${back}${sep}saved=1`);
}

export async function toggleWorkerActive(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const activate = String(formData.get("activate") ?? "") === "true";
  const back = safeWorkersBack(String(formData.get("back") ?? "/workers"));
  const sep = back.includes("?") ? "&" : "?";

  if (!UUID_RE.test(id)) redirect(`${back}${sep}error=invalid`);

  const managerId = await requireManager();

  // Menadžer ne može da deaktivira sam sebe (zaključao bi ceo sistem).
  if (id === managerId) redirect(`${back}${sep}error=self`);

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: activate })
    .eq("id", id);

  if (error) redirect(`${back}${sep}error=save`);

  revalidatePath("/workers");
  redirect(back);
}
