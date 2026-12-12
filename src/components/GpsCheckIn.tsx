"use client";

import { useState } from "react";
import { Icon } from "./Icon";

/** "Check in here" button: captures the device location and hands it to the form as hidden inputs. */
export function GpsCheckIn({ hint = "Capture your location when you arrive at the school." }: { hint?: string }) {
  const [geo, setGeo] = useState<{ lat: number; lng: number; acc: number; at: string } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const checkIn = () => {
    if (!navigator.geolocation) return setGeoError("This device does not support location.");
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), at: new Date().toISOString() });
        setLocating(false);
      },
      (e) => {
        setGeoError(e.code === 1 ? "Location permission was denied. Allow location access to check in." : "Could not get your location. Try again outdoors.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      {geo && (
        <>
          <input type="hidden" name="checkInLat" value={geo.lat} />
          <input type="hidden" name="checkInLng" value={geo.lng} />
          <input type="hidden" name="checkInAcc" value={geo.acc} />
          <input type="hidden" name="checkInAt" value={geo.at} />
        </>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm">
          <div className="font-medium">GPS check-in</div>
          {geo ? (
            <div className="text-xs text-emerald-700">
              Checked in at {new Date(geo.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · {geo.lat.toFixed(5)}, {geo.lng.toFixed(5)} (±{geo.acc} m)
            </div>
          ) : (
            <div className="text-xs text-slate-500">{hint}</div>
          )}
          {geoError && <div className="text-xs text-rose-600">{geoError}</div>}
        </div>
        <button type="button" onClick={checkIn} className={geo ? "btn-secondary" : "btn-primary"} disabled={locating}>
          <Icon name="map" /> {locating ? "Locating…" : geo ? "Refresh location" : "Check in here"}
        </button>
      </div>
    </div>
  );
}
