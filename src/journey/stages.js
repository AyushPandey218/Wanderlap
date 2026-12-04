// The journey is 365 personal days split into 26 stages of 14 days (the last has 15).
// Difficulty is distance only: route length steps up every stage, from 3 km to 30 km.
export const DAYS = 365;
export const DAYS_PER_STAGE = 14;
export const STAGE_COUNT = 26;
export const FIRST_KM = 3;
export const LAST_KM = 30;

export function stageTarget(stage) {
  const km = FIRST_KM + ((LAST_KM - FIRST_KM) * (stage - 1)) / (STAGE_COUNT - 1);
  return Math.round(km * 1000);
}
export function stageForDay(day) {
  return Math.min(STAGE_COUNT, Math.floor((Math.max(1, day) - 1) / DAYS_PER_STAGE) + 1);
}
export function stageDays(stage) {
  const first = (stage - 1) * DAYS_PER_STAGE + 1;
  const last = stage === STAGE_COUNT ? DAYS : first + DAYS_PER_STAGE - 1;
  return { first, last };
}
const NAMES = ["Warming up", "Finding rhythm", "Building", "Steady", "Going further", "Endurance", "Long haul", "Summit"];
export function stageName(stage) {
  return NAMES[Math.min(NAMES.length - 1, Math.floor(((stage - 1) / STAGE_COUNT) * NAMES.length))];
}
export const STAGES = Array.from({ length: STAGE_COUNT }, (_, i) => {
  const number = i + 1;
  return { number, target: stageTarget(number), name: stageName(number), ...stageDays(number) };
});
