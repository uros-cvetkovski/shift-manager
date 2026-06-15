import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type Payload = { type: string; title: string; body?: string; link?: string };

/** Kreira obaveštenje za jednog korisnika (preko service_role klijenta). */
export async function notifyUser(userId: string, p: Payload) {
  const admin = createAdminClient();
  await admin.from("notifications").insert({
    user_id: userId,
    type: p.type,
    title: p.title,
    body: p.body ?? null,
    link: p.link ?? null,
  });
}

/** Kreira isto obaveštenje za više korisnika odjednom. */
export async function notifyUsers(userIds: string[], p: Payload) {
  if (userIds.length === 0) return;
  const admin = createAdminClient();
  const rows = userIds.map((uid) => ({
    user_id: uid,
    type: p.type,
    title: p.title,
    body: p.body ?? null,
    link: p.link ?? null,
  }));
  await admin.from("notifications").insert(rows);
}

/** Kreira obaveštenje za sve aktivne menadžere. */
export async function notifyManagers(p: Payload) {
  const admin = createAdminClient();
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("role", "manager")
    .eq("is_active", true);

  const rows = (data ?? []).map((m: { id: string }) => ({
    user_id: m.id,
    type: p.type,
    title: p.title,
    body: p.body ?? null,
    link: p.link ?? null,
  }));

  if (rows.length > 0) {
    await admin.from("notifications").insert(rows);
  }
}
