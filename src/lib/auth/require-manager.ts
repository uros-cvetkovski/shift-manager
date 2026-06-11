import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Prekida zahtev ako pozivalac nije aktivan menadžer.
 * Vraća id menadžera. Koristi se na početku svake menadžerske
 * server akcije — odbrana nezavisna od RLS-a u bazi.
 */
export async function requireManager(): Promise<string> {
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
