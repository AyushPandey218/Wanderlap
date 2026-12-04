// Minimal Google Sheets / Drive REST client. `token()` returns an access token (or null).
import { TABS, RIDE_HEADER, DATA_HEADER, KV_HEADER } from "./records.js";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const TAG = { key: "wanderlap", value: "journey-v1" };

export class AuthError extends Error {}

export function client(token, fetchImpl = (...a) => fetch(...a)) {
  async function call(url, init = {}, retry = true) {
    const t = await token(false);
    if (!t) throw new AuthError("Signed out of Google");
    const res = await fetchImpl(url, { ...init, headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...(init.headers || {}) } });
    if (res.status === 401 && retry) {
      await token(true);
      return call(url, init, false);
    }
    if (res.status === 401 || res.status === 403) throw new AuthError(`Google refused access (${res.status})`);
    if (!res.ok) throw new Error(`Google ${res.status}: ${(await res.text()).slice(0, 160)}`);
    return res.status === 204 ? null : res.json();
  }
  const q = (o) => new URLSearchParams(o).toString();
  const range = (r) => encodeURIComponent(r);

  return {
    // The app's own spreadsheet, found by a private tag (drive.file only lists files this app made).
    async find() {
      const query = `appProperties has { key='${TAG.key}' and value='${TAG.value}' } and trashed=false`;
      const j = await call(`${DRIVE}?${q({ q: query, fields: "files(id,name)", spaces: "drive", orderBy: "createdTime desc" })}`);
      return j.files?.[0]?.id || null;
    },
    async create(title) {
      const sheet = (name, header) => ({
        properties: { title: name, gridProperties: { frozenRowCount: 1 } },
        data: [{ startRow: 0, startColumn: 0, rowData: [{ values: header.map((h) => ({ userEnteredValue: { stringValue: h }, userEnteredFormat: { textFormat: { bold: true } } })) }] }],
      });
      const j = await call(SHEETS, {
        method: "POST",
        body: JSON.stringify({
          properties: { title },
          sheets: [sheet("Rides", RIDE_HEADER), sheet("RideData", DATA_HEADER), sheet("Journey", KV_HEADER), sheet("Profile", KV_HEADER)],
        }),
      });
      await call(`${DRIVE}/${j.spreadsheetId}?${q({ fields: "id" })}`, { method: "PATCH", body: JSON.stringify({ appProperties: { [TAG.key]: TAG.value } }) });
      return j.spreadsheetId;
    },
    // Retire a spreadsheet (journey restarted): untagged and renamed, but kept in the user's Drive.
    async archive(id, name) {
      await call(`${DRIVE}/${id}?${q({ fields: "id" })}`, { method: "PATCH", body: JSON.stringify({ name, appProperties: { [TAG.key]: "archived" } }) });
    },
    async exists(id) {
      try {
        const j = await call(`${DRIVE}/${id}?${q({ fields: "id,trashed" })}`);
        return !!j && !j.trashed;
      } catch (e) {
        if (e instanceof AuthError) throw e;
        return false;
      }
    },
    // Everything except the bulky RideData tab.
    async readAll(id) {
      const ranges = ["Rides!A2:S", "Journey!A2:B", "Profile!A2:B"];
      const j = await call(`${SHEETS}/${id}/values:batchGet?${ranges.map((r) => `ranges=${range(r)}`).join("&")}&valueRenderOption=UNFORMATTED_VALUE`);
      const [rides, journey, profile] = j.valueRanges.map((v) => v.values || []);
      return { rides, journey, profile };
    },
    async rideIds(id) {
      const j = await call(`${SHEETS}/${id}/values/${range("Rides!A2:A")}`);
      return new Set((j.values || []).map((r) => String(r[0])));
    },
    async rideData(id, rideId) {
      const j = await call(`${SHEETS}/${id}/values/${range("RideData!A2:B")}`);
      return (j.values || []).find((r) => String(r[0]) === rideId)?.[1] || "";
    },
    async append(id, tab, rows) {
      if (!rows.length) return;
      await call(`${SHEETS}/${id}/values/${range(`${tab}!A1`)}:append?${q({ valueInputOption: "RAW", insertDataOption: "INSERT_ROWS" })}`, {
        method: "POST", body: JSON.stringify({ values: rows }),
      });
    },
    // Replace a key/value tab's contents (rows below the header).
    async writeKV(id, tab, rows) {
      await call(`${SHEETS}/${id}/values/${range(`${tab}!A2:B200`)}:clear`, { method: "POST", body: "{}" });
      await call(`${SHEETS}/${id}/values/${range(`${tab}!A2`)}?${q({ valueInputOption: "RAW" })}`, { method: "PUT", body: JSON.stringify({ values: rows }) });
    },
  };
}

export const sheetUrl = (id) => `https://docs.google.com/spreadsheets/d/${id}/edit`;
export { TABS };
