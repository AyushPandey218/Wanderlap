// An ink passport stamp for a country. Text follows the ring; date and Day sit in the middle.
export default function Stamp({ stamp, size = 108, className = "" }) {
  const { country, city, day, date, ink, tilt, shape } = stamp;
  const id = `arc-${country.replace(/\W+/g, "")}`;
  const when = date ? new Date(date + "T00:00").toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "2-digit" }).toUpperCase() : "";
  const name = country.toUpperCase();
  const fs = Math.min(10.5, 118 / Math.max(6, name.length));
  return (
    <svg className={`stamp ${className}`} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`${country} stamp, ${city}, day ${day}`} style={{ transform: `rotate(${tilt}deg)` }}>
      <g fill="none" stroke={ink} strokeOpacity="0.9">
        {shape === 0 && (<><circle cx="60" cy="60" r="54" strokeWidth="3.5" /><circle cx="60" cy="60" r="47" strokeWidth="1.2" /></>)}
        {shape === 1 && (<><rect x="7" y="7" width="106" height="106" rx="22" strokeWidth="3.5" /><rect x="14" y="14" width="92" height="92" rx="16" strokeWidth="1.2" /></>)}
        {shape === 2 && (<><ellipse cx="60" cy="60" rx="55" ry="46" strokeWidth="3.5" /><ellipse cx="60" cy="60" rx="48" ry="39" strokeWidth="1.2" /></>)}
      </g>
      <defs>
        <path id={id} d={shape === 2 ? "M25 64 A35 28 0 0 1 95 64" : "M27 62 A33 33 0 0 1 93 62"} />
      </defs>
      <text fill={ink} fontFamily="Inter Variable, Inter, sans-serif" fontWeight="800" fontSize={fs} letterSpacing="1.2">
        <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{name}</textPath>
      </text>
      <text x="60" y="68" textAnchor="middle" fill={ink} fontFamily="Inter Variable, Inter, sans-serif" fontWeight="800" fontSize="16" letterSpacing="-0.5">DAY {day}</text>
      <line x1="34" y1="75" x2="86" y2="75" stroke={ink} strokeOpacity="0.6" strokeWidth="1" />
      <text x="60" y="85" textAnchor="middle" fill={ink} fillOpacity="0.85" fontFamily="Inter Variable, Inter, sans-serif" fontWeight="600" fontSize="8.5" letterSpacing="1">{when}</text>
      <text x="60" y="96" textAnchor="middle" fill={ink} fillOpacity="0.7" fontFamily="Inter Variable, Inter, sans-serif" fontWeight="600" fontSize="7.5">{city.length > 16 ? city.slice(0, 15) + "…" : city}</text>
    </svg>
  );
}
