import { useEffect, useState } from "react";
import { Download, ShieldAlert, ExternalLink } from "lucide-react";
import Sheet from "./Sheet.jsx";
import { APP_VERSION } from "../config.js";
import { canSelfUpdate, installAllowed, openInstallSettings, downloadAndInstall, skipVersion } from "../lib/updates.js";

// Release notes are Markdown; show headings, bullets and paragraphs as plain text blocks.
function Notes({ text }) {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 14);
  if (!lines.length) return null;
  return (
    <div className="update-notes">
      {lines.map((l, i) => {
        const clean = l.replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
        if (/^#{1,6}\s/.test(clean)) return <b key={i}>{clean.replace(/^#+\s*/, "")}</b>;
        if (/^[-*•]\s/.test(clean)) return <p key={i} className="bullet">{clean.replace(/^[-*•]\s*/, "")}</p>;
        return <p key={i}>{clean}</p>;
      })}
    </div>
  );
}

export default function UpdateSheet({ info, onClose }) {
  const [state, setState] = useState("idle"); // idle | permission | downloading | installing | error
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState("");
  const mb = info.apk ? (info.apk.size / 1048576).toFixed(1) : null;
  const native = canSelfUpdate() && info.apk;

  // Coming back from Android's "Install unknown apps" screen: continue if it was allowed.
  useEffect(() => {
    if (state !== "permission") return;
    const back = async () => { if (!document.hidden && (await installAllowed())) start(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [state]);

  async function start() {
    setError("");
    if (!(await installAllowed())) { setState("permission"); return; }
    setState("downloading");
    try {
      await downloadAndInstall(info, (p) => { setPercent(p); if (p >= 100) setState("installing"); });
      setState("installing");
    } catch (e) {
      setError(e?.message || "The download didn’t finish.");
      setState("error");
    }
  }

  return (
    <Sheet title="Update available" onClose={onClose} labelledBy="update-title">
      <p className="update-version"><span>{APP_VERSION}</span> → <b>{info.version}</b>{mb && <span className="muted"> · {mb} MB</span>}</p>
      <Notes text={info.notes} />

      {state === "permission" && (
        <div className="update-permission">
          <ShieldAlert size={20} aria-hidden="true" />
          <p>Android needs your OK for Wanderlap to install its own updates. Turn on <b>Allow from this source</b>, then come back.</p>
        </div>
      )}
      {(state === "downloading" || state === "installing") && (
        <div className="update-progress" role="progressbar" aria-label="Downloading update" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <div className="bar"><span style={{ width: `${percent}%` }} /></div>
          <span className="muted small">{state === "installing" ? "Opening the installer… tap Update when Android asks." : `Downloading… ${percent}%`}</span>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="sheet-actions">
        {native ? (
          state === "permission" ? (
            <button className="primary" onClick={() => openInstallSettings()}>Open settings</button>
          ) : (
            <button className="primary" onClick={start} disabled={state === "downloading" || state === "installing"}>
              <Download size={18} aria-hidden="true" /> {state === "error" ? "Try again" : state === "installing" ? "Installing…" : "Update now"}
            </button>
          )
        ) : (
          <a className="primary" href={info.page} target="_blank" rel="noreferrer"><ExternalLink size={18} aria-hidden="true" /> Open release page</a>
        )}
        {state !== "downloading" && state !== "installing" && (
          <button className="secondary" onClick={() => { skipVersion(info.version); onClose(); }}>Skip this version</button>
        )}
      </div>
      <p className="fine">Your journey and rides stay as they are. Updates come from the Wanderlap releases on GitHub.</p>
    </Sheet>
  );
}
