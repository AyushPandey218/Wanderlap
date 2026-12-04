// Renders a 1080×1920 story image of a completed day and shares it.
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { clock } from "../lib/format.js";

const W = 1080, H = 1920;
const FONT = '"Inter Variable", Inter, system-ui, sans-serif';

function routePath(ctx, pts, box) {
  const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xy = pts.map(([la, ln]) => [ln * k, -la]);
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min(box.w / (x1 - x0 || 1e-6), box.h / (y1 - y0 || 1e-6));
  const ox = box.x + (box.w - (x1 - x0) * s) / 2, oy = box.y + (box.h - (y1 - y0) * s) / 2;
  const P = xy.map(([x, y]) => [ox + (x - x0) * s, oy + (y - y0) * s]);
  ctx.beginPath();
  P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  return P;
}

function mark(ctx, x, y, size) {
  const s = size / 100;
  const pts = [[16, 30], [32, 70], [50, 42], [68, 70], [84, 30]].map(([a, b]) => [x + a * s, y + b * s]);
  const line = () => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); };
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  line(); ctx.strokeStyle = "rgba(90,176,255,0.35)"; ctx.lineWidth = 16 * s; ctx.stroke();
  line(); ctx.strokeStyle = "#bfe6ff"; ctx.lineWidth = 7 * s; ctx.stroke();
  ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], 5.5 * s, 0, 7); ctx.fillStyle = "#070c18"; ctx.fill(); ctx.strokeStyle = "#9fd8ff"; ctx.lineWidth = 3 * s; ctx.stroke();
  ctx.beginPath(); ctx.arc(pts[4][0], pts[4][1], 6.5 * s, 0, 7); ctx.fillStyle = "#eef8ff"; ctx.fill();
}

export async function renderCard({ record, points, check, totals, streak, units = "km" }) {
  await document.fonts?.ready;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  // Background: deep navy with a lit corner, like the app.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0c1a33"); bg.addColorStop(0.55, "#070b14"); bg.addColorStop(1, "#05070b");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.8, 120, 0, W * 0.8, 120, 900);
  glow.addColorStop(0, "rgba(60,120,220,0.45)"); glow.addColorStop(1, "rgba(60,120,220,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  // Header: mark + name.
  mark(ctx, 84, 104, 92);
  ctx.fillStyle = "#f4f7fb"; ctx.font = `700 46px ${FONT}`; ctx.textBaseline = "middle";
  ctx.fillText("Wanderlap", 190, 152);

  // Headline.
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#8fc9ff"; ctx.font = `700 34px ${FONT}`;
  ctx.fillText(`DAY ${record.day} OF 365`.split("").join(String.fromCharCode(8202)), 84, 330);
  ctx.fillStyle = "#f4f7fb"; ctx.font = `800 108px ${FONT}`;
  ctx.fillText(check?.title || `Day ${record.day} done`, 80, 450, W - 160);
  ctx.fillStyle = "#9aa8bd"; ctx.font = `500 40px ${FONT}`;
  ctx.fillText(check?.sub || "One lap at a time", 84, 515, W - 168);

  // Route art panel.
  const box = { x: 84, y: 600, w: W - 168, h: 760 };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 56); ctx.clip();
  const panel = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  panel.addColorStop(0, "#0f1c34"); panel.addColorStop(1, "#0a1222");
  ctx.fillStyle = panel; ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = "rgba(255,255,255,0.04)"; ctx.lineWidth = 2;
  for (let gx = box.x; gx < box.x + box.w; gx += 60) { ctx.beginPath(); ctx.moveTo(gx, box.y); ctx.lineTo(gx, box.y + box.h); ctx.stroke(); }
  for (let gy = box.y; gy < box.y + box.h; gy += 60) { ctx.beginPath(); ctx.moveTo(box.x, gy); ctx.lineTo(box.x + box.w, gy); ctx.stroke(); }
  const inner = { x: box.x + 90, y: box.y + 90, w: box.w - 180, h: box.h - 180 };
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  routePath(ctx, points, inner); ctx.strokeStyle = "rgba(90,176,255,0.28)"; ctx.lineWidth = 46; ctx.stroke();
  const P = routePath(ctx, points, inner); ctx.strokeStyle = "#a8dcff"; ctx.lineWidth = 16; ctx.stroke();
  ctx.beginPath(); ctx.arc(P[0][0], P[0][1], 15, 0, 7); ctx.fillStyle = "#070c18"; ctx.fill(); ctx.strokeStyle = "#9fd8ff"; ctx.lineWidth = 8; ctx.stroke();
  const end = P.at(-1);
  const halo = ctx.createRadialGradient(end[0], end[1], 0, end[0], end[1], 70);
  halo.addColorStop(0, "rgba(159,216,255,0.9)"); halo.addColorStop(1, "rgba(90,176,255,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(end[0], end[1], 70, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(end[0], end[1], 18, 0, 7); ctx.fillStyle = "#eef8ff"; ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 56); ctx.stroke();

  // Place + route name.
  ctx.fillStyle = "#9aa8bd"; ctx.font = `600 36px ${FONT}`;
  ctx.fillText(`${record.city}, ${record.country}`, 84, 1450, W - 168);
  ctx.fillStyle = "#f4f7fb"; ctx.font = `700 58px ${FONT}`;
  ctx.fillText(record.name, 84, 1522, W - 168);

  // Stats row.
  const dist = units === "mi" ? record.meters / 1609.344 : record.meters / 1000;
  const avg = record.seconds > 0 ? (record.meters / record.seconds) * 3.6 : 0;
  const stats = [
    [`${dist.toFixed(2)}`, units],
    [clock(record.seconds), "time"],
    [(units === "mi" ? avg / 1.609344 : avg).toFixed(1), units === "mi" ? "mph" : "km/h"],
  ];
  stats.forEach(([v, k], i) => {
    const x = 84 + i * 310;
    ctx.fillStyle = "#f4f7fb"; ctx.font = `700 64px ${FONT}`; ctx.fillText(v, x, 1660);
    ctx.fillStyle = "#9aa8bd"; ctx.font = `500 32px ${FONT}`; ctx.fillText(k, x, 1708);
  });

  // Footer: journey totals + tagline.
  const total = units === "mi" ? totals.meters / 1609.344 : totals.meters / 1000;
  ctx.fillStyle = "#cfe0f3"; ctx.font = `600 34px ${FONT}`;
  ctx.fillText(`${total.toFixed(1)} ${units} · ${totals.countries} ${totals.countries === 1 ? "country" : "countries"} · ${streak}-day streak`, 84, 1800, W - 168);
  ctx.fillStyle = "#8fc9ff"; ctx.font = `700 26px ${FONT}`;
  ctx.fillText("ONE LAP AT A TIME".split("").join(String.fromCharCode(8202)), 84, 1856);
  return c;
}

export async function shareCanvas(canvas, day) {
  const dataUrl = canvas.toDataURL("image/png");
  const name = `wanderlap-day-${day}.png`;
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: dataUrl.split(",")[1], directory: Directory.Cache });
    await Share.share({ title: `Wanderlap · Day ${day}`, files: [uri], dialogTitle: "Share your day" });
    return;
  }
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title: `Wanderlap · Day ${day}` });
  const a = document.createElement("a");
  a.href = dataUrl; a.download = name; a.click();
}
