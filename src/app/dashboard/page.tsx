import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/lib/auth/actions";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  // Radnik nema pristup menadžerskom delu.
  if (profile?.role !== "manager") redirect("/my-schedule");

  return (
    <div className="flex flex-1 flex-col bg-zinc-50">
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-4">
        <h1 className="text-lg font-semibold text-zinc-900">
          Dashboard — {profile.full_name}
        </h1>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100"
          >
            Odjavi se
          </button>
        </form>
      </header>
      <main className="flex flex-1 items-center justify-center p-6">
        <p className="text-zinc-500">
          Menadžerski dashboard — sadržaj stiže u Fazi 2. 🚧
        </p>
      </main>
    </div>
  );
}
