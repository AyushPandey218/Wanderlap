// Wanderlap mark: the W of the name drawn as a ridden route — start ring, glowing finish.
// Also rendered to the Android icon and splash (scripts/make-android-assets.py).
export const ROUTE_W = "M16 30 L32 70 L50 42 L68 70 L84 30";

export default function Logo({ size = 96, animate = false, className = "" }) {
  return (
    <svg className={`logo ${animate ? "logo-animate" : ""} ${className}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ overflow: "visible" }}>
      {animate && <path className="logo-guide" d={ROUTE_W} pathLength="100" fill="none" stroke="#5ab0ff" strokeOpacity="0.12" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />}
      <path className="logo-glow" d={ROUTE_W} pathLength="100" fill="none" stroke="#5ab0ff" strokeOpacity="0.35" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
      <path className="logo-route" d={ROUTE_W} pathLength="100" fill="none" stroke="#bfe6ff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      {animate && <path className="logo-head" d={ROUTE_W} pathLength="100" fill="none" stroke="#ffffff" strokeWidth="13" strokeLinecap="round" />}
      <circle className="logo-start" cx="16" cy="30" r="5.5" fill="#070c18" stroke="#9fd8ff" strokeWidth="3" />
      <circle className="logo-burst" cx="84" cy="30" r="13" fill="#9fd8ff" fillOpacity="0.4" />
      <circle className="logo-end" cx="84" cy="30" r="6.5" fill="#eef8ff" />
    </svg>
  );
}
