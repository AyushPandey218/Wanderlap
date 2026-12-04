import { useState } from "react";
import { FileSpreadsheet as SheetIcon, ShieldCheck, Loader2 } from "lucide-react";
import { Glass } from "../glass/Glass.jsx";
import Logo from "../ui/Logo.jsx";
import { configured } from "../account/google.js";

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

// First screen after the intro: sign in with Google so the journey lives in the rider's own Google Sheet.
export default function Welcome({ onSignIn, onSkip }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = configured();
  async function go() {
    setBusy(true);
    setError("");
    try { await onSignIn(); } catch (e) { setError(e?.message?.includes("cancel") ? "" : e?.message || "Sign-in didn’t work. Try again."); }
    setBusy(false);
  }
  return (
    <div className="welcome" data-glass-alpha="">
      <div className="welcome-mark"><Logo size={86} /></div>
      <h1>Wanderlap</h1>
      <p className="welcome-tag">ONE LAP AT A TIME</p>
      <p className="welcome-copy">365 days. A new road somewhere in the world every day, ridden on your indoor bike.</p>

      <Glass className="card welcome-card" tint={0.3}>
        <div className="welcome-row"><SheetIcon size={20} aria-hidden="true" /><span>Your rides are saved to a <b>Google Sheet in your own Drive</b> — reinstall the app and everything comes back.</span></div>
        <div className="welcome-row"><ShieldCheck size={20} aria-hidden="true" /><span>Wanderlap can only see the one spreadsheet it creates. Nothing else in your Drive.</span></div>
      </Glass>

      <div className="welcome-actions">
        <button className="google-button" onClick={go} disabled={!ok || busy}>
          {busy ? <Loader2 size={20} className="spin" aria-hidden="true" /> : <GoogleG />}
          {busy ? "Signing in…" : "Continue with Google"}
        </button>
        {!ok && <p className="fine center">Google sign-in isn’t set up in this build yet.</p>}
        {error && <p className="error center" role="alert">{error}</p>}
        <button className="link quiet" onClick={onSkip}>Not now — keep my rides on this phone</button>
      </div>
    </div>
  );
}
