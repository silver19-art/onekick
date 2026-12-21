"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PUBLIC_SITE } from "@/lib/site";
import { crewDo, crews, leaders, setName, type Prefs, type Session } from "@/game/save";
import type { Crew, Kick, Leader, Recent } from "@/lib/store";
import { drawCard, grid, sharePicture } from "./card";
import { BALLS, STADIUMS, RECORD_YARDS, START, type Ball, type Conditions, type Stadium, conditionsFor, scenarioFor, scoreFor, kickerType, distanceFor, gameNumber, msToNextDay, skyWords, windSpeed, windWords } from "@/lib/rules";

export function Wind({ cond }: { cond: Conditions }) {
  const mph = windSpeed(cond), turn = (Math.atan2(cond.windX, -cond.windZ) * 180) / Math.PI;
  return (
    <p className="wind">
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" style={{ transform: `rotate(${mph ? turn : 0}deg)` }}><path d="M12 2 19 13h-4.6v9H9.6v-9H5z" fill="currentColor" /></svg>
      <span><b>{mph} mph</b> {windWords(cond)}<br />{skyWords[cond.sky]}</span>
    </p>
  );
}

export function Sheet({ title, children, onClose, tone }: { title: string; children: ReactNode; onClose: () => void; tone?: string }) {
  const box = useRef<HTMLDialogElement>(null), head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { const d = box.current; if (d && !d.open) { d.showModal(); head.current?.focus(); } }, []);
  return (
    <dialog ref={box} className={`sheet ${tone ?? ""}`} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div>
        <div className="top"><h2 tabIndex={-1} ref={head}>{title}</h2><button className="x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg></button></div>
        {children}
      </div>
    </dialog>
  );
}

const inches = (ft: number) => (ft < 1 ? `${Math.max(1, Math.round(ft * 12))} in` : ft < 10 ? `${ft.toFixed(1)} ft` : `${Math.round(ft)} ft`);
export const headline = (k: Kick) => (k.reason === "blocked" ? "Blocked" : k.made ? (k.hitPost ? "Off the post and in!" : "It's good!") : k.hitPost ? "Off the post" : k.reason === "short" ? "Short" : `Wide ${k.reason}`);
function detail(k: Kick) {
  if (k.made) return k.hitPost ? `${k.yards} yards, and it needed the bounce.` : k.feet < 1.5 ? `${k.yards} yards, with ${inches(k.feet)} to spare.` : `${k.yards} yards, clean through.`;
  if (k.reason === "blocked") return `${k.yards} yards. The rush got there before your swipe.`;
  if (k.hitPost) return `${k.yards} yards, and the post said no.`;
  return `${k.yards} yards, missed by ${inches(k.feet)}.`;
}
export function shareText(k: Kick, streak: number, lost: number, url: string, recent: Recent = []) {
  const c = conditionsFor(k.day);
  const l = [`One Kick #${gameNumber(k.day)} 🏈`, `${k.yards} yards, ${scenarioFor(k.day).tag}`, `${windSpeed(c)} mph wind${c.sky === "clear" ? "" : `, ${skyWords[c.sky].toLowerCase()}`}`];
  if (k.made) l.push(`✅ ${headline(k)} Streak: ${streak}`);
  else l.push(`❌ ${headline(k)}${k.feet ? ` by ${inches(k.feet)}` : ""}.${lost ? ` ${lost}-day streak, gone.` : ""}`);
  l.push(`${scoreFor(k)}/1000, "${kickerType(k)}"`);
  if (recent.length > 1) l.push(grid(recent.slice(-10)));
  if (url) l.push(url);
  return l.join("\n");
}

export function Countdown() {
  const [ms, set] = useState(() => msToNextDay());
  useEffect(() => { const t = setInterval(() => set(msToNextDay()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor(ms / 1000)), p = (n: number) => String(n).padStart(2, "0");
  return <b className="num">{Math.floor(s / 3600)}:{p(Math.floor(s / 60) % 60)}:{p(s % 60)}</b>;
}

/** The link that goes with every share, so friends can tap straight into the game. */
export const home = () => (process.env.NEXT_PUBLIC_DEVICE_ONLY ? "" : PUBLIC_SITE);
export async function send(text: string, say: (s: string) => void) {
  const url = home(), short = url ? text.replace(`\n${url}`, "") : text;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share(url ? { text: short, url } : { text }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(text); say("Copied"); } catch { say("Couldn't copy"); }
  setTimeout(() => say(""), 2000);
}

export function Over(p: { made: number; yards: number; reason: string; record: boolean; best: number; ses: Session; onName: (n: string) => void; onAgain: () => void; onBack: () => void }) {
  const [said, say] = useState("");
  const how = p.reason === "blocked" ? "Blocked" : p.reason === "short" ? "Came up short" : `Wide ${p.reason}`;
  const text = [`One Kick endless 🏈`, `${p.made} straight, then ${how.toLowerCase()} from ${p.yards}.`, p.record ? "New personal best." : "", home()].filter(Boolean).join("\n");
  return (
    <Sheet title={p.record ? "New best!" : "Run over"} onClose={p.onBack} tone={p.record ? "good" : "miss"}>
      <p className="lead">{how} from {p.yards} yards. {p.made === 0 ? "Everybody gets one of those." : `You made ${p.made} in a row.`}</p>
      <dl className="two"><div><dt>This run</dt><dd>{p.made}</dd></div><div><dt>Best</dt><dd>{p.best}</dd></div></dl>
      {p.ses.mode === "online" && !p.ses.player.name && p.made > 0 && <NameForm onName={p.onName} />}
      <div className="row"><button className="main" onClick={p.onAgain}>Play again</button><button onClick={() => send(text, say)}>{said || "Share"}</button></div>
      <p className="next"><button className="link" onClick={p.onBack}>{p.ses.kick ? "Back to the field" : "Take today's kick"}</button></p>
    </Sheet>
  );
}

export function Result(p: { ses: Session; unsaved: boolean; fresh: (Ball | Stadium)[]; onName: (n: string) => void; onEndless: () => void; onCareer: () => void; onLocker: () => void; onLeaders: () => void; onClose: () => void }) {
  const k = p.ses.kick!, { streak, best, name } = p.ses.player, st = p.ses.stats;
  const [said, say] = useState("");
  const lost = k.made ? 0 : k.yards - START;
  const [pic, sayPic] = useState("");
  const text = shareText(k, streak, lost, home(), p.ses.recent);
  const share = () => send(text, say);
  const picture = async () => { sayPic("…"); try { await sharePicture(await drawCard(k, streak, p.ses.recent ?? [k.made], headline(k), home()), text, sayPic); } catch { sayPic("Couldn't make it"); } sayPic((x) => (x === "…" ? "" : x)); };
  const rank = p.ses.rank, beat = rank ? Math.round((rank.below / (rank.total - 1)) * 100) : null;
  const tomorrow = distanceFor(streak);
  return (
    <Sheet title={headline(k)} onClose={p.onClose} tone={k.made ? "good" : "miss"}>
      <p className="lead"><b>{k.made ? scenarioFor(k.day).good : scenarioFor(k.day).bad}</b> {detail(k)} {k.yards === RECORD_YARDS && k.made && "That ties the longest field goal in pro history. "}{k.yards === RECORD_YARDS + 1 && k.made && "That's longer than any field goal ever made in a pro game. "}{lost > 0 && `Your ${lost}-day streak is over.`}</p>
      <div className="card"><p>Kicker type<b>{kickerType(k)}</b></p><p>Score<b>{scoreFor(k).toLocaleString()}<small> / 1,000</small></b></p></div>
      <dl>
        <div><dt>Streak</dt><dd>{streak}</dd></div>
        <div><dt>Best</dt><dd>{best}</dd></div>
        <div><dt>Tomorrow</dt><dd>{tomorrow}<small> yd</small></dd></div>
      </dl>
      {st && st.kicks > 0 && (
        <div className="crowd">
          <div className="bar" aria-hidden="true"><i style={{ width: `${(st.makes / st.kicks) * 100}%` }} /></div>
          <p>{st.kicks === 1 ? "You're the first to kick today." : `${st.makes.toLocaleString()} of ${st.kicks.toLocaleString()} players made it today (${Math.round((st.makes / st.kicks) * 100)}%).`}</p>
        </div>
      )}
      {k.made && beat !== null && beat > 0 && <p className="next">Your {streak}-day streak is longer than {beat}% of the live streaks out there.</p>}
      {(p.ses.recent?.length ?? 0) > 1 && <p className="grid" aria-label="Your last kicks">{grid(p.ses.recent!.slice(-10))}</p>}
      {p.unsaved && <p className="warn">This kick hasn&apos;t saved yet. Reopen the page today with a connection and it will send.</p>}
      {p.fresh.length > 0 && <p className="won"><span>Unlocked: {p.fresh.map((f) => f.name).join(", ")}</span><button onClick={p.onLocker}>Open locker</button></p>}
      {p.ses.mode === "online" && !name && <NameForm onName={p.onName} />}
      <div className="row"><button className="main" onClick={share}>{said || "Share"}</button><button onClick={picture}>{pic || "Share image"}</button></div>
      <div className="row"><button onClick={p.onEndless}>Endless</button><button onClick={p.onCareer}>Career</button></div>
      <Remind />
      <p className="next">Next kick in <Countdown />{p.ses.mode === "online" && name && <button className="link" onClick={p.onLeaders}>See the leaders</button>}</p>
    </Sheet>
  );
}

/** A daily noon event. Everything is in the link, so no account or email is needed. */
function Remind() {
  const preview = !!process.env.NEXT_PUBLIC_DEVICE_ONLY;
  const [d] = useState(() => new Date(Date.now() + 864e5).toISOString().slice(0, 10).replaceAll("-", ""));
  const q = new URLSearchParams({ action: "TEMPLATE", text: "Take today's One Kick", details: preview ? "One kick a day. Keep the streak alive." : `${location.origin}`, dates: `${d}T120000/${d}T120500`, recur: "RRULE:FREQ=DAILY" });
  return (
    <p className="next">Daily reminder:
      <a className="link" href={`https://calendar.google.com/calendar/render?${q}`} target="_blank" rel="noreferrer" aria-label="Add to Google Calendar">Google</a>
      {!preview && <a className="link" href={process.env.NEXT_PUBLIC_API ? "/onekick.ics" : "/api/remind"} aria-label="Add to Apple Calendar">Apple</a>}
    </p>
  );
}

function NameForm({ onName }: { onName: (n: string) => void }) {
  const [v, set] = useState(""), [err, fail] = useState(""), [wait, hold] = useState(false);
  return (
    <form className="name" onSubmit={async (e) => {
      e.preventDefault();
      hold(true); fail("");
      try { onName(await setName(v)); } catch (x) { fail((x as Error).message || "Couldn't save that. Try again."); hold(false); }
    }}>
      <label htmlFor="nm">Put a name on the leaderboard. Anyone can see it.</label>
      <div className="row"><input id="nm" value={v} maxLength={14} autoComplete="off" placeholder="Nickname" onChange={(e) => set(e.target.value)} /><button disabled={wait || v.trim().length < 2}>Add name</button></div>
      {err && <p className="warn" role="alert">{err}</p>}
    </form>
  );
}

const SWATCH: Record<string, string> = {
  leather: "#8f4722", white: "#eef3ff", gold: "#f2b21c", ice: "#8fdcff", fire: "linear-gradient(#ffd43a,#ff5a14 55%,#b3160c)", galaxy: "linear-gradient(135deg,#e0508c,#3b1d8f 50%,#2e7dff)",
  primetime: "linear-gradient(#04060f,#25304a 30%,#5a5f6b 31%,#8a4a35 60%,#b03f1c 61% 68%,#4a8a3a 69%)",
  hometown: "linear-gradient(#0c1533,#c9744f 52%,#15182a 53% 66%,#4d8a3b 67%)", bowl: "linear-gradient(#23386f,#ffb169 40%,#5d4260 41% 50%,#7d1626 51% 68%,#4f8f3c 69%)", downtown: "linear-gradient(#070818,#4b3560 35%,#1b1b33 36% 50%,#0c6673 51% 68%,#478a40 69%)", moon: "linear-gradient(#000003,#0a0f1e 60%,#8d9098 61%)", dome: "linear-gradient(#2c3038,#4a505c 30%,#1f5f97 31% 50%,#0076b6 51% 68%,#4a7a3c 69%)",
};
export function Locker({ prefs, best, change, onClose }: { prefs: Prefs; best: number; change: (p: Partial<Prefs>) => void; onClose: () => void }) {
  const set = (title: string, list: (Ball | Stadium)[], slot: "ball" | "stadium") => (
    <fieldset>
      <legend>{title}</legend>
      <div className={`shelf ${slot}`}>
        {list.map((u) => {
          const open = best >= u.need;
          return (
            <button key={u.id} disabled={!open} aria-pressed={prefs[slot] === u.id} onClick={() => change({ [slot]: u.id })}>
              <i style={{ background: SWATCH[u.id] }} /><b>{u.name}</b><small>{open ? (prefs[slot] === u.id ? "In use" : "Use") : `${u.need}-day streak`}</small>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
  return <Sheet title="Locker" onClose={onClose}><p className="lead">Your best streak opens these, and they stay open if you miss. They change the look, not the kick.</p><fieldset>
      <legend>Kicking foot</legend>
      <div className="tabs">{(["left", "right"] as const).map((f) => <button key={f} aria-pressed={prefs.foot === f} onClick={() => change({ foot: f })}>{f === "left" ? "Lefty" : "Righty"}</button>)}</div>
    </fieldset>{set("Balls", BALLS, "ball")}{set("Stadiums", STADIUMS, "stadium")}</Sheet>;
}

export function Leaders({ online, start, onClose }: { online: boolean; start?: "friends"; onClose: () => void }) {
  const [tab, go] = useState<"now" | "ever" | "endless" | "friends">(start ?? "now");
  const [d, set] = useState<{ now: Leader[]; ever: Leader[]; endless: Leader[] } | null>(null);
  const [bad, fail] = useState(false);
  useEffect(() => { if (online) leaders().then(set, () => fail(true)); }, [online]);
  const list = tab === "friends" ? null : d?.[tab];
  return (
    <Sheet title={tab === "friends" ? "Friends" : "Longest streaks"} onClose={onClose}>
      {!online ? <p className="lead">The shared leaderboard turns on when the game goes live. Until then your streak stays on this device.</p> : (
        <>
          <div className="tabs"><button aria-pressed={tab === "now"} onClick={() => go("now")}>Alive now</button><button aria-pressed={tab === "ever"} onClick={() => go("ever")}>All time</button><button aria-pressed={tab === "endless"} onClick={() => go("endless")}>Endless</button><button aria-pressed={tab === "friends"} onClick={() => go("friends")}>Friends</button></div>
          {tab === "friends" && <Friends />}
          {tab !== "friends" && bad && <p className="lead">Couldn&apos;t load the leaders. Close this and try again.</p>}
          {tab !== "friends" && !bad && !d && <p className="lead">Loading…</p>}
          {list?.length === 0 && <p className="lead">Nobody&apos;s on the board yet. Make a kick, add your name, and you&apos;re first.</p>}
          {!!list?.length && <ol className="board">{list.map((l, i) => <li key={i} className={l.you ? "you" : ""}><span>{i + 1}</span><b>{l.name}{l.you && " (you)"}</b><em>{l.n} {tab === "endless" ? "in a row" : l.n === 1 ? "day" : "days"}</em></li>)}</ol>}
        </>
      )}
    </Sheet>
  );
}

/** Private boards for a group of friends, joined through a link. */
function Friends() {
  const [list, set] = useState<Crew[] | null>(null), [err, fail] = useState(""), [wait, hold] = useState(false), [said, say] = useState<Record<string, string>>({});
  useEffect(() => { crews().then(set, () => fail("Couldn't load your boards. Close this and try again.")); }, []);
  const act = async (b: Parameters<typeof crewDo>[0]) => { hold(true); fail(""); try { set((await crewDo(b)).crews); } catch (e) { fail((e as Error).message); } hold(false); };
  const invite = (code: string) => send(`Join my One Kick friends board. One kick a day, longest streak wins 🏈\n${home()}?crew=${code}`, (t) => say((o) => ({ ...o, [code]: t })));
  if (!list) return <p className="lead">{err || "Loading…"}</p>;
  return (
    <>
      {err && <p className="warn" role="alert">{err}</p>}
      {list.length === 0 && <p className="lead">Start a board, send the link to your friends, and see who keeps their streak alive. Anyone with the link can join.</p>}
      {list.map((c) => (
        <section className="crew" key={c.code}>
          <ol className="board">{c.members.map((m, i) => <li key={i} className={m.you ? "you" : ""}><span>{m.today === null ? "·" : m.today ? "✅" : "❌"}</span><b>{m.name ?? (m.you ? "You" : "No name yet")}{m.you && m.name && " (you)"}</b><em>{m.n} {m.n === 1 ? "day" : "days"}</em></li>)}</ol>
          <div className="row"><button className="main" onClick={() => invite(c.code)}>{said[c.code] || "Invite friends"}</button><button disabled={wait} onClick={() => act({ leave: c.code })}>Leave</button></div>
        </section>
      ))}
      {list.length < 10 && <div className="row"><button className={list.length ? "" : "main"} disabled={wait} onClick={() => act({ create: true })}>Start a {list.length ? "new " : ""}friends board</button></div>}
      <p className="next">✅ made today, ❌ missed, · not kicked yet. Add a name so friends know it&apos;s you.</p>
    </>
  );
}

export function Rules({ shake, onShake, sound, onSound, onClose }: { shake: boolean; onShake: (v: boolean) => void; sound: boolean; onSound: (v: boolean) => void; onClose: () => void }) {
  return (
    <Sheet title="One kick a day" onClose={onClose}>
      <ul className="rules">
        <li>Make it and tomorrow&apos;s kick is a yard longer. You start at {START}.</li>
        <li>Miss a kick, or miss a day, and you&apos;re back to {START}.</li>
        <li>Tap “Snap the ball,” wait for the hold, then swipe up toward the posts. The rush gets there two seconds after the snap, so kick right away. Faster goes farther, and a curved swipe bends the ball.</li>
        <li>Watch the crowd meter. The longer you wait, the louder it gets, and the more the stadium shakes.</li>
        <li>Endless mode moves you to random spots until you miss. Play it as often as you like.</li>
        <li>Career mode takes you from a college tryout to the pros. Your kicks keep your job.</li>
        <li>Famous moments puts you in real kicks from history. Every Monday a new moment of the week comes up for everyone.</li>
        <li>Start a friends board under Leaders and send the link. Longest streak wins.</li>
        <li>Wind pushes the ball, so aim into it. Everyone gets the same weather each day.</li>
      </ul>
      <div className="row"><button aria-pressed={sound} onClick={() => onSound(!sound)}>Sound {sound ? "on" : "off"}</button><button aria-pressed={shake} onClick={() => onShake(!shake)}>Shake {shake ? "on" : "off"}</button></div>
      <button className="main" onClick={onClose}>Got it</button>
      <p className="next">No sound on iPhone? Turn off silent mode.</p>
      <p className="next">Sound effects by <a className="link" href="https://elevenlabs.io" target="_blank" rel="noreferrer">elevenlabs.io</a></p>
    </Sheet>
  );
}

const MODES = [
  { id: "daily", name: "Today's kick", what: "One kick a day. Your streak lives here." },
  { id: "career", name: "Career", what: "College walk-on to the Hall of Fame." },
  { id: "moments", name: "Famous moments", what: "Replay real kicks from history." },
  { id: "endless", name: "Endless", what: "Random spots until you miss." },
  { id: "practice", name: "Practice", what: "Any distance, nothing on the line." },
] as const;
export function Modes({ now, done, onPick, onClose }: { now: string; done: boolean; onPick: (m: (typeof MODES)[number]["id"]) => void; onClose: () => void }) {
  return (
    <Sheet title="Game modes" onClose={onClose}>
      <ul className="moments modes">
        {MODES.map((m) => (
          <li key={m.id}><button onClick={() => onPick(m.id)} aria-current={now === m.id || (now === "moment" && m.id === "moments")}>
            <span><b>{m.name}</b>{m.id === "daily" && done ? "Done for today. See your result." : m.what}</span>
            <em>{now === m.id || (now === "moment" && m.id === "moments") ? "Playing" : "Play"}</em>
          </button></li>
        ))}
      </ul>
    </Sheet>
  );
}
