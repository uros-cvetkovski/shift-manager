import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import WorkerNav from "@/components/WorkerNav";

export default async function WorkerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, is_active")
    .eq("id", user.id)
    .single();

  // Deaktiviran nalog ide na "/" koja radi odjavu.
  if (!profile || !profile.is_active) redirect("/");

  // Menadžer ima svoj deo aplikacije.
  if (profile.role === "manager") redirect("/dashboard");

  return (
    <div className="flex flex-1 flex-col bg-slate-950">
      <WorkerNav name={profile.full_name} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}
