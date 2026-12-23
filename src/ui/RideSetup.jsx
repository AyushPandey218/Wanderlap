import { Glass } from "../glass/Glass.jsx";
import Segmented from "./Segmented.jsx";
import { SKIES } from "../journey/sky.js";

// Demo Mode switch on the home screen, with the options that only matter while it is on.
export default function RideSetup({ demo, setDemo }) {
  return (
    <Glass as="section" className="card list ride-setup" tint={0.32} aria-label="Demo Mode">
      <label className="setting">
        <span className="setting-copy">Demo Mode<small>{demo.on ? "Simulated bike. Nothing is saved to your journey." : "Try a ride without a bike"}</small></span>
        <input type="checkbox" role="switch" checked={demo.on} onChange={(e) => setDemo({ on: e.target.checked })} />
        <span className="switch" aria-hidden="true" />
      </label>
      {demo.on && (
        <>
          <div className="setting">
            <span>Pace</span>
            <Segmented label="Demo pace" value={demo.pace} onChange={(pace) => setDemo({ pace })} options={[["express", "Fast"], ["real", "Real time"]]} />
          </div>
          <div className="setting">
            <span>View</span>
            <Segmented label="Demo view" value={demo.rideView} onChange={(rideView) => setDemo({ rideView })} options={[["street", "3D street"], ["map", "Map"]]} />
          </div>
          <div className="setting">
            <span>Weather</span>
            <Segmented label="Demo weather" value={demo.sky} onChange={(sky) => setDemo({ sky })} options={SKIES} />
          </div>
          <label className="setting">
            <span>Weather sound</span>
            <input type="checkbox" role="switch" checked={demo.sound} onChange={(e) => setDemo({ sound: e.target.checked })} />
            <span className="switch" aria-hidden="true" />
          </label>
        </>
      )}
    </Glass>
  );
}
