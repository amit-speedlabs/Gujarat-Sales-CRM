"use client";

import { useEffect } from "react";

/** Registers /sw.js in production so the CRM can be installed on a phone's home screen. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
