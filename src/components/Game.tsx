"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BURSTS } from "@/game/fireworks";
import { Stage } from "@/game/stage";
import { ambience, loadAudio, setRoar, setSound, sfx, wakeAudio } from "@/game/audio";
import { type Prefs, type Session, addLegend, crewDo, weekKick, weekStats, finishRun, loadStars, saveStar, loadCareer, loadPrefs, saveCareer, open, record, savePrefs } from "@/game/save";
import { readSwipe, simulate, type KickInput, type Pt } from "@/lib/physics";
import { conditionsFor, conditionsFrom, scenarioFor, scenarioFrom, spotFor, spotWords, dayKey, distanceFor, liveStreak, unlockedBetween, type Ball, type Stadium } from "@/lib/rules";
import { driveTo, count, legacy, nextKick, proYears, settle, teamOf, tune, type Career, type Outcome } from "@/lib/career";
import { MOMENTS, sceneOf, starsFor, weeklyMoment, type Moment as Famous } from "@/lib/moments";
import { MomentBar, Moments } from "./Moments";
import { Modes } from "./Sheets";
import { Install, shouldTip } from "./Install";
import { CareerBar, CareerSheet, StartCareer } from "./Career";
import { Countdown, Leaders, Locker, Over, Result, Rules, Wind } from "./Sheets";

/** Sideways offset of the ball in metres. Pro hashes sit about 2.8 m off center, college hashes about 6 m. */
const SPOTS = { wideL: 6, left: 2.8, middle: 0, right: -2.8, wideR: -6 } as const;
type Spot = keyof typeof SPOTS;
const SPOT_NAMES: Record<Spot, string> = { wideL: "Far left", left: "Left hash", middle: "Middle", right: "Right hash", wideR: "Far right" };
const CALM = { sky: "clear" as const, windX: 0, windZ: 0 };
type Mode = "loading" | "failed" | "daily" | "practice" | "endless" | "career" | "moment";
type Panel = null | "result" | "over" | "locker" | "leaders" | "rules" | "career" | "moments" | "modes" | "install";

export default function Game() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const trail = useRef<SVGPolylineElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const pts = useRef<Pt[]>([]);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [ses, setSes] = useState<Session | null>(null);
  const [mode, setMode] = useState<Mode>("loading");
  const [panel, setPanel] = useState<Panel>(null);
  // Suggest adding One Kick to the Home Screen only once today's kick is done and its result has been closed,
  // never in the way of the kick itself.
  const tipped = useRef(false);
  const kicked = !!ses?.kick;
  useEffect(() => {
    if (tipped.current || panel !== null || mode !== "daily" || !kicked || !shouldTip()) return;
    const id = setTimeout(() => { tipped.current = true; setPanel((x) => x ?? "install"); }, 1500);
    return () => clearTimeout(id);
  }, [panel, mode, kicked]);
  const [flying, setFlying] = useState(false);
  const phase = useRef<"set" | "snap" | "hold">("set");
  const [call, setCall] = useState("");
  const [tip, setTip] = useState("");
  const [unsaved, setUnsaved] = useState(false);
  const [fresh, setFresh] = useState<(Ball | Stadium)[]>([]);
  const [prac, setPrac] = useState<{ yards: number; seed: number; spot: Spot; calm: boolean }>({ yards: 30, seed: 1, spot: "middle", calm: false });

  const [run, setRun] = useState({ id: 1, n: 0 });
  const [ended, setEnded] = useState<{ made: number; yards: number; reason: string; record: boolean } | null>(null);
  const kicks = useRef<KickInput[]>([]);
  const [career, setCareer] = useState<Career | null>(null);
  const [last, setLast] = useState<Outcome | null>(null);
  const [famous, setFamous] = useState<Famous | null>(null);
  const [stars, setStars] = useState<Record<string, number>>({});
  const [bench, setBench] = useState<{ call: string; warm: number; word: string; net?: boolean } | null>(null);
  const benched = useRef(""), warm = useRef(0);
  const [said, setSaid] = useState<{ made: boolean; stars: number; text: string } | null>(null);
  // The other side calls timeout before the first try at an iced moment.
  const icedLeft = useRef(false);
  const [iced, setIced] = useState(false);
  const [week, setWeek] = useState<{ kicks: number; makes: number } | null>(null);
  const [weekNow, setWeekNow] = useState<{ kicks: number; makes: number } | null>(null);
  const [friends, setFriends] = useState(false);

  const day = ses?.day ?? 0;
  const streak = ses ? liveStreak(ses.player, day) : 0;
  // After today's kick the field shows tomorrow's distance.
  const playing = mode === "career" && !!career && (career.phase === "season" || career.phase === "tryout");
  const moment = useMemo(() => (mode === "career" && career ? nextKick(playing ? career : { ...career, phase: "season", n: 0, round: "" }) : null), [mode, career, playing]);
  const spot = mode === "endless" ? spotFor(run.id, run.n) : null;
  const seed = spot?.seed ?? (mode === "practice" ? prac.seed : null);
  const fame = mode === "moment" ? famous : null;
  const yards = fame?.yards ?? moment?.yards ?? spot?.yards ?? (mode === "practice" ? prac.yards : distanceFor(streak));
  const angle = fame?.angle ?? moment?.angle ?? spot?.angle ?? (mode === "practice" ? SPOTS[prac.spot] / (prac.yards * 0.9144) : 0);
  const cond = fame?.cond ?? moment?.cond ?? (mode === "practice" && prac.calm ? CALM : seed === null ? conditionsFor(day) : conditionsFrom(seed));
  const scene = (fame ? sceneOf(fame) : null) ?? moment?.scene ?? (seed === null ? scenarioFor(day) : scenarioFrom(seed));
  const done = mode === "daily" && !!ses?.kick;
  // Before each career game kick you watch your offense drive from the sideline.
  const benchKey = playing && career?.phase === "season" ? `${career.stage}/${career.season}/${career.n}/${career.round}` : "";

  const load = useCallback(() => {
    setMode("loading");
    open().then((s) => {
      setSes(s);
      setMode("daily");
      // A friend's invite link: join their board, then show it.
      const code = new URLSearchParams(location.search).get("crew");
      if (code && s.mode === "online") {
        history.replaceState(null, "", location.pathname);
        crewDo({ join: code.toUpperCase() }).then(() => { setFriends(true); setPanel("leaders"); }, () => setPanel(s.kick ? "result" : null));
      } else if (s.kick) setPanel("result");
    }).catch(() => setMode("failed"));
  }, []);

  useEffect(() => {
    const el = canvas.current!;
    let off = false, ro: ResizeObserver | undefined;
    const p = loadPrefs();
    setSound(p.sound);
    loadAudio();
    Promise.all([document.fonts.load("60px Graduate", "0One Kick"), document.fonts.load("800 60px 'Archivo Variable'", "Home 0")]).catch(() => {}).then(() => {
      if (off) return;
      setPrefs(p);
      if (!p.seen) setPanel("rules");
      try {
        const s = new Stage(el);
        stage.current = s;
        s.shake = p.shake;
        s.onBeat = () => { navigator.vibrate?.(22); };
        s.onNoise = (level, db) => {
          const m = meter.current;
          setRoar(level);
          if (!m) return;
          m.parentElement!.style.setProperty("--loud", s.shake ? level.toFixed(3) : "0");
          m.style.setProperty("--fill", `${((1 - level) * 100).toFixed(1)}%`);
          m.querySelector("b")!.textContent = `${db} dB`;
        };
        if (process.env.NODE_ENV !== "production") (window as unknown as { stage: Stage }).stage = s;
        // Phones can throw the graphics away in the background. The kick is already saved, so start clean.
        el.addEventListener("webglcontextlost", (e) => { if (!off) { e.preventDefault(); el.addEventListener("webglcontextrestored", () => location.reload(), { once: true }); } });
        ro = new ResizeObserver(() => s.resize(el.clientWidth, el.clientHeight));
        ro.observe(el);
        s.resize(el.clientWidth, el.clientHeight);
        setReady(true);
        load();
      } catch { setNoGl(true); }
    });
    return () => { off = true; ro?.disconnect(); stage.current?.dispose(); stage.current = null; };
  }, [load]);

  // Roll over to the new kick if the page is left open past midnight.
  useEffect(() => {
    const look = () => { if (!document.hidden && ses && !busy.current && dayKey() > ses.day) { setPanel(null); load(); } };
    document.addEventListener("visibilitychange", look);
    const t = setInterval(look, 15000);
    return () => { document.removeEventListener("visibilitychange", look); clearInterval(t); };
  }, [ses, load]);

  const key = `${mode}/${yards}/${day}/${seed}/${prefs?.ball}/${prefs?.stadium}/${prefs?.foot}/${mode === "practice" ? `${prac.spot}${prac.calm}` : ""}/${fame?.id ?? ""}/${moment && career ? `${career.team}/${career.phase}/${career.season}/${career.n}/${career.round}` : ""}`;
  useEffect(() => {
    if (!ready || !prefs || flying) return;
    const heat = fame ? 0.9 : moment ? moment.heat : mode === "practice" ? 0.25 : Math.min(1, spot ? 0.3 + run.n * 0.07 : 0.4 + streak * 0.02 + (yards - 20) / 120);
    const side = career && moment ? { team: teamOf(career.team), foe: moment.foe, stadium: career.stage === "pro" ? "primetime" : "bowl" } : null;
    stage.current?.set({ heat, yards, angle, cond, stadium: fame?.dome ? "dome" : prefs.stadium, ...side, ball: prefs.ball, foot: prefs.foot, scene });
    phase.current = "set";
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands in for the conditions object
  }, [ready, key, flying]);

  useEffect(() => {
    const s = stage.current;
    if (!ready || !prefs || !s || !career || !benchKey || benched.current === benchKey || flying) return;
    benched.current = benchKey;
    warm.current = 0;
    const d = driveTo(career, yards);
    setBench({ call: d.calls[0], warm: 0, word: "" });
    s.sideline(d.lines, { play(i) { setBench((b) => b && { ...b, call: d.calls[i] }); if (i > 0) sfx.gain(); }, done() { setBench(null); } }, d.calls);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per game kick
  }, [ready, key, benchKey]);
  useEffect(() => { if (!benchKey) stage.current?.leaveSideline(); }, [benchKey]);
  const side = benchKey ? bench : null;
  const skipBench = () => { stage.current?.leaveSideline(); setBench(null); };

  const change = (p: Partial<Prefs>) => setPrefs((o) => { const n = { ...o!, ...p }; savePrefs(n); return n; });

  const keepCareer = (c: Career) => {
    if (c.phase === "over" && career?.phase !== "over") {
      const l = legacy(c);
      addLegend({ name: c.name, title: l.title, score: l.score, made: c.pro.made, tried: c.pro.tried, years: proYears(c), titles: count(c, "Champion") });
    }
    saveCareer(c);
    setCareer(c);
  };

  const snap = () => {
    const s = stage.current;
    if (!s || busy.current) return;
    busy.current = true;
    wakeAudio();
    ambience(false);
    sfx.snap();
    phase.current = "snap";
    setFlying(true);
    setTip("");
    s.snap({ hold() { phase.current = "hold"; setTip("Kick it!"); }, late() {
      // A swipe already on its way when the rush arrives gets to finish.
      if (pts.current.length < 2) return shoot(null);
      setTimeout(() => { if (phase.current === "hold") shoot(null); }, 160);
    } });
  };

  /** Null means the rush got home first. */
  const shoot = (swipe: Pt[] | null) => {
    const s = stage.current;
    if (!s) return;
    let input: KickInput = { aim: 0, power: 0, curve: 0, late: true };
    if (swipe) {
      if (phase.current !== "hold") { setTip("Wait for the hold"); return; }
      const r = readSwipe(swipe, canvas.current!.clientHeight);
      if (!r) { setTip("Swipe up!"); return; }
      input = { aim: s.aim(r.dx, r.dy), power: r.power, curve: r.curve };
      // Development only: a scripted kick for recording demo clips.
      if (process.env.NODE_ENV !== "production") { const w = window as unknown as { nextKick?: KickInput }; if (w.nextKick) { input = w.nextKick; w.nextKick = undefined; } }
    }
    phase.current = "set";
    pts.current = [];
    trail.current?.setAttribute("points", "");
    const tuned = career && moment ? tune(career, input, cond, warm.current) : null;
    warm.current = 0;
    const f = tuned ? simulate(tuned[0], yards, tuned[1], angle) : simulate(input, yards, cond, angle);
    const told = career && moment ? settle(career, f) : null;
    if (told) saveCareer(told.career);
    // Iced: the kick plays out, then the officials wave it off.
    const wavedOff = !!fame && icedLeft.current;
    if (wavedOff) icedLeft.current = false;
    if (fame && !wavedOff) {
      icedLeft.current = !!fame.iced;
      setIced(false);
      if (fame.id === weeklyMoment(day).id) weekKick(fame.id, input).then(setWeekNow);
      const n = starsFor(f), best = saveStar(fame.id, n);
      setStars((s) => ({ ...s, [fame.id]: best }));
      const vs = f.made === fame.realMade ? (f.made ? "Same as the real one." : "Same fate as the real one.") : f.made ? "You did what the real kicker couldn't." : "The real kicker made this one.";
      setSaid({ made: f.made, stars: n, text: `${f.made ? fame.after.good : fame.after.bad} ${vs}` });
    }
    if (mode === "endless") kicks.current.push(input);
    setTip("");
    if (swipe) sfx.kick(); else sfx.block();
    navigator.vibrate?.(18);
    const daily = mode === "daily", before = ses!.player.best;
    const saved = daily
      ? record(ses!, input).then((n) => { setUnsaved(false); return n; }, () => {
          // Show the real result; the saved copy is sent again on the next visit.
          setUnsaved(true);
          const n = f.made ? streak + 1 : 0;
          return { ...ses!, kick: { day, yards, made: f.made, reason: f.reason, feet: f.feet, hitPost: f.hitPost }, player: { ...ses!.player, streak: n, best: Math.max(before, n), lastDay: day } } as Session;
        })
      : null;
    s.kick(f, {
      fireworks() { sfx.fireworks(BURSTS); },
      doink() { sfx.doink(); navigator.vibrate?.(40); },
      crossed(x) {
        setCall(wavedOff ? "Timeout! No kick" : x.made ? "It's good!" : x.reason === "blocked" ? "Blocked" : x.reason === "short" ? "Short" : `Wide ${x.reason}`);
        sfx.whistle();
        if (wavedOff) return;
        if (x.made) sfx.good(); else sfx.miss();
      },
      async done() {
        if (saved) {
          const n = await saved;
          setFresh(unlockedBetween(before, n.player.best));
          setSes(n);
          setPanel("result");
        }
        if (told) {
          setLast(told);
          keepCareer(told.career);
          if (told.career.phase !== "season" && told.career.phase !== "tryout") setPanel("career");
        }
        if (mode === "endless") {
          if (f.made) setRun({ id: run.id, n: run.n + 1 });
          else {
            setEnded({ made: run.n, yards, reason: f.reason, record: run.n > ses!.player.endless });
            setPanel("over");
            finishRun(ses!, run.id, kicks.current, run.n).then(setSes);
          }
        }
        if (wavedOff) { setSaid(null); setIced(true); }
        ambience(true);
        setTimeout(() => { setCall(""); setFlying(false); busy.current = false; }, saved || told || fame || mode === "endless" ? 0 : 500);
      },
    });
  };

  const down = (e: React.PointerEvent) => {
    if (!e.isPrimary || (phase.current === "set" && !side)) return;
    wakeAudio();
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
  };
  const move = (e: React.PointerEvent) => {
    if (!pts.current.length || !e.isPrimary) return;
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const last = pts.current[pts.current.length - 1];
    for (const v of evs.length ? evs : [e.nativeEvent]) pts.current.push({ x: v.clientX, y: v.clientY, t: v.timeStamp });
    if (side && !side.net) { const now = pts.current[pts.current.length - 1]; stage.current?.lookAround(now.x - last.x, (now.y - last.y) * 0.4); return; }
    trail.current?.setAttribute("points", pts.current.slice(-40).map((p) => `${p.x},${p.y}`).join(" "));
  };
  const up = (e: React.PointerEvent) => {
    const p = pts.current;
    pts.current = [];
    trail.current?.setAttribute("points", "");
    if (side) {
      const s = stage.current;
      if (!s) return;
      if (!side.net) { if (s.facingNet) { s.face("net"); setBench((b) => b && { ...b, net: true }); } return; }
      const k = p.length > 1 ? readSwipe(p, canvas.current!.clientHeight) : null;
      if (!k) { if (p.length > 3) setBench((b) => b && { ...b, word: "Swipe up through the ball." }); return; }
      const res = s.netKick(k);
      if (!res) return;
      sfx.warm();
      if (res.good) warm.current = Math.min(3, warm.current + 1);
      setBench((b) => b && { ...b, warm: warm.current, word: res.word });
      return;
    }
    if (p.length && e.type === "pointerup") shoot(p);
  };

  const practice = () => {
    setPanel(null);
    setTip("");
    setPrac({ ...prac, yards: Math.min(yards, 70), seed: Math.floor(Math.random() * 1e9) });
    setMode("practice");
  };
  const endless = () => {
    kicks.current = [];
    setPanel(null);
    setTip("");
    setEnded(null);
    setRun({ id: Math.floor(Math.random() * 1e9), n: 0 });
    setMode("endless");
  };
  const toCareer = () => {
    setTip("");
    setLast(null);
    const c = loadCareer();
    setCareer(c);
    if (c) setMode("career");
    setPanel(!c || (c.phase !== "season" && c.phase !== "tryout") ? "career" : null);
  };
  const openMoments = () => { setTip(""); setStars(loadStars()); setPanel("moments"); weekStats().then((w) => setWeek(w?.stats ?? null)); };
  const pickMoment = (m: Famous) => { setFamous(m); setSaid(null); setIced(false); setWeekNow(null); icedLeft.current = !!m.iced; setPanel(null); setMode("moment"); };
  const back = () => { setTip(""); setMode("daily"); if (ses?.kick) setPanel("result"); };

  return (
    <main className={`game${side?.net ? " at-net" : ""}`} onClickCapture={wakeAudio}>
      <canvas ref={canvas} role="img" aria-label={`Night stadium, ${yards}-yard field goal`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div ref={meter} className="meter" aria-hidden="true" hidden={!ses || !!call || (done && !flying)}>
        <p>Crowd <b /></p>
        <div className="bars"><i /></div>
      </div>
      <svg className="swipe" aria-hidden="true"><polyline ref={trail} /></svg>

      <header className={flying ? "quiet" : ""}>
        <div className="brand">
          <h1>One Kick</h1>
          {ses && <Wind cond={cond} />}
        </div>
        <nav aria-label="Game">
          <button onClick={() => setPanel("modes")} disabled={flying || !ses}>Modes</button>
          <button onClick={() => setPanel("leaders")} disabled={flying || !ses}>Leaders</button>
          <button onClick={() => setPanel("locker")} disabled={flying || !ses}>Locker</button>
          <button onClick={() => setPanel("rules")} disabled={flying}>Rules</button>
        </nav>
      </header>

      <p className={prefs && !["hometown", "moon"].includes(prefs.stadium) ? "call onboard" : "call"} role="status">{call}</p>

      {flying && tip && <p className="now" aria-live="assertive">{tip}</p>}

      {!flying && panel === null && (
        <footer>
          {noGl && <p className="hint">This browser can&apos;t draw the stadium. Turn on WebGL or try another browser.</p>}
          {mode === "loading" && !noGl && <p className="hint">Walking out to the field…</p>}
          {mode === "failed" && <><p className="hint">Can&apos;t reach the stadium. Your streak is safe.</p><button className="main" onClick={load}>Try again</button></>}
          {mode === "daily" && !done && (
            <>
              <p className="hint">{scene.line}</p>
              <button className="main wide" onClick={snap}>Snap the ball</button>
              <div className="pair"><button className="plain" onClick={practice}>Practice first</button><button className="plain" onClick={endless}>Endless</button><button className="plain" onClick={toCareer}>Career</button><button className="plain" onClick={openMoments}>Moments</button></div>
            </>
          )}
          {done && ses?.kick && (
            <section className="today" aria-label="Today's kick">
              <button className="sum" onClick={() => setPanel("result")}>
                <span className={ses.kick.made ? "yes" : "no"}>{ses.kick.made ? "✓" : "✕"}</span>
                <span><b>{ses.kick.made ? `Made it from ${ses.kick.yards}` : `Missed from ${ses.kick.yards}`}</b><small>Next kick in <Countdown /></small></span>
                <span className="streak"><small>Streak</small><b>{streak}</b></span>
              </button>
              <p className="more">Keep kicking</p>
              <div className="tiles">
                <button onClick={toCareer}><i aria-hidden="true">🏆</i><b>Career</b><small>Tryout to the pros</small></button>
                <button onClick={endless}><i aria-hidden="true">♾️</i><b>Endless</b><small>Until you miss</small></button>
                <button onClick={() => pickMoment(weeklyMoment(day))}><i aria-hidden="true">⭐</i><b>This week</b><small>{weeklyMoment(day).kicker}</small></button>
              </div>
              <button className="row-tile" onClick={openMoments}><i aria-hidden="true">🏈</i><span><b>Famous moments</b><small>Real kicks from history</small></span><em aria-hidden="true">›</em></button>
            </section>
          )}
          {side && (
            side.net
              ? <div className="bench sidebar atnet" role="status">
                  <div><b>At the net · {side.warm}/3</b><small>{side.word || "Swipe up to kick"}</small></div>
                  <button onClick={() => { stage.current?.face("field"); setBench((b) => b && { ...b, net: false, word: "" }); }}>Watch</button>
                  <button className="main" onClick={skipBench}>Kick</button>
                </div>
              : <div className="bench sidebar" role="status">
                  <div><b>{side.call}</b><small>{side.word || `Warm-ups ${side.warm}/3. Drag to look around.`}</small></div>
                  <button onClick={() => { stage.current?.face("net"); setBench((b) => b && { ...b, net: true, word: "" }); }}>Net</button>
                  <button className="main" onClick={skipBench}>Kick</button>
                </div>
          )}
          {!side && mode === "career" && career && moment && (playing
            ? <CareerBar c={career} m={moment} last={last} onSnap={snap} onHub={() => setPanel("career")} onExit={back} />
            : <div className="bench"><button className="main wide" onClick={() => setPanel("career")}>Continue career</button><div className="row"><button onClick={back}>Exit</button></div></div>)}
          {mode === "moment" && famous && <MomentBar m={famous} said={said} iced={iced} week={famous.id === weeklyMoment(day).id ? weekNow : null} stars={stars[famous.id] ?? 0} onSnap={snap} onList={openMoments} onExit={back} />}
          {spot && (
            <div className="bench">
              <p className="tally"><span>Streak <b>{run.n}</b></span><span>Best <b>{Math.max(ses?.player.endless ?? 0, run.n)}</b></span></p>
              <p>{spot.yards} yards, {spotWords(spot)}</p>
              <button className="main wide" onClick={snap}>Snap the ball</button>
              {run.n === 0 && <div className="row"><button onClick={back}>{ses?.kick ? "Back" : "Back to today's kick"}</button></div>}
            </div>
          )}
          {mode === "practice" && (
            <div className="bench">
              <div className="from">
                <label htmlFor="yd">{prac.yards} yards</label>
                <input id="yd" type="range" min={20} max={70} value={prac.yards} onChange={(e) => setPrac({ ...prac, yards: Number(e.target.value) })} />
              </div>
              <button className="main wide" onClick={snap}>Snap the ball</button>
              <div className="chips" role="group" aria-label="Spot">{(Object.keys(SPOTS) as Spot[]).map((k) => <button key={k} aria-pressed={prac.spot === k} onClick={() => setPrac({ ...prac, spot: k })}>{SPOT_NAMES[k]}</button>)}</div>
              <div className="chips" role="group" aria-label="Weather"><button aria-pressed={prac.calm} onClick={() => setPrac({ ...prac, calm: true })}>No wind</button><button aria-pressed={!prac.calm} onClick={() => setPrac({ ...prac, calm: false, seed: Math.floor(Math.random() * 1e9) })}>Random weather</button></div>
              <div className="row">
                <button onClick={() => { const r = Math.random(); setPrac({ yards: 20 + Math.floor(Math.random() * 41), seed: Math.floor(Math.random() * 1e9), spot: (Object.keys(SPOTS) as Spot[])[Math.floor(r * 5)], calm: false }); }}>Random spot</button>
                <button onClick={back}>{ses?.kick ? "Done" : "Take today's kick"}</button>
              </div>
            </div>
          )}
        </footer>
      )}

      {panel === "install" && <Install onClose={() => setPanel(null)} />}
      {panel === "result" && ses?.kick && <Result ses={ses} unsaved={unsaved} fresh={fresh} onName={(name) => setSes({ ...ses, player: { ...ses.player, name } })} onEndless={endless} onCareer={toCareer} onLocker={() => setPanel("locker")} onClose={() => setPanel(null)} onLeaders={() => setPanel("leaders")} />}
      {panel === "over" && ended && ses && <Over {...ended} best={Math.max(ses.player.endless, ended.made)} ses={ses} onName={(name) => setSes({ ...ses, player: { ...ses.player, name } })} onAgain={endless} onBack={() => { setPanel(null); setTip(""); setMode("daily"); }} />}
      {panel === "career" && !career && <StartCareer onClose={() => setPanel(null)} onStart={(c) => { saveCareer(c); setCareer(c); setLast(null); setMode("career"); setPanel(null); }} />}
      {panel === "career" && career && <CareerSheet c={career} set={keepCareer} onPlay={() => { setLast(null); setPanel(null); }} onClose={() => setPanel(null)} onNew={() => { saveCareer(null); setCareer(null); setMode("daily"); }} />}
      {panel === "modes" && ses && <Modes now={mode} done={done} onPick={(m) => { setPanel(null); if (m === "daily") back(); else if (m === "practice") practice(); else if (m === "endless") endless(); else if (m === "career") toCareer(); else openMoments(); }} onClose={() => setPanel(null)} />}
      {panel === "moments" && <Moments list={MOMENTS} stars={stars} week={{ m: weeklyMoment(day), stats: week }} onPick={pickMoment} onClose={() => setPanel(null)} />}
      {panel === "locker" && prefs && ses && <Locker prefs={prefs} best={ses.player.best} change={change} onClose={() => setPanel(null)} />}
      {panel === "leaders" && ses && <Leaders online={ses.mode === "online"} start={friends ? "friends" : undefined} onClose={() => { setFriends(false); setPanel(null); }} />}
      {panel === "rules" && prefs && (
        <Rules shake={prefs.shake} onShake={(shake) => { if (stage.current) stage.current.shake = shake; change({ shake }); }} sound={prefs.sound} onSound={(sound) => { setSound(sound); change({ sound }); }} onClose={() => { if (!prefs.seen) change({ seen: true }); setPanel(null); }} />
      )}
    </main>
  );
}
