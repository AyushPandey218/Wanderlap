// Google sign-in on the phone (Credential Manager) and on the web (Google Identity Services).
// Asks for one extra permission: drive.file — the app can only see files it created itself,
// i.e. the Wanderlap spreadsheet. Nothing else in the user's Drive is visible to it.
import { SocialLogin } from "@capgo/capacitor-social-login";
import { Capacitor } from "@capacitor/core";
import { GOOGLE_WEB_CLIENT_ID } from "../config.js";

export const SCOPES = ["https://www.googleapis.com/auth/drive.file"];
const TOKEN_KEY = "wanderlap-google-token";
const LIFETIME = 50 * 60 * 1000; // Google tokens last 60 min; refresh a little early.

export const configured = () => !!GOOGLE_WEB_CLIENT_ID;

let ready;
function init() {
  ready ??= SocialLogin.initialize({ google: { webClientId: GOOGLE_WEB_CLIENT_ID, mode: "online" } });
  return ready;
}

function remember(token) {
  if (!token) return null;
  try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, at: Date.now() })); } catch {}
  return token;
}
function cached() {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
    return t && Date.now() - t.at < LIFETIME ? t.token : null;
  } catch { return null; }
}
export function forgetToken() {
  try { localStorage.removeItem(TOKEN_KEY); } catch {}
}

// Interactive sign-in. Returns the account shown in the app.
export async function signIn() {
  if (!configured()) throw new Error("Google sign-in isn’t set up in this build.");
  await init();
  // The modern bottom-sheet account picker; the older full dialog only if the sheet can't be shown
  // (e.g. some phones report "no credentials" before any Google account was used with the app).
  let res;
  try {
    res = await SocialLogin.login({ provider: "google", options: { scopes: SCOPES, style: "bottom", filterByAuthorizedAccounts: false, autoSelectEnabled: false } });
  } catch (e) {
    if (/cancel/i.test(String(e?.message || e))) throw e;
    res = await SocialLogin.login({ provider: "google", options: { scopes: SCOPES, style: "standard" } });
  }
  const r = res.result;
  if (r.responseType !== "online") throw new Error("Unexpected sign-in response");
  if (!r.accessToken?.token) throw new Error("Google didn’t grant access to Drive. Please allow it to keep your rides in Google Sheets.");
  remember(r.accessToken.token);
  const p = r.profile;
  return { id: p.id, name: p.name || p.email, givenName: p.givenName || (p.name || "").split(" ")[0], email: p.email, photo: p.imageUrl || null };
}

// A valid access token without showing any UI, or null if the user has to sign in again.
export async function accessToken({ fresh = false } = {}) {
  if (!configured()) return null;
  if (!fresh) {
    const t = cached();
    if (t) return t;
  }
  forgetToken();
  await init();
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await SocialLogin.getAuthorizationCode({ provider: "google" });
      if (r.accessToken) return remember(r.accessToken);
      await SocialLogin.refresh({ provider: "google", options: { scopes: SCOPES } });
      const again = await SocialLogin.getAuthorizationCode({ provider: "google" });
      return remember(again.accessToken || null);
    }
    const r = await SocialLogin.getAuthorizationCode({ provider: "google" });
    return remember(r.accessToken || null);
  } catch {
    return null;
  }
}

export async function signOut() {
  forgetToken();
  try { await init(); await SocialLogin.logout({ provider: "google" }); } catch {}
}
