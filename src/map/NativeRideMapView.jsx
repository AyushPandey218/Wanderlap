import { useEffect, useRef, useState } from "react";
import { NativeRideMap, loadStyleJson } from "./nativeMap.js";
import { navStyle } from "./style.js";
import { MAP_RESETS_KEY } from "./RideMap.jsx";

// The ride map drawn natively behind the page (Android). Same props as RideMap.
// Calls onFail() if the native map can't start, so the ride screen can fall back to the web map.
export default function NativeRideMapView({ route, meters, following, buildings, padding, landmarks = [], nearAt = null, hidePuck = false, onFail }) {
  const [open, setOpen] = useState(false);
  const failed = useRef(false);
  const fail = (why) => {
    if (failed.current) return;
    failed.current = true;
    console.warn("Native ride map failed, using the web map:", why);
    onFail?.();
  };

  useEffect(() => {
    let alive = true, subs = [];
    const readyRef = { current: false };
    document.documentElement.classList.add("native-map");
    try { localStorage.removeItem(MAP_RESETS_KEY); } catch {}
    (async () => {
      try {
        const json = await loadStyleJson();
        if (!alive) return;
        subs.push(await NativeRideMap.addListener("error", (e) => { if (!readyRef.current) fail(e?.message); }));
        subs.push(await NativeRideMap.addListener("ready", () => { readyRef.current = true; }));
        await NativeRideMap.open({
          style: JSON.stringify(navStyle(null, json, { buildings: true })),
          points: route.points,
          meters,
          padding,
          buildings,
          hidePuck,
        });
        if (alive) setOpen(true);
        // No map after 15 s (e.g. the style couldn't load): fall back to the web map.
        setTimeout(() => { if (alive && !readyRef.current) fail("timeout"); }, 15000);
      } catch (e) {
        if (alive) fail(e?.message || e);
      }
    })();
    return () => {
      alive = false;
      subs.forEach((s) => s.remove());
      document.documentElement.classList.remove("native-map");
      NativeRideMap.close().catch(() => {});
    };
  }, [route.id]);

  useEffect(() => { if (open) NativeRideMap.update({ meters }).catch(() => {}); }, [open, Math.round(meters * 2)]);
  useEffect(() => { if (open) NativeRideMap.update({ follow: following }).catch(() => {}); }, [open, following]);
  useEffect(() => { if (open) NativeRideMap.update({ hidePuck }).catch(() => {}); }, [open, hidePuck]);
  useEffect(() => { if (open) NativeRideMap.setBuildings({ on: buildings }).catch(() => {}); }, [open, buildings]);
  useEffect(() => {
    if (!open) return;
    NativeRideMap.setLandmarks({
      landmarks: landmarks.map((l) => ({ name: l.name, lat: l.pos[0], lng: l.pos[1], at: l.at })),
      nearAt,
    }).catch(() => {});
  }, [open, landmarks, nearAt]);

  // The map itself is a native view behind the page; only the credits live here.
  return <p className="map-credit native" aria-label="Map data credits">© OpenStreetMap · OpenFreeMap</p>;
}
