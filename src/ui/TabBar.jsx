import { Sun, Globe2, BarChart3, UserRound } from "lucide-react";
import { Glass } from "../glass/Glass.jsx";

const TABS = [
  ["today", "Today", Sun],
  ["journey", "Journey", Globe2],
  ["stats", "Stats", BarChart3],
  ["profile", "Profile", UserRound],
];
export default function TabBar({ tab, onChange }) {
  const index = TABS.findIndex(([id]) => id === tab);
  return (
    <Glass as="nav" className="tabbar" aria-label="Sections" tint={0.45} refraction={18} z={10}>
      <span className="tab-pill" aria-hidden="true" style={{ transform: `translateX(${index * 100}%)` }} />
      {TABS.map(([id, label, Icon]) => (
        <button key={id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => onChange(id)}>
          <Icon size={21} strokeWidth={2} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </Glass>
  );
}
