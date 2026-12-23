// One choice out of a few, as a row of small buttons. options: [[value, label], …]
export default function Segmented({ label, options, value, onChange, className = "" }) {
  return (
    <div className={`segmented ${className}`} role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? "on" : ""} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}
