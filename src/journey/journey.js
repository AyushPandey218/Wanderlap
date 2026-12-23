// Pure journey rules. Each rider's journey starts at their own Day 1.
// - One route per journey day, picked at random from the current stage's pool.
// - A day only advances when its route is ridden to the end.
// - At most one new day unlocks per calendar day; an unfinished day carries over.
import { DAYS, stageForDay } from "./stages.js";

export const VERSION = 1;

export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function dayDiff(a, b) {
  const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function newJourney(today = localDate()) {
  return {
    version: VERSION,
    startedOn: today,
    day: 1,
    assignment: null,
    routePick: null, // { day, kind, routeId } when the rider chose a route instead of the random one
    lastCompletedOn: null,
    ridden: [],
    rides: [],
    settings: { units: "km", keepAwake: true, buildings: true, rideGlass: false, reminder: false, rideView: "map", sky: "live", sound: false },
    account: null, // { id, name, givenName, email, photo } from Google sign-in
  };
}

export function isValidJourney(j) {
  return (
    j && j.version === VERSION && typeof j.startedOn === "string" &&
    Number.isInteger(j.day) && j.day >= 1 && j.day <= DAYS + 1 &&
    Array.isArray(j.ridden) && Array.isArray(j.rides) && j.settings && typeof j.settings === "object"
  );
}

// What the Today screen should show.
export function todayStatus(j, today = localDate()) {
  if (j.day > DAYS) return { kind: "finished", day: DAYS };
  if (j.lastCompletedOn === today) return { kind: "done", day: j.day - 1, nextDay: j.day };
  return { kind: "ride", day: j.day, stage: stageForDay(j.day), assignment: j.assignment };
}

// A random route from the pool, avoiding ones already ridden while there are others left.
export function drawRoute(pool, ridden = [], random = Math.random) {
  if (!pool.length) throw new Error("No routes for this stage");
  const choices = routeChoices(pool, ridden);
  return choices[Math.floor(random() * choices.length) % choices.length];
}

// Picks today's route if none is assigned. `pool` is the stage's routes; `random` returns [0,1).
export function assign(j, pool, today = localDate(), random = Math.random) {
  const status = todayStatus(j, today);
  if (status.kind !== "ride") return j;
  if (j.assignment && j.assignment.day === j.day) return j;
  const route = drawRoute(pool, j.ridden, random);
  return { ...j, assignment: { day: j.day, routeId: route.id, assignedOn: today } };
}

// Routes the rider may choose from instead of the random one: the same pool, minus ridden ones.
export function routeChoices(pool, ridden = []) {
  const fresh = pool.filter((r) => !ridden.includes(r.id));
  return fresh.length ? fresh : pool;
}

// An optional choice for the current day. The random draw stays in `assignment`, so clearing the
// choice (routeId = null) brings back the same route rather than drawing a new one, and the next
// day is random again without the rider doing anything.
export function pickRoute(j, routeId, today = localDate()) {
  const { kind } = todayStatus(j, today);
  return { ...j, routePick: routeId ? { day: j.day, kind, routeId } : null };
}
export function pickedRoute(j, today = localDate()) {
  const p = j.routePick;
  return p && p.day === j.day && p.kind === todayStatus(j, today).kind ? p.routeId : null;
}
// The route to ride today: the rider's choice if there is one, otherwise the random draw.
export function todaysRoute(j, today = localDate()) {
  return pickedRoute(j, today) || (j.assignment?.day === j.day ? j.assignment.routeId : null);
}

// Records a ride. Only a completed real ride advances the journey.
export function recordRide(j, ride, today = localDate()) {
  if (ride.demo) return j; // simulated rides never touch the journey, streak, totals or stamps
  const rides = [ride, ...j.rides];
  if (!ride.completed || !j.assignment || ride.routeId !== todaysRoute(j, today))
    return { ...j, rides };
  return {
    ...j,
    rides,
    day: j.day + 1,
    assignment: null,
    routePick: null,
    lastCompletedOn: today,
    ridden: j.ridden.includes(ride.routeId) ? j.ridden : [...j.ridden, ride.routeId],
  };
}

// Consecutive calendar days, ending today or yesterday, with a completed journey day.
export function streak(j, today = localDate()) {
  const days = [...new Set(j.rides.filter((r) => r.completed).map((r) => r.on))].sort().reverse();
  if (!days.length) return 0;
  if (dayDiff(days[0], today) > 1) return 0;
  let n = 1;
  for (let i = 1; i < days.length; i++) {
    if (dayDiff(days[i], days[i - 1]) === 1) n++;
    else break;
  }
  return n;
}
export function longestStreak(j) {
  const days = [...new Set(j.rides.filter((r) => r.completed).map((r) => r.on))].sort();
  let best = 0, run = 0;
  days.forEach((d, i) => {
    run = i && dayDiff(days[i - 1], d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export function totals(j) {
  const real = j.rides;
  const done = real.filter((r) => r.completed);
  return {
    meters: real.reduce((s, r) => s + r.meters, 0),
    seconds: real.reduce((s, r) => s + r.seconds, 0),
    topSpeed: real.reduce((s, r) => Math.max(s, r.peakSpeed || 0), 0),
    daysDone: done.length,
    countries: new Set(done.map((r) => r.country)).size,
    cities: done.map((r) => ({ city: r.city, country: r.country, at: r.start })).reverse(),
  };
}

// Distance per weekday (Mon..Sun) for the week containing `today`.
export function week(j, today = localDate()) {
  const [y, m, d] = today.split("-").map(Number);
  const now = new Date(y, m - 1, d);
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    const key = localDate(day);
    return {
      key,
      today: key === today,
      meters: j.rides.filter((r) => r.on === key).reduce((s, r) => s + r.meters, 0),
    };
  });
}
