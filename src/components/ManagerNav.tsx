"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/auth/actions";
import { LifebuoyIcon } from "@/components/icons";

const ITEMS = [
  { href: "/dashboard", label: "Početna" },
  { href: "/shifts", label: "Istorija" },
  { href: "/workers", label: "Radnici" },
  { href: "/approvals", label: "Odobrenja" },
  { href: "/reports", label: "Izveštaji" },
];

export default function ManagerNav({ name }: { name: string }) {
  const pathname = usePathname();

  return (
    <header className="relative border-b border-zinc-200 bg-white print:hidden">
      {/* Institucionalni logo — u levom ćošku (na širokim ekranima) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="Tašmajdan"
        className="absolute left-6 top-3.5 hidden h-10 w-auto 2xl:block"
      />
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <span className="flex items-center gap-2 font-semibold text-zinc-900">
          <LifebuoyIcon className="h-5 w-5 text-zinc-900" />
          Smene
        </span>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-zinc-500 sm:inline">{name}</span>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100"
            >
              Odjavi se
            </button>
          </form>
        </div>
      </div>
      <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
        {ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-blue-600 text-white"
                  : "text-zinc-600 hover:bg-zinc-100"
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
