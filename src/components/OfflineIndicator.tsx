"use client";

import { useEffect, useState } from "react";

/**
 * Diskretan banner koji se pojavi kad uređaj izgubi mrežu i nestane kad se
 * veza vrati. Oslanja se na browser-ove "online"/"offline" događaje.
 */
export default function OfflineIndicator() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    // Inicijalno stanje čitamo tek na klijentu (izbegava hydration mismatch).
    setOffline(!navigator.onLine);

    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
    >
      <div className="flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800 shadow-sm">
        <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
        Nema internet veze — radiš oflajn
      </div>
    </div>
  );
}
