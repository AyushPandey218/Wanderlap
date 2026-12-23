// Cinema Story: a ride told in four chapters, one for each quarter of the route. A chapter is
// about a sight in that quarter. Where there is none it is about the road itself, using only what
// the route data says, so nothing is made up.
import { instruction } from "../ride/navigation.js";
import { PRIORITY } from "../journey/landmarks.js";
import { dist, short } from "../lib/format.js";

export const CHAPTERS = 4;

// The street that takes up most of a stretch, and the turn that ends it.
function mainStreet(route, from, to) {
  let best = null;
  route.maneuvers.forEach((m, i) => {
    const next = route.maneuvers[i + 1], length = Math.min(to, next?.at ?? route.length) - Math.max(from, m.at);
    if (length > 0 && m.type !== "arrive" && (!best || length > best.length)) best = { name: m.name || "", length, next };
  });
  return best;
}

function roadBeat(route, i, from, to, units) {
  const street = mainStreet(route, from, to), on = street?.name;
  if (i === 0) {
    return { kind: "Opening", title: route.city, text: `${dist(route.length, units, 1).value} ${units} through ${route.city}, ${route.country}.${on ? ` It begins on ${on}.` : ""}` };
  }
  if (i === CHAPTERS - 1) {
    return { kind: "Finale", title: "The last stretch", text: `${on ? `${on} leads` : "The road leads"} to the finish of ${route.name}.` };
  }
  const { next } = street || {};
  const then = !next ? "" : next.type === "arrive" ? " Next: the finish." : ` Next: ${instruction(next).toLowerCase()}${next.name ? ` onto ${next.name}` : ""}.`;
  return { kind: "On the road", title: on || "Cycle path", text: `${short(street?.length || to - from, units)} ${on ? "along this street" : "on a path without a name"}.${then}` };
}

// → [{ from, to, at, kind, title, text, source }], always CHAPTERS long. `at` is where the sight
// stands, or null for a chapter about the road.
export function storyBeats(route, landmarks = [], units = "km") {
  return Array.from({ length: CHAPTERS }, (_, i) => {
    const from = (route.length * i) / CHAPTERS, to = (route.length * (i + 1)) / CHAPTERS;
    const sight = landmarks
      .filter((l) => l.at >= from && l.at < to)
      .sort((a, b) => !!b.story - !!a.story || (PRIORITY[b.kind] || 0) - (PRIORITY[a.kind] || 0) || a.at - b.at)[0];
    if (!sight) return { from, to, at: null, source: null, ...roadBeat(route, i, from, to, units) };
    return { from, to, at: sight.at, kind: sight.kind, title: sight.name, text: sight.story || sight.desc || "", source: "Wikipedia" };
  });
}

export const chapterAt = (beats, meters) => Math.max(0, beats.filter((b) => meters >= b.from).length - 1);
