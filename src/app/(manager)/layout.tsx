import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ManagerNav from "@/components/ManagerNav";
import { getNotifications } from "@/lib/notifications/get";

export default async function ManagerLayout({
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
    .select("full_name, email, role, is_active")
    .eq("id", user.id)
    .single();

  // Deaktiviran nalog ide na "/" koja radi odjavu.
  if (!profile || !profile.is_active) redirect("/");

  // Radnik nema pristup menadžerskom delu.
  if (profile.role !== "manager") redirect("/my-schedule");

  const { items, unread } = await getNotifications(supabase);

  return (
    <div className="flex flex-1 flex-col bg-zinc-50">
      <ManagerNav
        name={profile.full_name}
        email={profile.email}
        role={profile.role}
        notifications={items}
        unread={unread}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}
