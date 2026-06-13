"use client";

import { useState } from "react";
import { BellIcon } from "@/components/icons";
import { markAllRead, clearAll, openNotification } from "@/lib/notifications/actions";
import type { NotificationRow } from "@/lib/notifications/get";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "upravo sad";
  if (min < 60) return `pre ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `pre ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `pre ${d} d`;
  const date = new Date(iso);
  return `${String(date.getDate()).padStart(2, "0")}.${String(
    date.getMonth() + 1
  ).padStart(2, "0")}.`;
}

export default function NotificationsBell({
  items,
  unread,
}: {
  items: NotificationRow[];
  unread: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Obaveštenja"
        className="relative flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
      >
        <BellIcon className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute right-0 z-20 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-lg">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5">
              <span className="font-medium text-zinc-900">Obaveštenja</span>
              <div className="flex items-center gap-3">
                {unread > 0 && (
                  <form action={markAllRead}>
                    <button
                      type="submit"
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Označi sve
                    </button>
                  </form>
                )}
                {items.length > 0 && (
                  <form action={clearAll}>
                    <button
                      type="submit"
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Obriši sve
                    </button>
                  </form>
                )}
              </div>
            </div>

            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-zinc-400">
                Nema obaveštenja.
              </p>
            ) : (
              <ul className="max-h-96 overflow-y-auto">
                {items.map((n) => (
                  <li key={n.id}>
                    <form action={openNotification}>
                      <input type="hidden" name="id" value={n.id} />
                      <button
                        type="submit"
                        className={`flex w-full flex-col gap-0.5 px-4 py-2.5 text-left hover:bg-zinc-50 ${
                          n.is_read ? "" : "bg-blue-50/50"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {!n.is_read && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-blue-500" />
                          )}
                          <span className="font-medium text-zinc-900">
                            {n.title}
                          </span>
                        </span>
                        {n.body && (
                          <span className="text-sm text-zinc-600">
                            {n.body}
                          </span>
                        )}
                        <span className="text-xs text-zinc-400">
                          {timeAgo(n.created_at)}
                        </span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
