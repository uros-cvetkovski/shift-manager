// Admin klijent — koristi service_role ključ koji ZAOBILAZI RLS.
// "server-only" garantuje da se ovaj fajl nikad ne nađe u browser kodu.
// Sme da se poziva isključivo iz server akcija, i to tek nakon što je
// provereno da je ulogovani korisnik menadžer.
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY nije podešen u .env.local");
  }

  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
