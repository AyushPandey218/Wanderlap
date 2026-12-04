// Time for each whole km (or mile) and the leftover part, from the 5-second samples.
export function splits(samples, unit = 1000) {
  const out = [];
  if (samples.length < 2) return out;
  let mark = unit, prevT = 0, prevD = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    while (b.d >= mark && b.d > a.d) {
      const t = a.t + ((mark - a.d) / (b.d - a.d)) * (b.t - a.t);
      out.push({ n: out.length + 1, meters: unit, seconds: t - prevT, full: true });
      prevT = t; prevD = mark; mark += unit;
    }
  }
  const last = samples.at(-1);
  if (last.d - prevD > unit * 0.05) out.push({ n: out.length + 1, meters: last.d - prevD, seconds: last.t - prevT, full: false });
  return out;
}
