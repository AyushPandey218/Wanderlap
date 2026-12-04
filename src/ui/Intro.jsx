import { useEffect, useState } from "react";
import Logo from "./Logo.jsx";

// Startup animation: the mark draws itself, the name rises in, then the intro
// dissolves into the app. Plays once per launch; tap to skip.
export default function Intro({ onReveal, onDone }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => { setLeaving(true); onReveal(); }, reduced ? 300 : 2250);
    const t2 = setTimeout(onDone, reduced ? 500 : 2850);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  function skip() {
    if (leaving) return;
    setLeaving(true);
    onReveal();
    setTimeout(onDone, 450);
  }
  return (
    <div className={`intro ${leaving ? "leaving" : ""}`} onClick={skip} role="presentation">
      <div className="intro-glow" />
      <div className="intro-mark">
        <Logo size={124} animate />
      </div>
      <div className="intro-name">
        <b>Wanderlap</b>
        <span>ONE LAP AT A TIME</span>
      </div>
    </div>
  );
}
