"use client";

import { useState } from "react";
import Link from "next/link";
import { logout } from "@/lib/auth/actions";
import { UserIcon } from "@/components/icons";

export default function ProfileMenu({
  name,
  email,
  role,
}: {
  name: string;
  email: string;
  role: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Profil"
        className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-300 bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
      >
        {/* Placeholder dok ne stigne prava ikonica profila */}
        <UserIcon className="h-5 w-5" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg">
            <div className="border-b border-zinc-100 px-4 py-3">
              <p className="font-medium text-zinc-900">{name}</p>
              <p className="truncate text-sm text-zinc-500">{email}</p>
              <span className="mt-1 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                {role === "manager" ? "Menadžer" : "Spasilac"}
              </span>
            </div>
            <Link
              href="/profile"
              onClick={() => setOpen(false)}
              className="block px-4 py-2.5 text-sm text-zinc-700 hover:bg-zinc-100"
            >
              Moj profil
            </Link>
            <form action={logout}>
              <button
                type="submit"
                className="block w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
              >
                Odjavi se
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
