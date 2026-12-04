// Keeps the phone and the Google Sheet in step.
// - First sign-in on a phone: find (or create) the spreadsheet and merge it into the phone.
// - After that: upload new rides + samples, rewrite the Journey and Profile tabs.
// The phone works offline as a cache; anything not uploaded yet is retried on the next sync.
import { client, AuthError } from "./sheets.js";
import { accessToken } from "./google.js";
import { rideToRow, rowToRide, journeyToKV, kvToJourney, profileToKV, kvToSettings, mergeJourney } from "./records.js";
import { getSamples, pruneSamples } from "./samples.js";

const KEY = "wanderlap-sync-v1";
export function syncState() {
  try { return { uploaded: [], ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { uploaded: [] }; }
}
function saveState(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
export function resetSync() {
  try { localStorage.removeItem(KEY); } catch {}
}

const api = () => client((fresh) => accessToken({ fresh }));
let running = null;

// Returns { journey (possibly merged), restored: number of rides added from the sheet }.
export function sync(journey) {
  running ??= run(journey).finally(() => { running = null; });
  return running;
}

async function run(journey) {
  if (!journey.account) return { journey, restored: 0 };
  const g = api();
  const state = syncState();
  let restored = 0;

  if (!state.sheetId || !(await g.exists(state.sheetId))) {
    state.sheetId = (await g.find()) || (await g.create("Wanderlap — my journey"));
    state.linked = false;
    state.uploaded = [];
  }
  const id = state.sheetId;

  if (!state.linked) {
    const remote = await g.readAll(id);
    const rides = remote.rides.map(rowToRide).filter(Boolean);
    const merged = mergeJourney(journey, { rides, journey: kvToJourney(remote.journey), settings: kvToSettings(remote.profile) });
    restored = merged.rides.length - journey.rides.length;
    journey = merged;
    state.uploaded = rides.map((r) => r.id);
    state.linked = true;
    saveState(state);
  }

  const uploaded = new Set(state.uploaded);
  const pending = journey.rides.filter((r) => !uploaded.has(r.id)).reverse(); // oldest first
  if (pending.length) {
    // Guard against duplicates if a previous upload succeeded but the phone didn't hear back.
    const already = await g.rideIds(id);
    const fresh = pending.filter((r) => !already.has(r.id));
    await g.append(id, "Rides", fresh.map(rideToRow));
    await g.append(id, "RideData", fresh.map((r) => [r.id, getSamples(r.id) || ""]).filter(([, s]) => s));
    pending.forEach((r) => uploaded.add(r.id));
  }
  await g.writeKV(id, "Journey", journeyToKV(journey));
  await g.writeKV(id, "Profile", profileToKV(journey));

  state.uploaded = [...uploaded];
  state.lastSync = Date.now();
  state.error = null;
  saveState(state);
  pruneSamples(uploaded);
  return { journey, restored };
}

// Restarting from Day 1: keep the old spreadsheet in Drive under a new name, start a new one next sync.
export async function archiveJourney(startedOn) {
  const { sheetId } = syncState();
  resetSync();
  if (!sheetId) return;
  try { await api().archive(sheetId, `Wanderlap — journey from ${startedOn} (ended)`); } catch {}
}

export async function loadRideSamples(rideId) {
  const local = getSamples(rideId);
  if (local !== null) return local;
  const { sheetId } = syncState();
  if (!sheetId) return "";
  return api().rideData(sheetId, rideId);
}

export function recordError(e) {
  const s = syncState();
  s.error = e instanceof AuthError ? "auth" : navigator.onLine === false ? "offline" : "error";
  saveState(s);
  return s.error;
}
export { AuthError };
