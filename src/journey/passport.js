// Passport: one stamp per country, earned the first time a real ride completes a day there.
const INKS = ["#8fd0ff", "#ff9e7a", "#ffc861", "#7ee0b0", "#c9a6ff", "#ff8fb8"];

function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function stamps(journey) {
  const seen = new Map();
  const rides = journey.rides.filter((r) => r.completed).slice().reverse(); // oldest first
  // Older records don't store the day; completed real rides map 1:1 onto journey days.
  rides.forEach((r, i) => {
    if (!r.country || seen.has(r.country)) return;
    const h = hash(r.country);
    seen.set(r.country, {
      country: r.country,
      city: r.city,
      day: r.day ?? i + 1,
      date: r.on,
      ink: INKS[seen.size % INKS.length],
      tilt: (h % 25) - 12,
      shape: h % 3, // 0 circle, 1 rounded square, 2 oval
    });
  });
  return [...seen.values()];
}

// True when this completed ride earned a new stamp.
export function isNewStamp(journey, record) {
  if (!record.completed) return false;
  return journey.rides.filter((r) => r.completed && r.country === record.country).length === 1;
}
