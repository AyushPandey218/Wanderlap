import { Sun, Moon, CloudSun, CloudMoon, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning, Clock } from "lucide-react";
import { describe, localTime, useCityWeather } from "../journey/weather.js";

const ICONS = { Sun, Moon, CloudSun, CloudMoon, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning };

// "2:14 AM · 9° Clear" for the route's city. Shows nothing until the first fetch succeeds.
export default function CityWeather({ point, units = "km", className = "", compact = false }) {
  const w = useCityWeather(point);
  if (!w) return null;
  const { label, icon } = describe(w.code, w.isDay);
  const Icon = ICONS[icon] || Cloud;
  const temp = units === "mi" ? Math.round(w.temp * 9 / 5 + 32) : w.temp;
  return (
    <span className={`city-weather ${className}`} aria-label={`Local time ${localTime(w)}, ${temp} degrees, ${label}`}>
      <Clock size={13} aria-hidden="true" />
      {localTime(w)}
      <span className="cw-sep" aria-hidden="true">·</span>
      <Icon size={14} aria-hidden="true" />
      {temp}°{compact ? "" : ` ${label}`}
    </span>
  );
}
