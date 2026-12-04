// In-app updates from GitHub releases. The app asks GitHub for the latest release; if it is
// newer than this build, the rider can download the APK and Android installs it over the app
// (Android only accepts it when it is signed with the same key).
import { Capacitor, registerPlugin } from "@capacitor/core";
import { GITHUB_REPO, APP_VERSION } from "../config.js";

const AppUpdater = registerPlugin("AppUpdater");
const CHECKED = "wanderlap-update-checked";
const SKIP = "wanderlap-update-skip";
const EVERY = 6 * 60 * 60 * 1000;

// "v1.2.3" / "1.2.3-beta" -> [1, 2, 3]
export function parseVersion(v) {
  const m = String(v || "").trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? m.slice(1).map(Number) : null;
}
export function isNewer(candidate, current = APP_VERSION) {
  const a = parseVersion(candidate), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export function releaseInfo(json) {
  if (!json || json.draft || json.prerelease) return null;
  const apk = (json.assets || []).find((a) => /\.apk$/i.test(a.name));
  const version = (parseVersion(json.tag_name) || []).join(".");
  if (!version) return null;
  return {
    version,
    name: json.name || `Wanderlap ${version}`,
    notes: json.body || "",
    published: json.published_at,
    page: json.html_url,
    apk: apk ? { url: apk.browser_download_url, name: apk.name, size: apk.size } : null,
  };
}

// Returns release info when a newer version exists, else null. `force` ignores the 6-hour throttle
// and a previously skipped version (used by "Check for updates").
export async function checkForUpdate({ force = false } = {}) {
  try {
    if (!force && Date.now() - Number(localStorage.getItem(CHECKED) || 0) < EVERY) return null;
  } catch {}
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } });
  try { localStorage.setItem(CHECKED, String(Date.now())); } catch {}
  if (res.status === 404) return null; // no releases yet
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const info = releaseInfo(await res.json());
  if (!info || !isNewer(info.version)) return null;
  if (!force) {
    try { if (localStorage.getItem(SKIP) === info.version) return null; } catch {}
  }
  return info;
}
export function skipVersion(v) {
  try { localStorage.setItem(SKIP, v); } catch {}
}

export const canSelfUpdate = () => Capacitor.getPlatform() === "android";
export async function installAllowed() {
  if (!canSelfUpdate()) return false;
  return (await AppUpdater.canInstall()).allowed;
}
export const openInstallSettings = () => AppUpdater.openInstallSettings();

// Downloads the APK (progress 0–100 through onProgress) and opens Android's installer.
export async function downloadAndInstall(info, onProgress) {
  const sub = await AppUpdater.addListener("progress", (e) => onProgress?.(e.percent));
  try {
    const { path } = await AppUpdater.download({ url: info.apk.url, fileName: `Wanderlap-${info.version}.apk` });
    onProgress?.(100);
    await AppUpdater.install({ path });
  } finally {
    sub.remove();
  }
}
