import { useEffect, useRef, useState } from "react";
import maplibregl from "./maplibre.js";
import { STYLE_URL, navStyle } from "./style.js";

const ll = ([lat, lng]) => [lng, lat];
let styleCache;
export function loadStyle() {
  styleCache ||= fetch(STYLE_URL).then((r) => r.json()).then((j) => navStyle(null, j, { buildings: false }));
  styleCache.catch(() => (styleCache = null));
  return styleCache;
}

// A still map: one route line with start/finish dots, or a chain of journey stops.
export default function MiniMap({ points, stops, className = "", label, world = false, tilt = false }) {
  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let m, cancelled = false;
    loadStyle()
      .then((style) => {
        if (cancelled) return;
        m = new maplibregl.Map({
          container: box.current, style, interactive: world, attributionControl: false,
          center: [0, 20], zoom: 1, pixelRatio: Math.min(window.devicePixelRatio || 1, 2), fadeDuration: 0,
          dragRotate: false, pitchWithRotate: false, touchPitch: false,
        });
        m.on("load", () => {
          const coords = (points || stops || []).map(ll);
          if (!coords.length) return;
          const glow = { "line-color": "#5ab0ff", "line-width": world ? 6 : 12, "line-opacity": 0.22, "line-blur": 4 };
          m.addSource("l", { type: "geojson", data: { type: "Feature", geometry: { type: "LineString", coordinates: coords }, properties: {} } });
          m.addLayer({ id: "g", type: "line", source: "l", paint: glow, layout: { "line-cap": "round", "line-join": "round" } });
          m.addLayer({ id: "l", type: "line", source: "l", paint: { "line-color": "#9fd8ff", "line-width": world ? 2 : 4 }, layout: { "line-cap": "round", "line-join": "round" } });
          const dots = world ? coords : [coords[0], coords.at(-1)];
          m.addSource("d", { type: "geojson", data: { type: "FeatureCollection", features: dots.map((c, i) => ({ type: "Feature", geometry: { type: "Point", coordinates: c }, properties: { last: i === dots.length - 1 ? 1 : 0 } })) } });
          m.addLayer({ id: "d", type: "circle", source: "d", paint: {
            "circle-radius": ["case", ["==", ["get", "last"], 1], world ? 6 : 7, world ? 3.5 : 6],
            "circle-color": ["case", ["==", ["get", "last"], 1], "#eaf6ff", "#07101e"],
            "circle-stroke-color": "#9fd8ff", "circle-stroke-width": world ? 1.5 : 3 } });
          const b = new maplibregl.LngLatBounds();
          coords.forEach((c) => b.extend(c));
          if (world && coords.length < 2) m.jumpTo({ center: coords[0], zoom: 2.2 });
          else m.fitBounds(b, { padding: world ? 40 : tilt ? { top: 28, bottom: 175, left: 36, right: 36 } : 28, duration: 0, maxZoom: world ? 4 : 16, ...(tilt ? { pitch: 45, bearing: -12 } : {}) });
        });
        m.on("error", () => {});
      })
      .catch(() => !cancelled && setFailed(true));
    return () => { cancelled = true; m?.remove(); };
  }, [JSON.stringify(points?.[0]), points?.length, stops?.length]);
  return (
    <div className={`mini-map ${className}`} role="img" aria-label={label}>
      <div ref={box} className="mini-map-canvas" />
      {failed && <span className="mini-map-offline">Map needs internet</span>}
    </div>
  );
}
