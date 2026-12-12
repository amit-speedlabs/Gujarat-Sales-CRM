"use client";

import { useRef, useState } from "react";
import { checkOutActivity } from "@/server/activity-actions";

export function CheckOutButton({ activityId }: { activityId: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const submit = () => {
    setBusy(true);
    const go = (lat?: number, lng?: number) => {
      const f = ref.current!;
      (f.elements.namedItem("lat") as HTMLInputElement).value = lat?.toString() ?? "";
      (f.elements.namedItem("lng") as HTMLInputElement).value = lng?.toString() ?? "";
      f.requestSubmit();
    };
    if (!navigator.geolocation) return go();
    navigator.geolocation.getCurrentPosition((p) => go(p.coords.latitude, p.coords.longitude), () => go(), { timeout: 10000 });
  };
  return (
    <form ref={ref} action={checkOutActivity}>
      <input type="hidden" name="id" value={activityId} />
      <input type="hidden" name="lat" />
      <input type="hidden" name="lng" />
      <button type="button" onClick={submit} className="btn-secondary" disabled={busy}>{busy ? "Checking out…" : "Check out"}</button>
    </form>
  );
}
