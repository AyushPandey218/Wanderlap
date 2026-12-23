// Renders a ride as a 1080×1920 V4 "Wanderlap · Ride Invoice" card or as a transparent sticker, and shares it.
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { clock } from "../lib/format.js";

const W = 1080;
const H = 1920;
const TICKET_X = 56;
const TICKET_Y = 72;
const TICKET_W = W - TICKET_X * 2;
const TICKET_H = H - TICKET_Y * 2;
const TEAR_Y = 830;
const NOTCH_R = 30;
const IN_PAD = 64;

const FONT = '"Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

const COLORS = {
  outerBg: "#060709",
  ticketTop: "#111318",
  ticketBot: "#0B0D11",
  border: "rgba(255, 255, 255, 0.11)",
  divider: "rgba(255, 255, 255, 0.14)",
  coral: "#FF6B4A",
  coralGlow: "rgba(255, 107, 74, 0.36)",
  coralCore: "#FFD8CE",
  textPrimary: "#F5F7FA",
  textSecondary: "#9BA4B5",
  textMuted: "#606A7B",
  grid: "rgba(255, 255, 255, 0.045)",
};

/**
 * Pure helper: formats the 5 core comparable cycling stats for V4 Ride Invoice.
 */
export function formatInvoiceStats(record = {}, units = "km") {
  const isMi = units === "mi";
  const distVal = ((record.meters || 0) / (isMi ? 1609.344 : 1000)).toFixed(1);
  const avgKmh = record.seconds > 0 ? (record.meters / record.seconds) * 3.6 : 0;
  const speedVal = (isMi ? avgKmh / 1.609344 : avgKmh).toFixed(1);
  const pwrVal = record.avgPower != null && Number.isFinite(record.avgPower) ? `${Math.round(record.avgPower)}` : "–";
  const hrVal = record.avgHeartRate != null && Number.isFinite(record.avgHeartRate) ? `${Math.round(record.avgHeartRate)}` : "–";

  return [
    { key: "distance", label: "DISTANCE", value: distVal, unit: isMi ? "MI" : "KM" },
    { key: "time", label: "TIME", value: clock(record.seconds || 0), unit: "" },
    { key: "speed", label: "AVG SPEED", value: speedVal, unit: isMi ? "MPH" : "KM/H" },
    { key: "power", label: "POWER", value: pwrVal, unit: "W" },
    { key: "hr", label: "HEART RATE", value: hrVal, unit: "BPM" },
  ];
}

/**
 * Pure helper: builds up to 3 clean split rows in km/h (or mph).
 * Accepts explicit `splits`, or derives 3 equal-distance splits from `samples`.
 */
export function formatSplitRows({ record = {}, splits = null, samples = [], units = "km" } = {}) {
  const isMi = units === "mi";
  const distUnit = isMi ? "mi" : "km";
  const speedUnit = isMi ? "mph" : "km/h";

  const fmt = (s, i) => {
    const dVal = (s.meters || 0) / (isMi ? 1609.344 : 1000);
    const spdKmh = s.speedKmh != null ? s.speedKmh : s.seconds > 0 ? (s.meters / s.seconds) * 3.6 : 0;
    const spd = isMi ? spdKmh / 1.609344 : spdKmh;
    return {
      index: String(i + 1).padStart(2, "0"),
      label: String(s.label || `SPLIT ${i + 1}`).toUpperCase(),
      distanceText: `${dVal.toFixed(1)} ${distUnit}`,
      timeText: clock(s.seconds || 0),
      speedText: `${spd.toFixed(1)} ${speedUnit}`,
    };
  };

  if (Array.isArray(splits) && splits.length > 0) {
    return splits.slice(0, 3).map(fmt);
  }

  if (Array.isArray(samples) && samples.length >= 4) {
    const totalM = record.meters || samples.at(-1)?.d || 0;
    const targets = [totalM / 3, (totalM * 2) / 3, totalM];
    const out = [];
    let prevD = 0;
    let prevT = 0;
    targets.forEach((target, i) => {
      const hit = samples.find((x) => x.d >= target) || samples.at(-1);
      const dm = Math.max(0, (hit.d || 0) - prevD);
      const dt = Math.max(1, (hit.t || 0) - prevT);
      out.push(fmt({ label: `SEG ${i + 1}`, meters: dm, seconds: dt }, i));
      prevD = hit.d || 0;
      prevT = hit.t || 0;
    });
    return out;
  }

  if (record.meters > 0 && record.seconds > 0) {
    return [fmt({ label: record.city || "FULL ROUTE", meters: record.meters, seconds: record.seconds }, 0)];
  }
  return [];
}

/**
 * Pure helper: deterministic barcode bar widths from a seed string.
 */
export function buildBarcodeBars(seed = "wanderlap.app") {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars = [];
  for (let i = 0; i < 58; i++) {
    hash = Math.imul(hash ^ (i * 31 + 17), 1664525) + 1013904223;
    const v = Math.abs(hash) % 10;
    bars.push({ w: v < 3 ? 3 : v < 7 ? 5 : 8, draw: i % 2 === 0 || v > 4 });
  }
  return bars;
}

function ticketSilhouettePath(ctx) {
  const x = TICKET_X;
  const y = TICKET_Y;
  const w = TICKET_W;
  const h = TICKET_H;
  const r = 40;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, TEAR_Y - NOTCH_R);
  ctx.arc(x + w, TEAR_Y, NOTCH_R, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, TEAR_Y + NOTCH_R);
  ctx.arc(x, TEAR_Y, NOTCH_R, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function routePath(ctx, pts, box) {
  if (!Array.isArray(pts) || pts.length === 0) return [];
  const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xy = pts.map(([la, ln]) => [ln * k, -la]);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min(box.w / (x1 - x0 || 1e-6), box.h / (y1 - y0 || 1e-6));
  const ox = box.x + (box.w - (x1 - x0) * s) / 2;
  const oy = box.y + (box.h - (y1 - y0) * s) / 2;
  const P = xy.map(([x, y]) => [ox + (x - x0) * s, oy + (y - y0) * s]);
  ctx.beginPath();
  P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  return P;
}

function formatWeatherPill(record = {}, weather = null) {
  const city = String(record.city || "CITY").toUpperCase();
  if (!weather || weather.temp == null) return city;
  const cond = String(weather.label || "").toUpperCase();
  return `${city} · ${Math.round(weather.temp)}°C${cond ? ` ${cond}` : ""}`;
}

export async function renderCard({
  record = {},
  points = [],
  check = null,
  totals = null,
  streak = null,
  units = "km",
  weather = null,
  samples = [],
  splits = null,
  elevation = null,
  maxGrade = null,
} = {}) {
  await document.fonts?.ready;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");

  // Outer matte obsidian backdrop
  ctx.fillStyle = COLORS.outerBg;
  ctx.fillRect(0, 0, W, H);

  // Ticket surface
  ctx.save();
  ticketSilhouettePath(ctx);
  const tGrad = ctx.createLinearGradient(0, TICKET_Y, 0, TICKET_Y + TICKET_H);
  tGrad.addColorStop(0, COLORS.ticketTop);
  tGrad.addColorStop(1, COLORS.ticketBot);
  ctx.fillStyle = tGrad;
  ctx.fill();
  ctx.clip();

  const left = TICKET_X + IN_PAD;
  const right = TICKET_X + TICKET_W - IN_PAD;
  const contentW = right - left;

  // Top Header: WANDERLAP wordmark + weather pill
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText("WANDERLAP", left, 154);

  const pillText = formatWeatherPill(record, weather);
  ctx.font = `600 22px ${MONO}`;
  const pillW = Math.max(160, ctx.measureText(pillText).width + 44);
  const pillH = 48;
  ctx.beginPath();
  ctx.roundRect(right - pillW, 130, pillW, pillH, 24);
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fill();
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = COLORS.textSecondary;
  ctx.textAlign = "center";
  ctx.fillText(pillText, right - pillW / 2, 155);

  // Dark monochrome street-grid backdrop for route map
  const mapBox = { x: left, y: 214, w: contentW, h: 496 };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h, 24);
  ctx.fillStyle = "#080A0E";
  ctx.fill();
  ctx.clip();

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1.5;
  for (let gx = mapBox.x; gx <= mapBox.x + mapBox.w; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, mapBox.y);
    ctx.lineTo(gx, mapBox.y + mapBox.h);
    ctx.stroke();
  }
  for (let gy = mapBox.y; gy <= mapBox.y + mapBox.h; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(mapBox.x, gy);
    ctx.lineTo(mapBox.x + mapBox.w, gy);
    ctx.stroke();
  }
  // Subtle diagonal arterial street lines for Tokyo-like urban texture
  ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(mapBox.x - 40, mapBox.y + 390);
  ctx.lineTo(mapBox.x + mapBox.w + 40, mapBox.y + 120);
  ctx.moveTo(mapBox.x + 120, mapBox.y - 20);
  ctx.lineTo(mapBox.x + 560, mapBox.y + mapBox.h + 20);
  ctx.stroke();

  // Glowing coral-orange route polyline
  if (Array.isArray(points) && points.length > 1) {
    const inner = { x: mapBox.x + 76, y: mapBox.y + 72, w: mapBox.w - 152, h: mapBox.h - 144 };
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    routePath(ctx, points, inner);
    ctx.strokeStyle = COLORS.coralGlow;
    ctx.shadowColor = COLORS.coral;
    ctx.shadowBlur = 34;
    ctx.lineWidth = 28;
    ctx.stroke();

    const P = routePath(ctx, points, inner);
    ctx.shadowBlur = 12;
    ctx.strokeStyle = COLORS.coral;
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.shadowBlur = 0;
    routePath(ctx, points, inner);
    ctx.strokeStyle = COLORS.coralCore;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Start marker
    ctx.beginPath();
    ctx.arc(P[0][0], P[0][1], 10, 0, Math.PI * 2);
    ctx.fillStyle = "#080A0E";
    ctx.fill();
    ctx.strokeStyle = COLORS.textPrimary;
    ctx.lineWidth = 4;
    ctx.stroke();

    // End marker
    const end = P.at(-1);
    ctx.beginPath();
    ctx.arc(end[0], end[1], 18, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 107, 74, 0.28)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(end[0], end[1], 9, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.coral;
    ctx.fill();
    ctx.strokeStyle = "#FFF1EE";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h, 24);
  ctx.stroke();

  // Route headline + elevation & max grade line
  const elev = elevation ?? record.elevation ?? null;
  const grade = maxGrade ?? record.maxGrade ?? null;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText(record.name || `${record.city || "Ride"} Route`, left, 766, contentW - 220);

  if (elev != null || grade != null) {
    const parts = [];
    if (elev != null) parts.push(`+${Math.round(elev)}m`);
    if (grade != null) parts.push(`MAX ${Number(grade).toFixed(1)}%`);
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.coral;
    ctx.font = `700 22px ${MONO}`;
    ctx.fillText(parts.join(" · "), right, 762);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `500 20px ${MONO}`;
  const subParts = [`${record.city || "GLOBAL"}`];
  if (record.demo) subParts.push("DEMO RIDE");
  else if (record.day != null) subParts.push(`DAY ${record.day}`);
  if (check?.title) subParts.push(check.title.toUpperCase());
  ctx.fillText(subParts.join(" · "), left, 798);

  // Dashed tear line
  ctx.save();
  ctx.strokeStyle = COLORS.divider;
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(TICKET_X + NOTCH_R + 10, TEAR_Y);
  ctx.lineTo(TICKET_X + TICKET_W - NOTCH_R - 10, TEAR_Y);
  ctx.stroke();
  ctx.restore();

  // Invoice label
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `700 20px ${MONO}`;
  ctx.fillText("WANDERLAP · RIDE INVOICE", left, 878);

  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `600 20px ${MONO}`;
  ctx.fillText(record.demo ? "#DEMO" : `#${String(record.day ?? 1).padStart(3, "0")}`, right, 878);

  // 5 crisp bold tabular stats (row 1: 3 stats, row 2: 2 stats)
  const stats = formatInvoiceStats(record, units);
  const drawStat = (st, x, y, valueSize) => {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `600 18px ${MONO}`;
    ctx.fillText(st.label, x, y);

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = `800 ${valueSize}px ${FONT}`;
    ctx.fillText(st.value, x, y + valueSize + 20);
    if (st.unit) {
      const vw = ctx.measureText(st.value).width;
      ctx.fillStyle = st.key === "hr" ? COLORS.coral : COLORS.textSecondary;
      ctx.font = `700 22px ${MONO}`;
      ctx.fillText(` ${st.unit}`, x + vw, y + valueSize + 18);
    }
  };

  const col3 = contentW / 3;
  drawStat(stats[0], left, 938, 60);
  drawStat(stats[1], left + col3, 938, 60);
  drawStat(stats[2], left + col3 * 2, 938, 60);

  // Subtle horizontal separator between row 1 and row 2
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, 1054);
  ctx.lineTo(right, 1054);
  ctx.stroke();

  drawStat(stats[3], left, 1084, 58);
  drawStat(stats[4], left + contentW / 2, 1084, 58);

  // Splits section divider
  ctx.strokeStyle = COLORS.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, 1216);
  ctx.lineTo(right, 1216);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `700 18px ${MONO}`;
  ctx.fillText("SPLITS", left, 1240);

  // 3 dotted-leader split rows in km/h
  const splitRows = formatSplitRows({ record, splits, samples, units });
  splitRows.forEach((row, idx) => {
    const ry = 1298 + idx * 62;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.coral;
    ctx.font = `700 20px ${MONO}`;
    const idxLabel = `${row.index}  `;
    ctx.fillText(idxLabel, left, ry);
    const idxW = ctx.measureText(idxLabel).width;

    ctx.fillStyle = COLORS.textPrimary;
    ctx.font = `600 22px ${MONO}`;
    ctx.fillText(row.label, left + idxW, ry);
    const nameW = ctx.measureText(row.label).width;

    const rightText = `${row.distanceText}  ${row.timeText}  ${row.speedText}`;
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.textSecondary;
    ctx.font = `600 21px ${MONO}`;
    ctx.fillText(rightText, right, ry);
    const rightW = ctx.measureText(rightText).width;

    // Dotted leader
    const dotStart = left + idxW + nameW + 16;
    const dotEnd = right - rightW - 16;
    if (dotEnd > dotStart + 12) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 2;
      ctx.setLineDash([2, 8]);
      ctx.beginPath();
      ctx.moveTo(dotStart, ry - 6);
      ctx.lineTo(dotEnd, ry - 6);
      ctx.stroke();
      ctx.restore();
    }
  });

  // Total row
  const totY = 1492;
  ctx.strokeStyle = COLORS.textPrimary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, totY);
  ctx.lineTo(right, totY);
  ctx.stroke();

  const totalDist = `${((record.meters || 0) / (units === "mi" ? 1609.344 : 1000)).toFixed(1)} ${units === "mi" ? "MI" : "KM"}`;
  const totalTime = clock(record.seconds || 0);
  const totalElev = elev != null ? `  +${Math.round(elev)}m` : "";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = COLORS.textMuted;
  ctx.font = `700 20px ${MONO}`;
  ctx.fillText("TOTAL", left, totY + 46);

  ctx.fillStyle = COLORS.textPrimary;
  ctx.font = `800 30px ${MONO}`;
  ctx.fillText(`${totalDist}  ${totalTime}${totalElev}`, left + 108, totY + 46);

  // Subtle coral tag stamp: PAID · 領収済
  ctx.save();
  ctx.translate(right - 122, totY + 46);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.strokeStyle = COLORS.coral;
  ctx.fillStyle = "rgba(255, 107, 74, 0.11)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-114, -30, 228, 60, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.coral;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText("PAID · 領収済", 0, 1);
  ctx.restore();

  // Bottom barcode + wanderlap.app
  const bars = buildBarcodeBars(`${record.id || "wl"}-${record.routeId || "ride"}`);
  const bcW = bars.reduce((sum, b) => sum + b.w + 3, 0);
  let bx = (W - bcW) / 2;
  const by = 1628;
  const bh = 96;
  ctx.fillStyle = "rgba(245, 247, 250, 0.86)";
  for (const bar of bars) {
    if (bar.draw) ctx.fillRect(bx, by, bar.w, bh);
    bx += bar.w + 3;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = COLORS.textSecondary;
  ctx.font = `600 26px ${MONO}`;
  ctx.fillText("wanderlap.app", W / 2, by + bh + 22);

  if (totals && streak != null) {
    ctx.fillStyle = COLORS.textMuted;
    ctx.font = `500 18px ${MONO}`;
    const jDist = ((totals.meters || 0) / (units === "mi" ? 1609.344 : 1000)).toFixed(1);
    ctx.fillText(`${jDist} ${units.toUpperCase()} · ${totals.countries ?? 1} COUNTRIES · ${streak}D STREAK`, W / 2, by + bh + 62);
  }

  ctx.restore();

  // Outer ticket border stroke (including notches)
  ticketSilhouettePath(ctx);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  return c;
}

/**
 * Pure helper: what the sticker says.
 */
export function stickerText(record = {}, units = "km") {
  return {
    place: [record.city, record.country].filter(Boolean).join(", "),
    name: record.name || `${record.city || "Ride"} Route`,
    stats: formatInvoiceStats(record, units).slice(0, 3),
    tag: record.demo ? "DEMO RIDE" : record.day != null ? `DAY ${record.day}` : "",
  };
}

// Breaks text into at most `max` lines; the last one ends in "…" when it doesn't all fit.
function wrapText(ctx, text, width, max) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (ctx.measureText(longer).width <= width || !lines.at(-1)) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  const shown = lines.slice(0, max);
  let last = shown.at(-1);
  if (lines.length > max || ctx.measureText(last).width > width) {
    while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1).trimEnd();
    shown[shown.length - 1] = `${last}…`;
  }
  return shown;
}

/**
 * Transparent 1080×1920 PNG to lay over a photo. Nothing is painted behind the route and text;
 * soft shadows keep them readable on bright pictures. The top and bottom stay empty, where
 * story apps put their own controls.
 */
export async function renderSticker({ record = {}, points = [], units = "km" } = {}) {
  await document.fonts?.ready;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  const { place, name, stats, tag } = stickerText(record, units);
  const left = 96, width = W - left * 2;
  const shadow = (blur, color = "rgba(0, 0, 0, 0.55)") => { ctx.shadowBlur = blur; ctx.shadowColor = color; };

  if (Array.isArray(points) && points.length > 1) {
    const box = { x: left + 40, y: 340, w: width - 80, h: 640 };
    ctx.lineCap = ctx.lineJoin = "round";
    const P = routePath(ctx, points, box);
    shadow(40);
    ctx.strokeStyle = "rgba(8, 10, 14, 0.5)";
    ctx.lineWidth = 26;
    ctx.stroke();
    shadow(26, COLORS.coral);
    ctx.strokeStyle = COLORS.coral;
    ctx.lineWidth = 14;
    ctx.stroke();
    shadow(0);
    ctx.strokeStyle = COLORS.coralCore;
    ctx.lineWidth = 4;
    ctx.stroke();
    for (const [[x, y], fill] of [[P[0], "#080A0E"], [P.at(-1), COLORS.coral]]) {
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  }

  shadow(18, "rgba(0, 0, 0, 0.9)");
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText(place, left, 1096, width);
  ctx.font = `800 76px ${FONT}`;
  const lines = wrapText(ctx, name, width, 2);
  lines.forEach((line, i) => ctx.fillText(line, left, 1184 + i * 84));

  const statY = 1184 + lines.length * 84 + 58;
  stats.forEach((st, i) => {
    const x = left + (width / 3) * i;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 70px ${FONT}`;
    ctx.fillText(st.value, x, statY);
    const valueW = ctx.measureText(st.value).width;
    ctx.font = `700 24px ${FONT}`;
    if (st.unit) ctx.fillText(st.unit, x + valueW + 10, statY);
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(st.label, x, statY + 44);
  });

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText("WANDERLAP", left, statY + 124);
  if (tag) {
    ctx.textAlign = "right";
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(tag, left + width, statY + 124);
  }
  return c;
}

export function shareFileName(day, kind = "invoice") {
  return `wanderlap-${day == null ? "demo" : `day-${day}`}${kind === "sticker" ? "-sticker" : ""}.png`;
}

export async function shareCanvas(canvas, day, kind) {
  const dataUrl = canvas.toDataURL("image/png");
  const name = shareFileName(day, kind);
  const title = day == null ? "Wanderlap · Demo ride" : `Wanderlap · Day ${day}`;
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: dataUrl.split(",")[1], directory: Directory.Cache });
    await Share.share({ title, files: [uri], dialogTitle: "Share your day" });
    return;
  }
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title });
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = name;
  a.click();
}
