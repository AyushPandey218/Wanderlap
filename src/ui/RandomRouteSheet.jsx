import { useEffect, useState } from "react";
import { Shuffle } from "lucide-react";
import Sheet from "./Sheet.jsx";
import { loadStage } from "../journey/routes.js";
import { drawPool } from "../journey/journey.js";

// The daily route setting. It shows where the route comes from; there is no way to pick one.
export default function RandomRouteSheet({ stage, ridden, onClose }) {
  const [pool, setPool] = useState(null);
  useEffect(() => {
    let alive = true;
    loadStage(stage).then((p) => alive && setPool(p)).catch(() => {});
    return () => { alive = false; };
  }, [stage]);
  return (
    <Sheet title="Daily route" onClose={onClose}>
      <div className="random-setting">
        <Shuffle size={20} aria-hidden="true" />
        <div className="grow"><b>Random every day</b><span className="muted small">Drawn from the Stage {stage} route pool</span></div>
        <span className="random-on">Always on</span>
      </div>
      <p className="muted">
        {pool && `${drawPool(pool, ridden).length} of ${pool.length} routes are in the draw. `}
        Each day gets one route. It stays the same until you finish it, and routes can’t be picked.
      </p>
    </Sheet>
  );
}
