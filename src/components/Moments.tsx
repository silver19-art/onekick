"use client";
import { useState } from "react";
import { home, send, Sheet } from "./Sheets";
import { KINDS, type Kind, type Moment } from "@/lib/moments";
import { windSpeed, windWords } from "@/lib/rules";

const Stars = ({ n, label }: { n: number; label?: boolean }) => (
  <span className="stars" role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? "on" : ""}>★</i>)}{label && <small>{n ? "" : " not made yet"}</small>}</span>
);
const weather = (m: Moment) => [m.temp, windSpeed(m.cond) >= 2 ? `${windSpeed(m.cond)} mph, ${windWords(m.cond).toLowerCase()}` : "", m.cond.sky === "snow" ? "snow" : ""].filter(Boolean).join(", ");

const share = (s: { kicks: number; makes: number }) => `${Math.round((s.makes / s.kicks) * 100)}% of ${s.kicks.toLocaleString()} ${s.kicks === 1 ? "player" : "players"}`;
export function Moments({ list, stars, week, onPick, onClose }: { list: Moment[]; stars: Record<string, number>; week: { m: Moment; stats: { kicks: number; makes: number } | null }; onPick: (m: Moment) => void; onClose: () => void }) {
  const [kind, go] = useState<Kind>("long"), total = Object.values(stars).reduce((a, b) => a + b, 0), w = week.m;
  return (
    <Sheet title="Famous moments" onClose={onClose}>
      <p className="lead">Real kicks from history, same distance, score, clock and weather. Make them for stars. {total > 0 && <b>{total} of {list.length * 3} stars.</b>}</p>
      <button className="weekly" onClick={() => onPick(w)}>
        <small>Moment of the week</small>
        <b>{w.title}</b>
        <span>{w.kicker}, {w.yards} yards. {week.stats?.kicks ? `${share(week.stats)} made it so far.` : "Be the first to try it this week."}</span>
      </button>
      <div className="tabs four">{KINDS.map((k) => <button key={k.id} aria-pressed={kind === k.id} onClick={() => go(k.id)}>{k.name}</button>)}</div>
      <ul className="moments">
        {list.filter((m) => m.kind === kind).map((m) => (
          <li key={m.id}><button onClick={() => onPick(m)}>
            <span className="yd">{m.yards}<small>yd</small></span>
            <span><b>{m.title}</b>{m.kicker}, {m.when}. {m.us < m.them ? `Down ${m.them - m.us}` : m.us === m.them ? "Tied" : "Up"}, {m.clock} left{weather(m) ? `. ${weather(m)}` : ""}.</span>
            <Stars n={stars[m.id] ?? 0} />
          </button></li>
        ))}
      </ul>
      <p className="next">Teams are left unnamed on purpose.</p>
    </Sheet>
  );
}

export function MomentBar({ m, said, iced, week, onSnap, onList, onExit }: { m: Moment; said: { made: boolean; stars: number; text: string } | null; iced: boolean; week: { kicks: number; makes: number } | null; stars: number; onSnap: () => void; onList: () => void; onExit: () => void }) {
  return (
    <div className="bench career moment">
      {iced && <p className="flash no" role="status"><b>Timeout!</b>They iced you before the snap, so that one doesn&apos;t count. Line it up again.</p>}
      {!iced && said && <p className={`flash ${said.made ? "yes" : "no"}`} role="status"><b>{said.made ? (said.stars === 3 ? "Perfect!" : "It's good!") : "No good"} {said.made && <Stars n={said.stars} />}</b>{said.text}{week?.kicks ? ` Moment of the week: ${share(week)} made it.` : ""}</p>}
      <p className="split"><b>{m.title}</b><span>{m.when}</span></p>
      <p>{`You're ${m.kicker}. `}{m.yards} yards. {m.stake}{weather(m) ? ` ${weather(m)[0].toUpperCase()}${weather(m).slice(1)}.` : ""}</p>
      <p className="real"><b>What really happened:</b> {said ? m.real : "Make your kick to find out."}</p>
      <button className="main wide" onClick={onSnap}>{said && !iced ? "Try again" : "Snap the ball"}</button>
      <div className="row"><button onClick={onList}>All moments</button>{said && <ShareMoment m={m} said={said} />}<button onClick={onExit}>Exit</button></div>
    </div>
  );
}

function ShareMoment({ m, said }: { m: Moment; said: { made: boolean; stars: number } }) {
  const [w, say] = useState("");
  const text = [`One Kick famous moments 🏈`, `${m.title}: ${m.kicker}, ${m.when}, ${m.yards} yards`, said.made ? `✅ Made it ${"★".repeat(said.stars)}${m.realMade ? "" : `. ${m.kicker} missed it.`}` : `❌ Missed${m.realMade ? `. ${m.kicker} made it.` : `, just like ${m.kicker}.`}`, home()].filter(Boolean).join("\n");
  return <button onClick={() => send(text, say)}>{w || "Share"}</button>;
}
