import { useEffect } from "react";
import { Bluetooth, Loader2 } from "lucide-react";
import Sheet from "./Sheet.jsx";

export default function ConnectSheet({ bike, onClose, onConnected, onDemo }) {
  useEffect(() => {
    if (bike.status === "connected") onConnected();
  }, [bike.status]);
  const scanning = bike.status === "scanning" || bike.status === "connecting";
  return (
    <Sheet title="Connect your bike" onClose={onClose}>
      <p className="muted">Turn on your bike and pedal once so it wakes up. Wanderlap looks for bikes that use the standard fitness-machine (FTMS) Bluetooth service.</p>
      {bike.devices.length > 0 && (
        <ul className="device-list">
          {bike.devices.map((d) => (
            <li key={d.deviceId}>
              <button className="row-button" onClick={() => bike.connectNative(d)}>
                <Bluetooth size={18} aria-hidden="true" />
                <span>{d.name || "Unnamed bike"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {bike.error && <p className="error" role="alert">{bike.error}</p>}
      <div className="sheet-actions">
        <button className="primary" onClick={bike.connect} disabled={scanning}>
          {scanning ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <Bluetooth size={18} aria-hidden="true" />}
          {bike.status === "scanning" ? "Searching…" : bike.status === "connecting" ? "Connecting…" : "Search for bikes"}
        </button>
        {onDemo && <button className="secondary" onClick={onDemo}>No bike? Use Demo Mode</button>}
      </div>
    </Sheet>
  );
}
