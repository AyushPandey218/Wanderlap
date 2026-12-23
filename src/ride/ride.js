export function parseFTMS(view) {
  const flags = view.getUint16(0, true);
  const result = {};
  let offset = 2;
  const u16 = () => {
    const n = view.getUint16(offset, true);
    offset += 2;
    return n;
  };
  const i16 = () => {
    const n = view.getInt16(offset, true);
    offset += 2;
    return n;
  };
  if (!(flags & 1)) result.speed = u16() / 100;
  if (flags & 2) u16();
  if (flags & 4) result.cadence = u16() / 2;
  if (flags & 8) u16();
  if (flags & 16) {
    result.distance =
      view.getUint8(offset) +
      view.getUint8(offset + 1) * 256 +
      view.getUint8(offset + 2) * 65536;
    offset += 3;
  }
  if (flags & 32) result.resistance = i16();
  if (flags & 64) result.power = i16();
  if (flags & 128) i16();
  if (flags & 256) {
    result.energy = u16();
    u16();
    view.getUint8(offset);
    offset++;
  }
  if (flags & 512) {
    result.heartRate = view.getUint8(offset);
    offset++;
  }
  if (flags & 1024) {
    view.getUint8(offset);
    offset++;
  }
  if (flags & 2048) result.machineElapsed = u16();
  if (flags & 4096) u16();
  return result;
}

export const emptyRide = () => ({
  meters: 0,
  seconds: 0,
  previousDistance: null,
  peakSpeed: 0,
});
export function baseline(ride, data) {
  return {
    ...ride,
    previousDistance: Number.isFinite(data.distance) ? data.distance : null,
  };
}
export function advanceRide(ride, data, dt, now) {
  if (dt <= 0 || dt > 5 || !data.receivedAt || now - data.receivedAt > 4000)
    return ride;
  const speed =
    now - (data.speedAt || 0) <= 4000 ? Math.max(0, data.speed || 0) : 0;
  let delta = 0;
  let previousDistance = ride.previousDistance;
  if (Number.isFinite(data.distance)) {
    if (previousDistance !== null) {
      const difference = data.distance - previousDistance;
      if (difference >= 0 && difference < 250) delta = difference;
    }
    previousDistance = data.distance;
  } else delta = (speed / 3.6) * dt;
  return {
    meters: ride.meters + delta,
    seconds: ride.seconds + dt,
    previousDistance,
    peakSpeed: Math.max(ride.peakSpeed, speed),
  };
}

// Same as advanceRide, with ride time running `scale` times faster than the clock (demo rides).
// Works in steps of at most a second, because advanceRide treats longer gaps as a lost connection.
export function advanceScaled(ride, data, dt, now, scale = 1) {
  if (scale === 1 || dt <= 0 || dt > 5) return advanceRide(ride, data, dt, now);
  const total = dt * scale, steps = Math.ceil(total);
  for (let i = 0; i < steps; i++) ride = advanceRide(ride, data, total / steps, now);
  return ride;
}

export function haversine(a, b) {
  const r = Math.PI / 180;
  const dlat = (b[0] - a[0]) * r,
    dlng = (b[1] - a[1]) * r;
  return (
    6371000 *
    2 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(dlat / 2) ** 2 +
            Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dlng / 2) ** 2
        )
      )
    )
  );
}
export const routeLength = (points) =>
  points
    .slice(1)
    .reduce((sum, point, i) => sum + haversine(points[i], point), 0);
export function routePosition(points, meters) {
  let remaining = Math.max(0, meters);
  const trail = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const segment = haversine(points[i - 1], points[i]);
    if (remaining <= segment && segment > 0) {
      const t = remaining / segment;
      const position = points[i - 1].map((v, j) => v + (points[i][j] - v) * t);
      return { position, trail: [...trail, position] };
    }
    remaining -= segment;
    trail.push(points[i]);
  }
  return { position: points.at(-1), trail };
}
export function formatTime(seconds) {
  const n = Math.floor(seconds);
  return `${Math.floor(n / 60)
    .toString()
    .padStart(2, "0")}:${(n % 60).toString().padStart(2, "0")}`;
}
