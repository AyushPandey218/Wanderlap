import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as NativeApp } from "@capacitor/app";
import { KeepAwake } from "@capacitor-community/keep-awake";
import { advanceScaled, baseline, emptyRide } from "./ride.js";
import { fastForward } from "../bike/demoBike.js";

const STALE_MS = 4000;
const fresh = (bike) => bike.status === "connected" && bike.data.receivedAt && Date.now() - bike.data.receivedAt < STALE_MS;

export function hasHeartRate(data, now = Date.now()) {
  return Number.isFinite(data.heartRate) && data.heartRate > 0 &&
    (data.heartRateAt == null ? data.receivedAt == null : now - data.heartRateAt < STALE_MS);
}

export function buildSample(ride, data = {}, isFresh = true) {
  const sample = {
    t: ride.seconds,
    d: ride.meters,
    s: isFresh ? data.speed || 0 : 0,
    c: data.cadence !== undefined && data.cadence !== null ? Math.round(data.cadence) : null,
    p: data.power !== undefined && data.power !== null ? Math.max(0, Math.round(data.power)) : null,
  };
  if (isFresh && hasHeartRate(data)) {
    sample.h = Math.round(data.heartRate);
  }
  return sample;
}

export function computeAvgHeartRate(samples = []) {
  let sum = 0;
  let count = 0;
  for (const x of samples) {
    if (typeof x?.h === "number" && Number.isFinite(x.h) && x.h > 0) {
      sum += x.h;
      count++;
    }
  }
  return count ? Math.round(sum / count) : null;
}

async function awake(on) {
  try {
    if (Capacitor.isNativePlatform()) await (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
    else if (on && navigator.wakeLock) awake.lock = await navigator.wakeLock.request("screen");
    else if (!on) await awake.lock?.release();
  } catch {}
}

// Drives one ride: bike readings move the rider along the route.
export const COUNTDOWN = 5;

export function useRide({ bike, route, settings, onFinish, onCancel }) {
  const [phase, setPhase] = useState("idle"); // idle | countdown | riding | paused
  const [count, setCount] = useState(0);
  const [ride, setRide] = useState(emptyRide);
  const [notice, setNotice] = useState("");
  const stats = useRef({ cadence: 0, power: 0, heartRate: 0, heartRateSamples: 0, energy: null, samples: 0 });
  const simulated = useRef(false); // fixed at the start, so switching bikes can't turn a demo into a real ride
  const trace = useRef([]); // one sample every 5 s: { t, d, s, c, p, h? }
  const r = useRef({});
  Object.assign(r.current, { phase, ride, bike, route, settings, onFinish, onCancel });

  useEffect(() => {
    let previous = performance.now();
    const timer = setInterval(() => {
      const nowPerf = performance.now(), dt = (nowPerf - previous) / 1000;
      previous = nowPerf;
      const c = r.current;
      if (c.phase !== "riding") return;
      const now = Date.now();
      if (!fresh(c.bike) || dt > 5) {
        setPhase("paused");
        setNotice("Paused — the bike stopped sending readings. Pedal or reconnect, then resume.");
        return;
      }
      const data = c.bike.data;
      const s = stats.current;
      if (data.cadence !== undefined) {
        s.samples++;
        s.cadence += data.cadence;
        s.power += Math.max(0, data.power || 0);
        if (Number.isFinite(data.energy)) s.energy = data.energy;
      }
      if (hasHeartRate(data, now)) {
        s.heartRate += data.heartRate;
        s.heartRateSamples++;
      }
      setRide((prev) => advanceScaled(prev, data, dt, now, c.bike.timeScale));
    }, 250);
    const hide = () => {
      if (document.hidden && r.current.phase === "riding") {
        setPhase("paused");
        setNotice("Paused while the app was in the background.");
      }
    };
    document.addEventListener("visibilitychange", hide);
    let sub;
    if (Capacitor.isNativePlatform())
      NativeApp.addListener("appStateChange", ({ isActive }) => !isActive && hide()).then((s) => (sub = s));
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      sub?.remove();
    };
  }, []);

  // Countdown: 5…1, then GO. Distance is measured from the moment it ends.
  useEffect(() => {
    if (phase !== "countdown") return;
    if (count <= 0) {
      const c = r.current;
      setRide(baseline(emptyRide(), c.bike.data));
      setPhase("riding");
      try { navigator.vibrate?.([60, 40, 120]); } catch {}
      return;
    }
    try { navigator.vibrate?.(25); } catch {}
    const t = setTimeout(() => setCount((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, count]);

  // Finish automatically at the end of the route.
  useEffect(() => {
    if (phase === "riding" && route && ride.meters >= route.length) finish(true);
  }, [ride.meters, phase]);

  useEffect(() => {
    const on = phase !== "idle" && settings.keepAwake;
    awake(on);
    return () => awake(false);
  }, [phase, settings.keepAwake]);

  // Record a sample every 5 s of riding time.
  useEffect(() => {
    if (phase !== "riding") return;
    const t = trace.current, last = t.at(-1);
    if (last && ride.seconds - last.t < 5) return;
    t.push(buildSample(ride, bike.data, fresh(bike)));
  }, [ride.seconds, phase]);

  function start() {
    if (!fresh(bike)) return false;
    stats.current = { cadence: 0, power: 0, heartRate: 0, heartRateSamples: 0, energy: null, samples: 0 };
    trace.current = [];
    simulated.current = !!bike.demo;
    setRide(emptyRide());
    setNotice("");
    setCount(COUNTDOWN);
    setPhase("countdown");
    return true;
  }
  function cancel() {
    r.current.phase = "idle";
    setPhase("idle");
    setCount(0);
    r.current.onCancel?.();
  }
  function pause() {
    setPhase("paused");
    setNotice("");
  }
  function resume() {
    if (!fresh(bike)) {
      setNotice("Waiting for the bike. Pedal or reconnect, then resume.");
      return false;
    }
    setRide((prev) => baseline(prev, bike.data));
    setNotice("");
    setPhase("riding");
    return true;
  }
  // Demo only: jump to the end of the route and finish it.
  function skipToFinish() {
    const c = r.current;
    if (!c.bike.demo || c.phase === "idle" || c.phase === "countdown") return;
    const rest = fastForward(c.ride, c.route.length), s = stats.current;
    s.samples += rest.sums.samples;
    s.cadence += rest.sums.cadence;
    s.power += rest.sums.power;
    s.heartRate += rest.sums.heartRate;
    s.heartRateSamples += rest.sums.samples;
    trace.current.push(...rest.samples);
    c.ride = rest.ride;
    finish(true);
  }
  function finish(completed = false) {
    const c = r.current;
    if (c.phase === "idle") return;
    if (c.phase === "countdown") return cancel();
    const s = stats.current;
    const meters = Math.min(c.ride.meters, c.route.length);
    const samples = [...trace.current, buildSample({ ...c.ride, meters }, c.bike.data, fresh(c.bike))];
    const avgHeartRate = s.heartRateSamples ? Math.round(s.heartRate / s.heartRateSamples) : computeAvgHeartRate(samples);
    const record = {
      id: crypto.randomUUID(),
      routeId: c.route.id,
      name: c.route.name,
      city: c.route.city,
      country: c.route.country,
      start: c.route.points[0],
      date: new Date().toISOString(),
      meters,
      seconds: c.ride.seconds,
      peakSpeed: c.ride.peakSpeed,
      avgCadence: s.samples ? Math.round(s.cadence / s.samples) : null,
      avgPower: s.samples ? Math.round(s.power / s.samples) : null,
      avgHeartRate,
      energy: s.energy,
      completed,
      samples,
      ...(simulated.current ? { demo: true } : {}),
    };
    r.current.phase = "idle";
    setPhase("idle");
    c.onFinish(record);
  }
  return { phase, count, cancel, ride, notice, start, pause, resume, finish, skipToFinish, fresh: fresh(bike) };
}
