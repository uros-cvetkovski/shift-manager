import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addDays, startOfWeek, toISODate } from "@/lib/dates";

export default async function DashboardPage() {
  const supabase = await createClient();

  const weekStart = toISODate(startOfWeek(new Date()));
  const weekEnd = toISODate(addDays(startOfWeek(new Date()), 6));

  const [shiftsRes, workersRes, pendingA, pendingS, pendingT] =
    await Promise.all([
      supabase
        .from("shifts")
        .select("id", { count: "exact", head: true })
        .eq("status", "active")
        .gte("date", weekStart)
        .lte("date", weekEnd),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "worker")
        .eq("is_active", true),
      supabase
        .from("shift_assignments")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabase
        .from("swap_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
      supabase
        .from("time_off_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending"),
    ]);

  const pendingTotal =
    (pendingA.count ?? 0) + (pendingS.count ?? 0) + (pendingT.count ?? 0);

  const sections = [
    {
      href: "/shifts",
      emoji: "📅",
      title: "Smene",
      desc: "Kreiranje i pregled smena po sedmicama",
      stat: `${shiftsRes.count ?? 0} ove sedmice`,
    },
    {
      href: "/workers",
      emoji: "🛟",
      title: "Radnici",
      desc: "Nalozi spasilaca i njihovi statusi",
      stat: `${workersRes.count ?? 0} aktivnih`,
    },
    {
      href: "/approvals",
      emoji: "✅",
      title: "Odobrenja",
      desc: "Prijave na smene, zamene i slobodni dani",
      stat: pendingTotal > 0 ? `${pendingTotal} čeka` : "sve rešeno",
      highlight: pendingTotal > 0,
    },
    {
      href: "/reports",
      emoji: "📊",
      title: "Izveštaji",
      desc: "Radni sati po radniku i periodu, export",
      stat: null,
    },
  ];

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900">Početna</h1>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {sections.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="rounded-2xl border border-zinc-200 bg-white p-5 transition-shadow hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className="text-2xl">{s.emoji}</span>
              {s.stat && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    s.highlight
                      ? "bg-amber-100 text-amber-700"
                      : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  {s.stat}
                </span>
              )}
            </div>
            <h2 className="mt-2 font-semibold text-zinc-900">{s.title}</h2>
            <p className="mt-1 text-sm text-zinc-500">{s.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
