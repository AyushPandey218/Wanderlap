// Cinema Story: the ride without numbers. Four chapters, the story of the one you are in, and the
// few controls a ride can't do without. "Peek stats" brings the numbers back for a moment.
import { useEffect, useState } from "react";
import { Eye, EyeOff, Pause, Play, Square, Volume2, VolumeX, X } from "lucide-react";
import { chapterAt } from "../story/storyBeats.js";
import { short } from "../lib/format.js";

const PEEK_MS = 6000;

export default function StoryHUD({ beats, meters, units, stats, riding, tag, notice, onReconnect, sound, onSound, onPause, onEnd, onExit }) {
  const index = chapterAt(beats, meters), beat = beats[index];
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => setPeek(false), PEEK_MS);
    return () => clearTimeout(t);
  }, [peek]);
  const away = beat.at === null ? null : beat.at - meters;
  const where = away === null ? "" : away > 40 ? ` · ${short(away, units)} ahead` : away > -40 ? " · you’re here" : " · behind you";

  return (
    <div className="story-hud">
      <div className="story-top">
        <div className="story-chapters">
          <ol aria-hidden="true">
            {beats.map((b, i) => (
              <li key={b.from} className={i < index ? "done" : i === index ? "on" : ""}>
                <span style={i === index ? { transform: `scaleX(${Math.max(0, Math.min(1, (meters - b.from) / (b.to - b.from)))})` } : undefined} />
              </li>
            ))}
          </ol>
          <p>{index + 1}/{beats.length} stories{tag && <b>{tag}</b>}</p>
        </div>
        <button className="round-glass" aria-label="Weather sound" aria-pressed={sound} onClick={onSound}>{sound ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
        <button className="round-glass" aria-label="Leave Cinema Story" onClick={onExit}><X size={20} /></button>
      </div>

      <div className="story-bottom">
        {notice && <p className="hud-notice" role="status">{notice}{onReconnect && <button className="link" onClick={onReconnect}>Reconnect</button>}</p>}
        <article className="story-beat" key={index} aria-live="polite">
          <span className="story-kind">{beat.kind}<span aria-hidden="true">{where}</span></span>
          <h2>{beat.title}</h2>
          {beat.text && <p>{beat.text}</p>}
          {beat.source && <small>From {beat.source}, CC BY-SA</small>}
        </article>
        {peek && (
          <dl className="story-stats" aria-label="Ride stats">
            {stats.map(([label, value, unit]) => <div key={label}><dd>{value}<small> {unit}</small></dd><dt>{label}</dt></div>)}
          </dl>
        )}
        <div className="story-actions">
          <button className="pill-button" onClick={onPause}>
            {riding ? <Pause size={15} fill="currentColor" aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}{riding ? "Pause" : "Resume"}
          </button>
          <button className="pill-button" aria-pressed={peek} onClick={() => setPeek(!peek)}>
            {peek ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}{peek ? "Hide stats" : "Peek stats"}
          </button>
          <button className="round-glass" aria-label="End ride" onClick={onEnd}><Square size={15} fill="currentColor" /></button>
        </div>
      </div>
    </div>
  );
}
