// A simulated indoor bike, so a ride works with no Bluetooth at all (any browser, or Android).
// It has the same shape as useBike(), which keeps the ride loop and the screens unaware of it.
import { useEffect, useMemo, useState } from "react";
import { advanceRide } from "../ride/ride.js";

export const DEMO_NAME = "Demo bike";
// "express" compresses ride time so a Stage 1 route fits a 90-second pitch; "real" is 1:1.
export const EXPRESS_SECONDS = 45;
export const MAX_TIME_SCALE = 10;
const CRUISE_KMH = 26;
const READING_MS = 500;

const wave = (t, period, phase = 0) => Math.sin((t / period) * 2 * Math.PI + phase);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// What the bike reports after `t` seconds of pedalling. Deterministic: same second, same reading.
export function demoReading(t) {
  const warmUp = 1 - Math.exp(-Math.max(0, t) / 4);
  const effort = 0.6 * wave(t, 97) + 0.3 * wave(t, 41, 1.3) + 0.1 * wave(t, 13, 0.4);
  const speed = (CRUISE_KMH + 4.5 * effort) * warmUp;
  return {
    speed: Math.round(speed * 100) / 100,
    cadence: Math.round((84 + 7 * effort) * warmUp * 2) / 2,
    power: Math.round((150 + 48 * effort) * warmUp),
    heartRate: Math.round(clamp(104 + 34 * (1 - Math.exp(-Math.max(0, t) / 150)) + 7 * effort, 60, 190)),
  };
}

export function demoTimeScale(routeLength, pace = "express") {
  if (pace !== "express" || !(routeLength > 0)) return 1;
  return clamp(routeLength / (CRUISE_KMH / 3.6) / EXPRESS_SECONDS, 1, MAX_TIME_SCALE);
}

// Rides the rest of the route in one go ("Skip to the finish"), second by second, so the
// summary, splits and GPX are built from the same kind of samples as a ride watched live.
export function fastForward(ride, routeLength) {
  const samples = [];
  const sums = { samples: 0, cadence: 0, power: 0, heartRate: 0 };
  let last = ride.seconds;
  while (ride.meters < routeLength) {
    // Never start from a standstill, or a skip pressed at second 0 would not move.
    const reading = demoReading(ride.seconds + 1);
    ride = advanceRide(ride, { ...reading, receivedAt: 1, speedAt: 1 }, 1, 1);
    sums.samples++;
    sums.cadence += reading.cadence;
    sums.power += reading.power;
    sums.heartRate += reading.heartRate;
    if (ride.seconds - last >= 5 && ride.meters < routeLength) {
      last = ride.seconds;
      samples.push({ t: ride.seconds, d: ride.meters, s: reading.speed, c: Math.round(reading.cadence), p: reading.power, h: reading.heartRate });
    }
  }
  return { ride: { ...ride, meters: routeLength }, samples, sums };
}

const nothing = async () => {};

export function useDemoBike(active, timeScale = 1) {
  const [data, setData] = useState({});
  useEffect(() => {
    if (!active) return setData({});
    let t = 0, previous = performance.now();
    const read = () => {
      const now = performance.now();
      t += ((now - previous) / 1000) * timeScale;
      previous = now;
      const at = Date.now();
      setData({ ...demoReading(t), receivedAt: at, speedAt: at, heartRateAt: at });
    };
    read();
    const timer = setInterval(read, READING_MS);
    return () => clearInterval(timer);
  }, [active, timeScale]);
  return useMemo(() => ({
    demo: true,
    timeScale,
    status: active ? "connected" : "disconnected",
    name: DEMO_NAME,
    data,
    error: "",
    devices: [],
    connect: nothing,
    connectNative: nothing,
    disconnect: nothing,
    stopScan: nothing,
  }), [active, timeScale, data]);
}
