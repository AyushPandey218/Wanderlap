import { useState } from "react";
import { Bluetooth, ChevronRight, ExternalLink, RefreshCw, LogOut, CloudOff, Loader2 } from "lucide-react";
import Avatar from "../ui/Avatar.jsx";
import { sheetUrl } from "../account/sheets.js";
import { configured } from "../account/google.js";
import { APP_VERSION } from "../config.js";
import { nativeMapAvailable } from "../map/nativeMap.js";
import { Glass } from "../glass/Glass.jsx";
import Sheet from "../ui/Sheet.jsx";
import Segmented from "../ui/Segmented.jsx";
import { SKIES } from "../journey/sky.js";
import { DAYS } from "../journey/stages.js";
import { reminderPermission } from "../lib/reminders.js";

function Toggle({ label, value, onChange }) {
  return (
    <label className="setting">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

function ago(ms) {
  if (!ms) return "not yet";
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(ms).toLocaleDateString();
}

function AccountCard({ account, sync, onSignIn, onSignOut, onSyncNow, onCheckUpdates }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!account) {
    return (
      <Glass as="section" className="card account-card" tint={0.3} aria-label="Google account">
        <Avatar account={null} size={48} />
        <div className="grow">
          <b>Not signed in</b>
          <span className="muted small">{configured() ? "Sign in to keep your rides in a Google Sheet." : "Google sign-in isn’t set up in this build."}</span>
          {error && <span className="error small">{error}</span>}
        </div>
        {configured() && (
          <button className="pill-button" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await onSignIn(); } catch (e) { setError(e?.message || "Sign-in failed"); } setBusy(false); }}>
            {busy ? "…" : "Sign in"}
          </button>
        )}
      </Glass>
    );
  }
  const status = sync.running ? "Syncing…" : sync.error === "auth" ? "Google needs you to sign in again" : sync.error === "offline" ? "Offline — will sync when you’re back online" : sync.error ? "Couldn’t sync — will retry" : `Synced ${ago(sync.lastSync)}`;
  return (
    <Glass as="section" className="card account-card signed-in" tint={0.3} aria-label="Google account">
      <div className="account-top">
        <Avatar account={account} size={56} />
        <div className="grow">
          <b>{account.name}</b>
          <span className="muted small">{account.email}</span>
        </div>
      </div>
      <div className={`sync-line ${sync.error ? "warn" : ""}`}>
        {sync.running ? <Loader2 size={15} className="spin" aria-hidden="true" /> : sync.error ? <CloudOff size={15} aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
        <span>{status}</span>
        {sync.error === "auth" ? <button className="link" onClick={onSignIn}>Sign in</button> : !sync.running && <button className="link" onClick={onSyncNow}>Sync now</button>}
      </div>
      <div className="account-actions">
        {sync.sheetId && <a className="pill-button" href={sheetUrl(sync.sheetId)} target="_blank" rel="noreferrer"><ExternalLink size={15} aria-hidden="true" /> Open spreadsheet</a>}
        <button className="pill-button quiet" onClick={onSignOut}><LogOut size={15} aria-hidden="true" /> Sign out</button>
      </div>
    </Glass>
  );
}

export default function Profile({ journey, bike, settings, setSetting, onBike, onRestart, sync = {}, onSignIn, onSignOut, onSyncNow, onCheckUpdates }) {
  const [confirm, setConfirm] = useState(false);
  const started = new Date(journey.startedOn + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const on = bike.status === "connected";
  const [reminderNote, setReminderNote] = useState("");
  const [checking, setChecking] = useState(false);
  const mapResets = (() => { try { return JSON.parse(localStorage.getItem("wanderlap-map-resets") || "{}").count || 0; } catch { return 0; } })();
  async function toggleReminder(v) {
    if (!v) return setSetting("reminder", false);
    const p = await reminderPermission();
    if (p === "granted" || p === "unsupported") { setSetting("reminder", true); setReminderNote(p === "unsupported" ? "Reminders work in the Android app." : ""); }
    else setReminderNote("Notifications are off for Wanderlap. Turn them on in Android settings.");
  }
  async function exportRides() {
    const data = JSON.stringify({ app: "Wanderlap", exported: new Date().toISOString(), journey }, null, 2);
    const file = new File([data], `wanderlap-journey-${journey.startedOn}.json`, { type: "application/json" });
    try {
      if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title: "Wanderlap journey" });
    } catch {}
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <div className="profile">
      <header className="page-head">
        <h1>Profile</h1>
        <p className="eyebrow-date">Journey started {started} · Day {Math.min(journey.day, DAYS)}</p>
      </header>

      <AccountCard account={journey.account} sync={sync} onSignIn={onSignIn} onSignOut={onSignOut} onSyncNow={onSyncNow} />

      <Glass as="section" className="card bike-card" tint={0.3} aria-label="Bike">
        <div className={`bike-icon ${on ? "on" : ""}`}><Bluetooth size={22} aria-hidden="true" /></div>
        <div className="grow">
          <b>{on ? bike.name : "No bike connected"}</b>
          <span className="muted small">{on ? `Connected · ${["speed", bike.data.cadence !== undefined && "cadence", bike.data.power !== undefined && "power"].filter(Boolean).join(", ")}` : "FTMS indoor bikes over Bluetooth"}</span>
        </div>
        <button className="pill-button" onClick={on ? bike.disconnect : onBike}>{on ? "Disconnect" : "Connect"}</button>
      </Glass>

      <p className="section-label">RIDING</p>
      <Glass as="section" className="card list" tint={0.32}>
        <div className="setting">
          <span id="units-label">Units</span>
          <div className="segmented" role="radiogroup" aria-labelledby="units-label">
            {["km", "mi"].map((u) => (
              <button key={u} role="radio" aria-checked={settings.units === u} className={settings.units === u ? "on" : ""} onClick={() => setSetting("units", u)}>{u}</button>
            ))}
          </div>
        </div>
        <label className="setting">
          <span>Your weight</span>
          <span className="weight-input">
            <input type="number" inputMode="decimal" min="25" max="250" step="0.5" placeholder="–" value={settings.weight ?? ""}
              onChange={(e) => setSetting("weight", e.target.value === "" ? undefined : Math.max(25, Math.min(250, Number(e.target.value))))} aria-label="Your weight in kilograms" />
            kg
          </span>
        </label>
        <Toggle label="Keep screen on while riding" value={settings.keepAwake} onChange={(v) => setSetting("keepAwake", v)} />
        <Toggle label="3D buildings on map" value={settings.buildings} onChange={(v) => setSetting("buildings", v)} />
        <div className="setting">
          <span>Ride view</span>
          <Segmented label="Ride view" value={settings.rideView} onChange={(v) => setSetting("rideView", v)} options={[["map", "Map"], ["street", "3D street"]]} />
        </div>
        <div className="setting">
          <span>Weather</span>
          <Segmented label="Ride weather" value={settings.sky} onChange={(v) => setSetting("sky", v)} options={SKIES} />
        </div>
        <Toggle label="Weather sound while riding" value={!!settings.sound} onChange={(v) => setSetting("sound", v)} />
        {!nativeMapAvailable() && <Toggle label="Glass effect on the ride map" value={!!settings.rideGlass} onChange={(v) => setSetting("rideGlass", v)} />}
      </Glass>

      <p className="section-label">REMINDER</p>
      <Glass as="section" className="card list" tint={0.32}>
        <Toggle label="Ride reminders" value={!!settings.reminder} onChange={toggleReminder} />
        {reminderNote && <p className="fine setting-note">{reminderNote}</p>}
      </Glass>
      <p className="fine pad">A nudge at 8 AM, and at 9 PM if your streak is about to end. Skipped once you’ve ridden that day.</p>

      <p className="section-label">APP</p>
      <Glass as="section" className="card list" tint={0.32}>
        <div className="setting version-row"><span>Version</span><span className="muted">{APP_VERSION}</span></div>
        {mapResets > 0 && <p className="fine setting-note">The map had to restart {mapResets} {mapResets === 1 ? "time" : "times"} on your last ride. If it keeps happening, turn off 3D buildings.</p>}
        <button className="setting link-row" onClick={async () => { setChecking(true); await onCheckUpdates?.(); setChecking(false); }} disabled={checking}>
          <span>{checking ? "Checking…" : "Check for updates"}</span><ChevronRight size={18} aria-hidden="true" />
        </button>
      </Glass>

      <p className="section-label">YOUR DATA</p>
      <Glass as="section" className="card list" tint={0.32}>
        <button className="setting link-row" onClick={exportRides}><span>Export ride history</span><ChevronRight size={18} aria-hidden="true" /></button>
        <button className="setting link-row danger" onClick={() => setConfirm(true)}><span>Restart journey from Day 1</span><ChevronRight size={18} aria-hidden="true" /></button>
      </Glass>
      <p className="fine pad">{journey.account ? "Your journey is saved to a Google Sheet in your Drive, with a copy on this phone." : "Everything is stored on this phone."} Maps © OpenStreetMap contributors, tiles by OpenFreeMap, routes by FOSSGIS, landmarks from Wikipedia, weather by Open-Meteo.</p>

      {confirm && (
        <Sheet title="Restart from Day 1?" onClose={() => setConfirm(false)}>
          <p className="muted">{journey.account ? "This starts a new journey and a new spreadsheet. Your current spreadsheet stays in your Google Drive, renamed as an ended journey." : "This clears your journey, streaks and ride history on this phone. It can’t be undone — export first if you want a copy."}</p>
          <div className="sheet-actions">
            <button className="secondary danger" onClick={() => { setConfirm(false); onRestart(); }}>Restart journey</button>
            <button className="primary" onClick={() => setConfirm(false)}>Keep my journey</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
