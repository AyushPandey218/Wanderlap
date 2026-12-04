// Per-ride 5-second samples kept on the phone until they are in Google Sheets.
// Packed text (see records.js). The newest 30 rides stay cached for quick ride details.
const KEY = "wanderlap-samples-v1";
const KEEP = 30;
function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; }
}
export function saveSamples(id, packed) {
  const all = read();
  all[id] = { packed, at: Date.now() };
  write(all);
}
export function getSamples(id) {
  return read()[id]?.packed ?? null;
}
// Drop old cached samples, but never ones that haven't been uploaded yet.
export function pruneSamples(uploaded) {
  const all = read();
  const ids = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
  ids.slice(KEEP).forEach((id) => { if (uploaded.has(id)) delete all[id]; });
  write(all);
}
function write(all) {
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {}
}
