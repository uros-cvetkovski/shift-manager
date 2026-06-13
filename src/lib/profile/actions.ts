"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function changePassword(formData: FormData) {
  const current = String(formData.get("current_password") ?? "");
  const next = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");

  if (next.length < 8 || next.length > 72) {
    redirect("/profile?error=weak");
  }
  if (next !== confirm) {
    redirect("/profile?error=mismatch");
  }
  if (next === current) {
    redirect("/profile?error=same");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  // Provera trenutne lozinke (re-autentikacija) — sprečava promenu sa
  // tuđe otključane sesije bez poznavanja stare lozinke.
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: current,
  });
  if (signInError) {
    redirect("/profile?error=current");
  }

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    redirect("/profile?error=save");
  }

  redirect("/profile?changed=1");
}
