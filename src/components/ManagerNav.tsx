"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/auth/actions";

const ITEMS = [
  { href: "/dashboard", label: "Početna" },
  { href: "/shifts", label: "Smene" },
  { href: "/workers", label: "Radnici" },
  { href: "/approvals", label: "Odobrenja" },
  { href: "/reports", label: "Izveštaji" },
];

export default function ManagerNav({ name }: { name: string }) {
  const pathname = usePathname();

  return (
    <header className="border-b border-slate-800 bg-slate-900 print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <span className="font-semibold text-slate-100">🛟 Smene</span>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-400 sm:inline">{name}</span>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
            >
              Odjavi se
            </button>
          </form>
        </div>
      </div>
      <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
        {ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-red-600 text-white"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
