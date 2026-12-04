import { haversine, routePosition } from "./ride.js";

// Maneuvers and rider position share the same cumulative geometry distance.
export function prepareNavigation(raw) {
  const points = [],
    maneuvers = [];
  let distance = 0;
  raw.steps.forEach((step, index) => {
    const first = step.points[0];
    if (!first) throw new Error("Route step has no geometry");
    if (!points.length) points.push(first);
    else if (haversine(points.at(-1), first) > 0.01) {
      distance += haversine(points.at(-1), first);
      points.push(first);
    }
    if (
      (step.type !== "arrive" || index === raw.steps.length - 1) &&
      (step.type !== "depart" || index === 0)
    )
      maneuvers.push({ ...step, points: undefined, at: distance });
    for (const point of step.points.slice(1)) {
      const segment = haversine(points.at(-1), point);
      if (segment > 0.01) {
        distance += segment;
        points.push(point);
      }
    }
  });
  if (points.length < 2 || distance <= 0) throw new Error("Route is empty");
  return { points, maneuvers, length: distance };
}
export function instruction(step) {
  if (!step) return "Continue ahead";
  if (step.type === "arrive") return "Finish your route";
  if (step.type === "depart") return "Head out";
  if (["roundabout", "rotary", "roundabout turn"].includes(step.type))
    return step.exit ? `Take exit ${step.exit}` : "Enter the roundabout";
  if (step.modifier === "uturn") return "Make a U-turn";
  if (step.modifier === "slight left") return "Keep left";
  if (step.modifier === "slight right") return "Keep right";
  if (step.modifier.includes("left")) return "Turn left";
  if (step.modifier.includes("right")) return "Turn right";
  return "Continue straight";
}
export function navigationAt(route, meters) {
  const progress = Math.max(0, Math.min(meters, route.length));
  const current =
    route.maneuvers.filter((step) => step.at <= progress + 0.5).at(-1) ||
    route.maneuvers[0];
  const upcoming =
    route.maneuvers.find((step) => step.at > progress + 0.5) ||
    route.maneuvers.at(-1);
  return {
    current,
    upcoming,
    instruction: instruction(upcoming),
    turnDistance: Math.max(0, upcoming.at - progress),
    remaining: Math.max(0, route.length - progress),
    street: current.name || "Cycle path",
    nextStreet:
      upcoming.name ||
      (upcoming.type === "arrive" ? "Destination" : "Cycle path"),
  };
}
export function headingAt(points, meters) {
  const a = routePosition(points, Math.max(0, meters - 4)).position;
  const b = routePosition(points, meters + 12).position;
  const rad = Math.PI / 180,
    d = (b[1] - a[1]) * rad;
  return (
    (Math.atan2(
      Math.sin(d) * Math.cos(b[0] * rad),
      Math.cos(a[0] * rad) * Math.sin(b[0] * rad) -
        Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos(d)
    ) /
      rad +
      360) %
    360
  );
}
export function distanceLabel(meters) {
  if (meters < 8) return "Now";
  return meters < 1000
    ? `${Math.max(10, Math.round(meters / 10) * 10)} m`
    : `${(meters / 1000).toFixed(1)} km`;
}
