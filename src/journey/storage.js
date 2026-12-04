import { newJourney, isValidJourney } from "./journey.js";
const KEY = "pedalsync-explore-journey-v1";
export function loadJourney() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || "null");
    if (isValidJourney(j)) {
      // Demo mode was removed: rides saved by it are dropped.
      return { ...newJourney(j.startedOn), ...j, rides: j.rides.filter((r) => !r.demo), settings: { ...newJourney().settings, ...j.settings } };
    }
  } catch {}
  return newJourney();
}
export function saveJourney(j) {
  localStorage.setItem(KEY, JSON.stringify(j));
}
