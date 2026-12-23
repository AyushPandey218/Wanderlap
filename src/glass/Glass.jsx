import { createContext, createElement, useContext, useEffect, useRef, useState } from "react";
import { GlassRenderer, GlassRegistry, glassSupported } from "./GlassRenderer.js";

const GlassContext = createContext(null);

// Page screens: one full-screen WebGL canvas draws every glass panel over a slow
// backdrop, above it sit the app's text and controls. `paused` (the ride screen)
// shuts that canvas down completely; the map then draws the panels itself
// (MapGlassLayer), so only one WebGL context is alive while riding.
export function GlassProvider({ paused = false, children }) {
  const canvas = useRef(null);
  const registry = useRef(null);
  registry.current ||= new GlassRegistry();
  const [failed, setFailed] = useState(() => !glassSupported()); // once: each check opens a WebGL context
  useEffect(() => {
    if (failed || paused) return;
    let r;
    try {
      r = new GlassRenderer(canvas.current, registry.current);
    } catch (e) {
      console.warn("Glass fell back to CSS:", e);
      setFailed(true);
      return;
    }
    const lost = (e) => { e.preventDefault(); setFailed(true); };
    const el = canvas.current;
    el.addEventListener("webglcontextlost", lost);
    return () => { el.removeEventListener("webglcontextlost", lost); r.destroy(); };
  }, [failed, paused]);
  useEffect(() => {
    document.documentElement.classList.toggle("glass-css", failed);
  }, [failed]);
  return (
    <GlassContext.Provider value={{ registry: registry.current, failed }}>
      {!failed && !paused && <canvas ref={canvas} className="glass-canvas" aria-hidden="true" />}
      {children}
    </GlassContext.Provider>
  );
}

// The panel registry, for a map that draws the glass itself (see MapGlassLayer).
export function useGlassHost() {
  const ctx = useContext(GlassContext);
  return ctx && !ctx.failed ? ctx.registry : null;
}

// <Glass as="section" tint={0.3} refraction={14}> — a panel the renderer draws behind.
export function Glass({ as = "div", tint, refraction, highlight, radius, z, className = "", children, ...rest }) {
  const ref = useRef(null);
  const ctx = useContext(GlassContext);
  useEffect(() => {
    if (!ctx || ctx.failed || !ref.current) return;
    return ctx.registry.add({ el: ref.current, tint, refraction, highlight, radius, z });
  }, [ctx?.failed, tint, refraction, highlight, radius, z]);
  return createElement(as, { ref, className: `glass ${className}`, ...rest }, children);
}
