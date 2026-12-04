// Route titles: the street ridden longest, preferring names a Latin-script reader can read.
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}'’-]+$/u;
export function routeTitle(maneuvers, length, city) {
  const totals = new Map();
  maneuvers.forEach((m, i) => {
    const end = maneuvers[i + 1]?.at ?? length;
    if (m.name) totals.set(m.name, (totals.get(m.name) || 0) + Math.max(0, end - m.at));
  });
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const latin = ranked.find((n) => LATIN.test(n));
  return { name: latin || `${city} ride`, localName: !latin && ranked[0] ? ranked[0] : undefined };
}
