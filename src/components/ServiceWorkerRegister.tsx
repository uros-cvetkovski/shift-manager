"use client";

import { useEffect } from "react";

/**
 * Registruje service worker (/sw.js) za PWA/offline podršku.
 * Radi samo u produkciji — u dev-u bi se mešao sa Next HMR-om.
 * Ne renderuje ništa vidljivo.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.error("Registracija service worker-a nije uspela:", err);
      });
    };

    // Registruj posle load-a da ne usporava prvi prikaz stranice.
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);

  return null;
}
