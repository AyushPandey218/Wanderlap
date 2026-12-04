import { DAYS, DAYS_PER_STAGE, STAGE_COUNT } from "./stages.js";

// Checkpoint days get a share card: Day 7, 30, 100, 200, the end of every stage, and Day 365.
export function checkpoint(day) {
  if (day === DAYS) return { title: "Journey complete", sub: "365 days around the world" };
  if (day === 7) return { title: "One week in", sub: "7 days in a row of new roads" };
  if (day === 30) return { title: "30 days strong", sub: "A month of journeys" };
  if (day === 100) return { title: "Day 100", sub: "Triple digits" };
  if (day === 200) return { title: "Day 200", sub: "More than halfway round" };
  if (day % DAYS_PER_STAGE === 0 && day / DAYS_PER_STAGE <= STAGE_COUNT)
    return { title: `Stage ${day / DAYS_PER_STAGE} complete`, sub: `On to Stage ${day / DAYS_PER_STAGE + 1}` };
  return null;
}
