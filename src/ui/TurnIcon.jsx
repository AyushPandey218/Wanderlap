import { ArrowUp, ArrowUpLeft, ArrowUpRight, CornerUpLeft, CornerUpRight, RotateCcw, Flag, RefreshCw } from "lucide-react";
export default function TurnIcon({ step, size = 30 }) {
  const m = step?.modifier || "";
  let Icon = ArrowUp;
  if (step?.type === "arrive") Icon = Flag;
  else if (["roundabout", "rotary", "roundabout turn", "exit roundabout", "exit rotary"].includes(step?.type)) Icon = RefreshCw;
  else if (m === "uturn") Icon = RotateCcw;
  else if (m === "slight left") Icon = ArrowUpLeft;
  else if (m === "slight right") Icon = ArrowUpRight;
  else if (m.includes("left")) Icon = CornerUpLeft;
  else if (m.includes("right")) Icon = CornerUpRight;
  return <Icon size={size} strokeWidth={2.4} aria-hidden="true" />;
}
