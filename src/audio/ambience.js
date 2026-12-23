// Weather soundscape made entirely with the Web Audio API: filtered noise, no recordings, so there
// is nothing to download or license. Each layer is a looped buffer through a filter and a gain.
import { useEffect, useRef } from "react";

const LOOP_SECONDS = 5;
const FADE = 0.6;

// Loudness of every layer for a sky and a riding speed. `rain` is the steady hiss, `drops` the
// single drops close by, `wind` moves with the weather and the rider, `road` is tyre noise.
const LAYERS = {
  clear: { rain: 0, drops: 0, wind: 0.05 },
  cloudy: { rain: 0, drops: 0, wind: 0.12 },
  drizzle: { rain: 0.1, drops: 0.16, wind: 0.07 },
  rain: { rain: 0.3, drops: 0.26, wind: 0.09 },
  storm: { rain: 0.42, drops: 0.3, wind: 0.24 },
  snow: { rain: 0, drops: 0, wind: 0.15 },
};
export function mixFor(sky, speedKmh = 0) {
  const base = LAYERS[sky] || LAYERS.clear;
  const pace = Math.max(0, Math.min(1, (speedKmh || 0) / 45));
  const wet = base.rain > 0 ? 1.5 : sky === "snow" ? 0.5 : 1; // tyres hiss on a wet road, snow muffles them
  return { ...base, wind: base.wind + 0.12 * pace * pace, road: 0.09 * pace * wet };
}

// Scales a buffer so its loudest sample is 0.9: the layer gains alone then set the volume.
function normalised(data) {
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  if (peak) for (let i = 0; i < data.length; i++) data[i] *= 0.9 / peak;
  return data;
}

// Pink-ish noise whose end is blended into its start, so the loop has no click.
export function noiseLoop(rate, seconds = LOOP_SECONDS, random = Math.random) {
  const length = Math.floor(rate * seconds), blend = Math.floor(rate * 0.25);
  const raw = new Float32Array(length + blend);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = random() * 2 - 1;
    a = 0.997 * a + 0.03 * white;
    b = 0.963 * b + 0.075 * white;
    c = 0.57 * c + 0.25 * white;
    raw[i] = a + b + c + 0.18 * white;
  }
  const out = raw.slice(0, length);
  for (let i = 0; i < blend; i++) {
    const t = i / blend;
    out[i] = raw[i] * Math.sqrt(t) + raw[length + i] * Math.sqrt(1 - t);
  }
  return normalised(out);
}

// Short falling "plips" scattered over the loop; ones near the end wrap round to the start.
export function dropLoop(rate, seconds = LOOP_SECONDS, perSecond = 26, random = Math.random) {
  const length = Math.floor(rate * seconds), out = new Float32Array(length);
  for (let n = 0; n < perSecond * seconds; n++) {
    const at = Math.floor(random() * length), pitch = 900 + random() * 2600, loud = 0.08 + 0.3 * random() ** 3;
    const size = Math.floor(rate * (0.012 + random() * 0.03));
    for (let i = 0; i < size; i++) {
      const t = i / rate, fade = Math.exp((-5 * i) / size);
      out[(at + i) % length] += Math.sin(2 * Math.PI * pitch * t * (1 - 0.25 * (i / size))) * fade * loud;
    }
  }
  return normalised(out);
}

export function audioSupported() {
  return typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);
}

export function createAmbience(ctx = new (window.AudioContext || window.webkitAudioContext)()) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const buffer = (data) => {
    const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
    b.copyToChannel(data, 0);
    return b;
  };
  const noise = buffer(noiseLoop(ctx.sampleRate));
  const drops = buffer(dropLoop(ctx.sampleRate));
  const sources = [];
  function layer(source, type, frequency, q, rate = 1) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = source;
    src.loop = true;
    src.playbackRate.value = rate;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start();
    sources.push(src);
    return { gain, filter };
  }
  const layers = {
    rain: layer(noise, "highpass", 1400, 0.4, 1.3),
    drops: layer(drops, "bandpass", 2200, 0.5),
    wind: layer(noise, "lowpass", 420, 1.2, 0.6),
    road: layer(noise, "bandpass", 700, 0.6, 0.9),
  };
  // Slow swell so the wind never sits still.
  const swell = ctx.createOscillator(), depth = ctx.createGain();
  swell.frequency.value = 0.11;
  depth.gain.value = 160;
  swell.connect(depth).connect(layers.wind.filter.frequency);
  swell.start();
  sources.push(swell);

  let closed = false;
  return {
    ctx,
    master,
    async start() {
      await ctx.resume();
      if (!closed) master.gain.setTargetAtTime(1.6, ctx.currentTime, FADE);
    },
    set(sky, speedKmh) {
      for (const [name, value] of Object.entries(mixFor(sky, speedKmh))) layers[name].gain.gain.setTargetAtTime(value, ctx.currentTime, FADE);
    },
    // A crack followed by a long low roll, `delay` seconds after the flash.
    thunder(delay = 1.2) {
      const at = ctx.currentTime + delay, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = noise;
      src.loop = true;
      src.playbackRate.value = 0.5;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(900, at);
      filter.frequency.exponentialRampToValueAtTime(90, at + 3.5);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(1.1, at + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.4, at + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 5);
      src.connect(filter).connect(gain).connect(master);
      src.start(at);
      src.stop(at + 5.1);
    },
    stop() {
      if (closed) return;
      closed = true;
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      setTimeout(() => {
        sources.forEach((s) => { try { s.stop(); } catch {} });
        ctx.close().catch(() => {});
      }, 600);
    },
  };
}

// Plays the soundscape while `on`. Browsers only allow sound after a tap, and starting a ride is one.
export function useAmbience({ on, sky, speed, strikes = 0 }) {
  const ambience = useRef(null);
  useEffect(() => {
    if (!on || !audioSupported()) return;
    let a;
    try { a = createAmbience(); } catch { return; }
    ambience.current = a;
    a.set(sky, speed);
    a.start().catch(() => {});
    const visibility = () => (document.hidden ? a.ctx.suspend() : a.ctx.resume()).catch(() => {});
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      ambience.current = null;
      a.stop();
    };
  }, [on]);
  const pace = Math.round(speed || 0);
  useEffect(() => { ambience.current?.set(sky, pace); }, [sky, pace]);
  useEffect(() => { if (strikes) ambience.current?.thunder(); }, [strikes]);
}
