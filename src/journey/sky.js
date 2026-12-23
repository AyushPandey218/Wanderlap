// The weather a ride is shown and heard in: the city's own ("live"), or one the rider set.
import { useEffect, useState } from "react";

export const SKIES = [["live", "Live"], ["rain", "Rain"], ["storm", "Storm"], ["snow", "Snow"], ["clear", "Clear"]];

// WMO weather code → clear | cloudy | drizzle | rain | storm | snow
export function skyForCode(code) {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code === 3 || code === 45 || code === 48) return "cloudy";
  return "clear";
}
export function resolveSky(setting, weather) {
  if (setting && setting !== "live") return setting;
  return weather ? skyForCode(weather.code) : "clear";
}

// Counts lightning strikes while it storms, so the flash and its thunder share one trigger.
export function useLightning(on) {
  const [strikes, setStrikes] = useState(0);
  useEffect(() => {
    if (!on) return;
    let timer;
    const next = (wait) => { timer = setTimeout(() => { setStrikes((n) => n + 1); next(9000 + Math.random() * 12000); }, wait); };
    next(4000);
    return () => clearTimeout(timer);
  }, [on]);
  return strikes;
}
