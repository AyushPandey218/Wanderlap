// Bridge to the native ride map (android/.../NativeRideMapPlugin.java).
import { Capacitor, registerPlugin } from "@capacitor/core";
import { STYLE_URL } from "./style.js";

export const NativeRideMap = registerPlugin("NativeRideMap");
export const nativeMapAvailable = () => Capacitor.getPlatform() === "android";

// The map style JSON, cached so a ride can start without a connection.
const STYLE_KEY = "wanderlap-style-dark";
export async function loadStyleJson() {
  try {
    const res = await fetch(STYLE_URL);
    if (!res.ok) throw new Error(String(res.status));
    const json = await res.json();
    try { localStorage.setItem(STYLE_KEY, JSON.stringify(json)); } catch {}
    return json;
  } catch (e) {
    const cached = localStorage.getItem(STYLE_KEY);
    if (cached) return JSON.parse(cached);
    throw e;
  }
}

// Route bounds padded by ~1 km, for the offline download.
export function routeBounds(points, pad = 0.01) {
  let s = 90, w = 180, n = -90, e = -180;
  for (const [la, lo] of points) { s = Math.min(s, la); n = Math.max(n, la); w = Math.min(w, lo); e = Math.max(e, lo); }
  return { south: s - pad, west: w - pad, north: n + pad, east: e + pad };
}

// Download today's route area in the background so the ride works without the network.
export async function prefetchRoute(route) {
  if (!nativeMapAvailable() || !route?.points?.length) return;
  await loadStyleJson().catch(() => {}); // also caches the style
  return NativeRideMap.prefetch({ styleUrl: STYLE_URL, name: route.id, ...routeBounds(route.points) });
}
