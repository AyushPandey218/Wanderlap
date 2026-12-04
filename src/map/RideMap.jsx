import { useEffect, useRef, useState } from "react";
import maplibregl from "./maplibre.js";
import "maplibre-gl/dist/maplibre-gl.css";
import { STYLE_URL, navStyle } from "./style.js";
import { routePosition } from "../ride/ride.js";
import { headingAt } from "../ride/navigation.js";
import { useGlassHost } from "../glass/Glass.jsx";
import { MapGlassLayer } from "../glass/MapGlassLayer.js";

const ll = ([lat, lng]) => [lng, lat];
const line = (pts) => ({ type: "Feature", geometry: { type: "LineString", coordinates: pts.map(ll) }, properties: {} });
// Ridden part dims, the rest stays bright: one paint change, no re-tiling.
function progressGradient(f) {
  const at = Math.min(0.9999, Math.max(0.0001, f));
  return ["step", ["line-progress"], "#35507a", at, "#a8dcff"];
}
function lerpAngle(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
}

// Tesla-style follow camera: rider fixed low-centre, map rotates heading-up, tilted.
// Map resets during the last ride, for Profile → App (helps tell whether a phone struggles).
export const MAP_RESETS_KEY = "wanderlap-map-resets";
function noteReset(count, lite) {
  try { localStorage.setItem(MAP_RESETS_KEY, JSON.stringify({ count, lite, at: Date.now() })); } catch {}
}

export default function RideMap({ route, meters, following, onFollowChange, buildings, glassEffect = false, padding, landmarks = [], nearAt = null }) {
  const box = useRef(null);
  const map = useRef(null);
  const puck = useRef(null);
  const target = useRef(meters);
  const view = useRef({ meters, bearing: null });
  const follow = useRef(following);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [gen, setGen] = useState(0); // bumped to rebuild the map after a lost GPU context
  const resets = useRef(0);
  const [lite, setLite] = useState(false); // after repeated GPU resets: no 3D buildings, no map glass
  const [liteNote, setLiteNote] = useState(false);
  target.current = meters;
  follow.current = following;
  useEffect(() => noteReset(0, false), [route.id]);

  const glass = useGlassHost();
  const glassRef = useRef(glass);
  glassRef.current = glass;

  useEffect(() => {
    let m, raf, cancelled = false;
    const v0 = { glass: false };
    setReady(false);
    fetch(STYLE_URL)
      .then((res) => res.json())
      .then((json) => { if (!cancelled) create(navStyle(null, json, { buildings: buildings && !lite })); })
      .catch(() => { if (!cancelled) setOffline(true); });
    function create(style) {
    m = new maplibregl.Map({
      container: box.current,
      style,
      center: ll(route.points[0]),
      zoom: 16.8,
      pitch: 62,
      bearing: headingAt(route.points, 0),
      maxPitch: 75,
      attributionControl: false,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 1.25),
      maxTileCacheSize: 50,
      canvasContextAttributes: { antialias: false, preserveDrawingBuffer: false },
      fadeDuration: 0,
    });
    map.current = m;
    m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Routing © FOSSGIS / OSM" }), "bottom-right");
    box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    m.on("error", (e) => { if (String(e?.error?.message || "").match(/fetch|network|Failed/i)) setOffline(true); });
    m.on("dragstart", () => onFollowChange(false));
    // Android can drop the GPU context under memory pressure: give it a moment to
    // come back, otherwise rebuild the map (the rider's position lives outside it).
    let lostTimer;
    m.on("webglcontextlost", () => {
      document.documentElement.classList.remove("map-glass");
      resets.current++;
      noteReset(resets.current, true);
      // First reset already switches to the light map (no 3D buildings, no glass).
      if (!lite) { setLite(true); setLiteNote(true); setTimeout(() => setLiteNote(false), 6000); }
      lostTimer = setTimeout(() => setGen((g) => g + 1), 1200);
    });
    m.on("webglcontextrestored", () => {
      clearTimeout(lostTimer);
      setGen((g) => g + 1);
    });
    m.once("remove", () => clearTimeout(lostTimer));
    m.on("load", () => {
      m.addSource("route", { type: "geojson", data: line(route.points), lineMetrics: true });
      // Route sits above every road, under the 3D buildings and labels.
      const ids = m.getStyle().layers.map((l) => l.id);
      const before = ids.includes("buildings-3d") ? "buildings-3d" : undefined;
      m.addLayer({ id: "route-glow", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#5ab0ff", "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 12, 14, 18, 60], "line-opacity": 0.35, "line-blur": 10 } }, before);
      m.addLayer({ id: "route-line", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-gradient": progressGradient(0), "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 12, 5, 18, 22] } }, before);
      const el = document.createElement("div");
      el.className = "rider-puck";
      el.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><path d="M20 9 L28 29 L20 24.5 L12 29 Z"/></svg>';
      puck.current = new maplibregl.Marker({ element: el, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat(ll(route.points[0])).addTo(m);
      // Keep the credits collapsed to the (i) button so they never cover the road chip.
      box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      // Glass is drawn by the map itself, on top of every map layer.
      // Off by default: an extra full-screen pass every frame, too heavy for many phones.
      if (glassEffect && glassRef.current && !lite) {
        v0.glass = true;
        m.addLayer(new MapGlassLayer(glassRef.current));
        document.documentElement.classList.add("map-glass");
      }
      setReady(true);
    });
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      // ~30 fps camera: half the GPU work of 60 fps, still smooth at riding speed.
      const v = view.current;
      if (v.lastTick && now - v.lastTick < 31) return;
      v.lastTick = now;
      if (!m.loaded() && !m.isStyleLoaded()) return;
      v.meters += (target.current - v.meters) * 0.22;
      const { position } = routePosition(route.points, v.meters);
      const heading = headingAt(route.points, v.meters);
      v.bearing = v.bearing === null ? heading : lerpAngle(v.bearing, heading, 0.15);
      puck.current?.setLngLat(ll(position)).setRotation(v.bearing);
      if (m.getLayer("route-line") && (v.lastTrail === undefined || Math.abs(v.lastTrail - v.meters) > 3)) {
        m.setPaintProperty("route-line", "line-gradient", progressGradient(v.meters / route.length));
        v.lastTrail = v.meters;
      }
      // Only move the camera when something changed: a still rider means an idle GPU.
      const moved = !v.cam || Math.abs(v.cam.m - v.meters) > 0.05 || Math.abs(v.cam.b - v.bearing) > 0.05 || v.cam.f !== follow.current;
      if (follow.current && moved && !m.isMoving()) m.jumpTo({ center: ll(position), bearing: v.bearing, pitch: 62, zoom: 17.2, padding });
      if (moved) v.cam = { m: v.meters, b: v.bearing, f: follow.current };
      // Glass only: keep it in step with panel changes while the camera is still.
      if (v0.glass) {
        v.mountedAt ??= now;
        if (now - v.mountedAt < 1200 || !v.lastPaint || now - v.lastPaint > 250) { m.triggerRepaint(); v.lastPaint = now; }
      }
    };
    raf = requestAnimationFrame(tick);
    }
    return () => { cancelled = true; cancelAnimationFrame(raf); document.documentElement.classList.remove("map-glass"); m?.remove(); };
  }, [route.id, gen, lite, glassEffect]);

  // Landmark pins: small glowing dots with the name, highlighted when the rider is close.
  const pins = useRef([]);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    pins.current = landmarks.map((l) => {
      const el = document.createElement("div");
      el.className = "landmark-pin";
      el.dataset.at = l.at;
      const label = document.createElement("span");
      label.textContent = l.name;
      el.append(document.createElement("i"), label);
      return new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(ll(l.pos)).addTo(m);
    });
    return () => { pins.current.forEach((p) => p.remove()); pins.current = []; };
  }, [landmarks, ready, gen]);
  useEffect(() => {
    pins.current.forEach((p) => p.getElement().classList.toggle("near", Number(p.getElement().dataset.at) === nearAt));
  }, [nearAt, landmarks, ready, gen]);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m.getLayer("buildings-3d")) return;
    m.setLayoutProperty("buildings-3d", "visibility", buildings && !lite ? "visible" : "none");
  }, [buildings, ready, gen]);

  // Overview: flat, north-up, whole route in view.
  useEffect(() => {
    const m = map.current;
    if (!ready || following) return;
    const b = new maplibregl.LngLatBounds();
    route.points.forEach((p) => b.extend(ll(p)));
    m.fitBounds(b, { padding: { top: padding.top + 20, bottom: padding.bottom + 20, left: 40, right: 40 }, pitch: 0, bearing: 0, duration: 900, absolutePadding: true });
  }, [following, ready, gen]);

  return (
    <div className="ride-map">
      <div ref={box} className="ride-map-canvas" />
      {offline && <p className="map-offline">Map tiles need an internet connection. Your ride still counts.</p>}
      {liteNote && <p className="map-lite" role="status">Switched to a lighter map to keep it smooth.</p>}
    </div>
  );
}
