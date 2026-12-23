import { useEffect, useRef, useState } from "react";
import { StreetScene } from "./StreetScene.js";

const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// The ride from street level. Calls onFail() when WebGL is missing or lost, so the ride screen can
// go back to the map.
export default function StreetView({ route, meters, speed, cadence, sky, strikes = 0, landmarks = [], padding, cinema = false, onFail }) {
  const canvas = useRef(null), scene = useRef(null);
  const [status, setStatus] = useState("loading"); // loading | ready | offline
  useEffect(() => {
    let s;
    try {
      s = scene.current = new StreetScene(canvas.current, { route, sky, meters, onStatus: setStatus });
    } catch (e) {
      console.warn("Street view unavailable:", e);
      onFail?.();
      return;
    }
    const lost = (e) => { e.preventDefault(); if (!s.gone) onFail?.(); };
    canvas.current.addEventListener("webglcontextlost", lost);
    const resized = new ResizeObserver(() => s.resize());
    resized.observe(canvas.current);
    return () => { resized.disconnect(); scene.current = null; s.destroy(); };
  }, [route.id]);

  useEffect(() => scene.current?.setRide({ meters, speed, cadence }), [meters, speed, cadence, route.id]);
  useEffect(() => scene.current?.setView({ cinema, padding }), [cinema, padding.top, padding.bottom, route.id]);
  useEffect(() => scene.current?.setSky(sky), [sky, route.id]);
  useEffect(() => scene.current?.setLandmarks(landmarks), [landmarks, route.id]);
  // No full-screen flashes for people who asked for less motion; the thunder still plays.
  useEffect(() => { if (strikes && !calm()) scene.current?.strike(); }, [strikes]);

  return (
    <div className="ride-map street-view">
      <canvas ref={canvas} className="ride-map-canvas" aria-label="Street view of the ride" role="img" />
      {status === "offline" && <p className="street-note" role="status">Offline: these buildings are made up. The road is your real route.</p>}
      <p className="map-credit">© OpenStreetMap · OpenMapTiles · OpenFreeMap</p>
    </div>
  );
}
