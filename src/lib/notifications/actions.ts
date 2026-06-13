"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function markAllRead() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", user.id)
    .eq("is_read", false);

  revalidatePath("/", "layout");
}

export async function clearAll() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Brisanje svih svojih obaveštenja (server proverava korisnika,
  // pa admin klijent briše samo njegove redove).
  const admin = createAdminClient();
  await admin.from("notifications").delete().eq("user_id", user.id);

  revalidatePath("/", "layout");
}

export async function openNotification(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!UUID_RE.test(id)) redirect("/");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: n } = await supabase
    .from("notifications")
    .select("link")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("user_id", user.id);

  revalidatePath("/", "layout");

  // Bezbedno: preusmeravamo samo na interne putanje.
  const link = n?.link && n.link.startsWith("/") ? n.link : "/";
  redirect(link);
}
