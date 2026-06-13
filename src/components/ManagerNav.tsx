"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import ProfileMenu from "@/components/ProfileMenu";
import NotificationsBell from "@/components/NotificationsBell";
import type { NotificationRow } from "@/lib/notifications/get";

const ITEMS = [
  { href: "/dashboard", label: "Početna" },
  { href: "/shifts", label: "Istorija" },
  { href: "/workers", label: "Radnici" },
  { href: "/approvals", label: "Odobrenja" },
  { href: "/reports", label: "Izveštaji" },
];

export default function ManagerNav({
  name,
  email,
  role,
  notifications,
  unread,
}: {
  name: string;
  email: string;
  role: string;
  notifications: NotificationRow[];
  unread: number;
}) {
  const pathname = usePathname();

  return (
    <header className="border-b border-zinc-200 bg-white print:hidden">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        {/* Logo + naziv aplikacije */}
        <div className="flex shrink-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Tašmajdan" className="h-8 w-auto" />
          <span className="h-6 w-px bg-zinc-200" />
          <span className="flex items-center gap-2 font-semibold text-blue-600">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="h-6 w-6" />
            Smene
          </span>
        </div>

        {/* Navigacija (skroluje na uskim ekranima) */}
        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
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

        {/* Obaveštenja + profil */}
        <div className="flex shrink-0 items-center gap-2">
          <NotificationsBell items={notifications} unread={unread} />
          <ProfileMenu name={name} email={email} role={role} />
        </div>
      </div>
    </header>
  );
}
