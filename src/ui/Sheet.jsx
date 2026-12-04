import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

// Bottom sheet dialog with focus trap and Escape to close.
export default function Sheet({ title, onClose: close, children, labelledBy = "sheet-title" }) {
  const ref = useRef(null);
  // Slide away before unmounting.
  const [closing, setClosing] = useState(false);
  const onClose = () => { if (closing) return; setClosing(true); setTimeout(close, 200); };
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.querySelector("button, a, input")?.focus();
    const keys = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const els = [...ref.current.querySelectorAll("button:not(:disabled), a[href], input")];
      if (!els.length) return;
      if (e.shiftKey && document.activeElement === els[0]) { e.preventDefault(); els.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === els.at(-1)) { e.preventDefault(); els[0].focus(); }
    };
    document.addEventListener("keydown", keys);
    return () => { document.removeEventListener("keydown", keys); previous?.focus?.(); };
  }, []);
  // Sheets sit above page text, which WebGL cannot sample, so they use the CSS blur material.
  return (
    <div className={`sheet-backdrop ${closing ? "closing" : ""}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <div ref={ref} className="sheet-inner">
          <button className="icon-button sheet-close" aria-label="Close" onClick={onClose}><X size={20} /></button>
          <h2 id={labelledBy}>{title}</h2>
          {children}
        </div>
      </div>
    </div>
  );
}
