// Current weather and local time at the route's city — Open-Meteo (free, no key).
import { useEffect, useState } from "react";

const TTL = 20 * 60 * 1000;
const cache = new Map();

// WMO weather codes → short label + icon name (lucide).
export function describe(code, isDay) {
  if (code === 0) return { label: isDay ? "Clear" : "Clear night", icon: isDay ? "Sun" : "Moon" };
  if (code <= 2) return { label: "Partly cloudy", icon: isDay ? "CloudSun" : "CloudMoon" };
  if (code === 3) return { label: "Cloudy", icon: "Cloud" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "CloudFog" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "CloudDrizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { label: "Rain", icon: "CloudRain" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: "Snow", icon: "CloudSnow" };
  if (code >= 95) return { label: "Thunderstorm", icon: "CloudLightning" };
  return { label: "—", icon: "Cloud" };
}

export async function fetchWeather([lat, lon]) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const j = await res.json();
  const data = {
    temp: Math.round(j.current.temperature_2m),
    code: j.current.weather_code,
    isDay: j.current.is_day === 1,
    timezone: j.timezone,
    offset: j.utc_offset_seconds,
  };
  cache.set(key, { at: Date.now(), data });
  return data;
}

export function localTime(weather, now = new Date()) {
  if (!weather) return "";
  try {
    return now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: weather.timezone });
  } catch {
    const d = new Date(now.getTime() + (weather.offset + now.getTimezoneOffset() * 60) * 1000);
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
}

// Weather for a point, refreshed every 20 min; clock ticks every 30 s.
export function useCityWeather(point) {
  const [weather, setWeather] = useState(null);
  const [, tick] = useState(0);
  const key = point ? `${point[0].toFixed(2)},${point[1].toFixed(2)}` : null;
  useEffect(() => {
    if (!point) return;
    let alive = true;
    const load = () => fetchWeather(point).then((w) => alive && setWeather(w)).catch(() => {});
    load();
    const refresh = setInterval(load, TTL);
    const clock = setInterval(() => tick((n) => n + 1), 30000);
    return () => { alive = false; clearInterval(refresh); clearInterval(clock); };
  }, [key]);
  return weather;
}
