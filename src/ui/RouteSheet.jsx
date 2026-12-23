import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import Sheet from "./Sheet.jsx";
import { loadStage } from "../journey/routes.js";
import { routeChoices } from "../journey/journey.js";
import { dist } from "../lib/format.js";

// Optional: choose today's route from the stage's pool. Closing it keeps the random route.
export default function RouteSheet({ stage, ridden, current, units, onPick, onClose }) {
  const [routes, setRoutes] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    loadStage(stage).then((pool) => alive && setRoutes(routeChoices(pool, ridden))).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [stage]);
  return (
    <Sheet title="Choose a route" onClose={onClose}>
      <p className="muted">Only for today, from Stage {stage}. Tomorrow’s route is random again.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="route-list">
        {routes.map((r) => (
          <li key={r.id}>
            <button className={`row-button ${r.id === current ? "on" : ""}`} aria-current={r.id === current || undefined} onClick={() => onPick(r.id)}>
              <span className="grow"><b>{r.city}, {r.country}</b><span className="muted small">{r.name} · {dist(r.length, units, 1).value} {units}</span></span>
              {r.id === current && <Check size={18} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
