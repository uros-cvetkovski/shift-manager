import type { SupabaseClient } from "@supabase/supabase-js";

export type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
};

/** Najnovijih 15 obaveštenja + broj nepročitanih za ulogovanog korisnika. */
export async function getNotifications(
  supabase: SupabaseClient
): Promise<{ items: NotificationRow[]; unread: number }> {
  const [listRes, countRes] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, title, body, link, is_read, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("is_read", false),
  ]);

  return {
    items: (listRes.data ?? []) as NotificationRow[],
    unread: countRes.count ?? 0,
  };
}
