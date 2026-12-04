import { useState } from "react";
import { UserRound } from "lucide-react";

// Google profile photo when signed in, else the first initial, else a person icon.
export default function Avatar({ account, size = 44 }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (account?.photo && !broken)
    return <img className="avatar-img" src={account.photo} alt="" style={style} referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  const initial = (account?.givenName || account?.name || "").trim()[0];
  return (
    <span className="avatar-fallback" style={style} aria-hidden="true">
      {initial ? initial.toUpperCase() : <UserRound size={size * 0.48} />}
    </span>
  );
}
