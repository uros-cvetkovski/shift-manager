import Link from "next/link";

const SECTIONS = [
  {
    href: "/shifts",
    emoji: "📅",
    title: "Smene",
    desc: "Kreiranje i pregled smena po sedmicama",
  },
  {
    href: "/workers",
    emoji: "🛟",
    title: "Radnici",
    desc: "Nalozi spasilaca i njihovi statusi",
  },
  {
    href: "/approvals",
    emoji: "✅",
    title: "Odobrenja",
    desc: "Prijave na smene, zamene i slobodni dani",
  },
  {
    href: "/reports",
    emoji: "📊",
    title: "Izveštaji",
    desc: "Radni sati po radniku i periodu, export",
  },
];

export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900">Početna</h1>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="rounded-2xl border border-zinc-200 bg-white p-5 transition-shadow hover:shadow-md"
          >
            <span className="text-2xl">{s.emoji}</span>
            <h2 className="mt-2 font-semibold text-zinc-900">{s.title}</h2>
            <p className="mt-1 text-sm text-zinc-500">{s.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
