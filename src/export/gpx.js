/**
 * src/export/gpx.js
 * Builds and downloads standard GPX 1.1 files (importable by Strava, Garmin Connect and Keep).
 *
 * Each 5 s Wanderlap sample ({ t, d, s, c, p, h? }) is placed on the real route by its
 * cumulative distance d, and heart rate / cadence go into Garmin's TrackPointExtension.
 */

import { Capacitor, registerPlugin } from "@capacitor/core";
import { routePosition } from "../ride/ride.js";

const GpxFile = registerPlugin("GpxFile");

function escapeXml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function isFiniteNum(v) {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Maps a cumulative distance (metres) to a [lat, lng] position on the route.
 */
export function interpolatePoint(points, meters) {
  if (!Array.isArray(points) || points.length === 0) return null;
  const clamped = Math.max(0, isFiniteNum(meters) ? meters : 0);
  const res = routePosition(points, clamped);
  return res?.position || points[0];
}

/**
 * Builds a GPX 1.1 XML string.
 *
 * @param {object} params
 * @param {object} params.record - the ride record
 * @param {Array<[number, number]>} params.routePoints - route geometry [[lat, lng], ...]
 * @param {Array<{t:number,d:number,s?:number,c?:number|null,p?:number|null,h?:number|null}>} params.samples
 * @returns {string}
 */
export function buildGPX({ record = {}, routePoints = [], samples = [] } = {}) {
  const end = Date.parse(record.date);
  const startMs = (Number.isFinite(end) ? end : Date.now()) - Math.round((record.seconds || 0) * 1000);
  const routeName = [record.city, record.name].filter(Boolean).join(" · ") || `Wanderlap Day ${record.day || 1}`;
  const trackName = record.demo ? `Demo · ${routeName}` : routeName;
  const descParts = [];
  if (record.demo) descParts.push("Simulated ride (Wanderlap Demo Mode)");
  if (record.day != null) descParts.push(`Day ${record.day} of 365`);
  if (record.meters != null) descParts.push(`${(record.meters / 1000).toFixed(2)} km`);
  if (record.city && record.country) descParts.push(`${record.city}, ${record.country}`);

  const activeSamples =
    Array.isArray(samples) && samples.length > 0
      ? samples
      : [
          { t: 0, d: 0, s: 0, c: null, p: null, h: record.avgHeartRate ?? null },
          {
            t: record.seconds || 0,
            d: record.meters || 0,
            s: record.seconds > 0 ? (record.meters / record.seconds) * 3.6 : 0,
            c: record.avgCadence ?? null,
            p: record.avgPower ?? null,
            h: record.avgHeartRate ?? null,
          },
        ];

  const trkpts = activeSamples
    .map((pt) => {
      const pos = interpolatePoint(routePoints, pt.d ?? 0);
      if (!pos || pos.length < 2) return "";
      const [lat, lon] = pos;
      const elapsed = isFiniteNum(pt.t) ? pt.t : 0;
      const iso = new Date(startMs + Math.round(elapsed * 1000)).toISOString();

      const tpx = [];
      if (isFiniteNum(pt.h) && pt.h > 0) tpx.push(`<gpxtpx:hr>${Math.round(pt.h)}</gpxtpx:hr>`);
      if (isFiniteNum(pt.c) && pt.c >= 0) tpx.push(`<gpxtpx:cad>${Math.round(pt.c)}</gpxtpx:cad>`);

      const ext = [];
      if (isFiniteNum(pt.p) && pt.p >= 0) ext.push(`<power>${Math.round(pt.p)}</power>`);
      if (isFiniteNum(pt.s) && pt.s >= 0) ext.push(`<speed>${(pt.s / 3.6).toFixed(2)}</speed>`);
      if (tpx.length > 0) {
        ext.push(`<gpxtpx:TrackPointExtension>${tpx.join("")}</gpxtpx:TrackPointExtension>`);
      }

      const extBlock = ext.length ? `\n        <extensions>${ext.join("")}</extensions>` : "";
      const eleBlock = isFiniteNum(pt.e) ? `\n        <ele>${pt.e.toFixed(1)}</ele>` : "";

      return `      <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}">${eleBlock}
        <time>${iso}</time>${extBlock}
      </trkpt>`;
    })
    .filter(Boolean)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Wanderlap"
  xmlns="http://www.topografix.com/GPX/1/1"
  xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <metadata>
    <name>${escapeXml(trackName)}</name>
    <desc>${escapeXml(descParts.join(" — "))}</desc>
    <time>${new Date(startMs).toISOString()}</time>
  </metadata>
  <trk>
    <name>${escapeXml(trackName)}</name>
    <type>cycling</type>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>
`;
}

/**
 * Save through Android's document picker or the browser download manager.
 */
export async function downloadGPX({ record = {}, routePoints = [], samples = [], filename } = {}) {
  const xml = buildGPX({ record, routePoints, samples });
  const slugCity = String(record.city || "ride")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const name = filename || `wanderlap-${record.demo ? "demo" : `day-${record.day ?? 1}`}-${slugCity || "ride"}.gpx`;

  if (Capacitor.getPlatform() === "android") {
    const result = await GpxFile.save({filename: name, xml});
    return {cancelled: !!result.cancelled, saved: !result.cancelled};
  }
  if (typeof document !== "undefined" && typeof Blob !== "undefined") {
    const blob = new Blob([xml], { type: "application/gpx+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    return { filename: name, bytes: blob.size, xml };
  }

  return { filename: name, bytes: xml.length, xml };
}
