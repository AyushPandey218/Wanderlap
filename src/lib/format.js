export const KM_PER_MI = 1.609344;
export function dist(meters, units = "km", digits = 2) {
  const v = units === "mi" ? meters / 1000 / KM_PER_MI : meters / 1000;
  return { value: v.toFixed(digits), unit: units };
}
export function speed(kmh, units = "km") {
  return { value: (units === "mi" ? kmh / KM_PER_MI : kmh).toFixed(kmh >= 100 ? 0 : 1), unit: units === "mi" ? "mph" : "km/h" };
}
export function short(meters, units = "km") {
  if (units === "mi") {
    const ft = meters * 3.28084;
    return ft < 1000 ? `${Math.round(ft / 50) * 50 || 50} ft` : `${(meters / 1609.344).toFixed(1)} mi`;
  }
  return meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} m` : `${(meters / 1000).toFixed(1)} km`;
}
export function clock(seconds) {
  const s = Math.floor(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}
export function hours(seconds) {
  const h = Math.floor(seconds / 3600), m = Math.round((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}
export function longDate(d = new Date()) {
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}
