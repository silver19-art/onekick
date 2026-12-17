"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Stage } from "@/game/stage";
import { setSound, sfx, wakeAudio } from "@/game/audio";
import { type Prefs, type Session, loadPrefs, open, record, savePrefs } from "@/game/save";
import { readSwipe, simulate, type Pt } from "@/lib/physics";
import { type Conditions, conditionsFor, conditionsFrom, dayKey, distanceFor, liveStreak, unlockedBetween, type Ball, type Stadium } from "@/lib/rules";
import { Leaders, Locker, Result, Rules, Wind } from "./Sheets";

type Mode = "loading" | "failed" | "daily" | "practice";
type Panel = null | "result" | "locker" | "leaders" | "rules";

export default function Game() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const trail = useRef<SVGPolylineElement>(null);
  const stage = useRef<Stage | null>(null);
  const pts = useRef<Pt[]>([]);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [noGl, setNoGl] = useState(false);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [ses, setSes] = useState<Session | null>(null);
  const [mode, setMode] = useState<Mode>("loading");
  const [panel, setPanel] = useState<Panel>(null);
  const [flying, setFlying] = useState(false);
  const [call, setCall] = useState("");
  const [tip, setTip] = useState("");
  const [unsaved, setUnsaved] = useState(false);
  const [fresh, setFresh] = useState<(Ball | Stadium)[]>([]);
  const [prac, setPrac] = useState<{ yards: number; cond: Conditions }>({ yards: 30, cond: conditionsFrom(1) });

  const day = ses?.day ?? 0;
  const streak = ses ? liveStreak(ses.player, day) : 0;
  // After today's kick the field shows tomorrow's distance.
  const yards = mode === "practice" ? prac.yards : distanceFor(streak);
  const cond = mode === "practice" ? prac.cond : conditionsFor(day);
  const done = mode === "daily" && !!ses?.kick;

  const load = useCallback(() => {
    setMode("loading");
    open().then((s) => {
      setSes(s);
      setMode("daily");
      if (s.kick) setPanel("result");
    }).catch(() => setMode("failed"));
  }, []);

  useEffect(() => {
    const el = canvas.current!;
    let off = false, ro: ResizeObserver | undefined;
    const p = loadPrefs();
    setSound(p.sound);
    Promise.all([document.fonts.load("60px Graduate", "0One Kick")]).catch(() => {}).then(() => {
      if (off) return;
      setPrefs(p);
      if (!p.seen) setPanel("rules");
      try {
        const s = new Stage(el);
        stage.current = s;
        if (process.env.NODE_ENV !== "production") (window as unknown as { stage: Stage }).stage = s;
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

  const key = `${mode}/${yards}/${day}/${prac.cond.windX}/${prac.cond.windZ}/${prefs?.ball}/${prefs?.stadium}`;
  useEffect(() => {
    if (!ready || !prefs || flying) return;
    stage.current?.set({ yards, cond, stadium: prefs.stadium, ball: prefs.ball });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands in for the conditions object
  }, [ready, key, flying]);

  const change = (p: Partial<Prefs>) => setPrefs((o) => { const n = { ...o!, ...p }; savePrefs(n); return n; });

  const shoot = (swipe: Pt[]) => {
    const s = stage.current;
    if (!s || busy.current) return;
    const r = readSwipe(swipe, canvas.current!.clientHeight);
    if (!r) { setTip("Swipe up, toward the posts."); return; }
    const input = { aim: s.aim(r.dx, r.dy), power: r.power, curve: r.curve };
    const f = simulate(input, yards, cond);
    busy.current = true;
    setFlying(true);
    setTip("");
    sfx.kick();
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
      doink() { sfx.doink(); navigator.vibrate?.(40); },
      crossed(x) {
        setCall(x.made ? "It's good!" : x.reason === "short" ? "Short" : `Wide ${x.reason}`);
        if (x.made) sfx.good(); else sfx.miss();
      },
      async done() {
        if (saved) {
          const n = await saved;
          setFresh(unlockedBetween(before, n.player.best));
          setSes(n);
          setPanel("result");
        }
        setTimeout(() => { setCall(""); setFlying(false); busy.current = false; }, saved ? 0 : 500);
      },
    });
  };

  const canKick = ready && !flying && panel === null && (mode === "practice" || (mode === "daily" && !done));
  const down = (e: React.PointerEvent) => {
    if (!canKick || !e.isPrimary) return;
    wakeAudio();
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
  };
  const move = (e: React.PointerEvent) => {
    if (!pts.current.length || !e.isPrimary) return;
    const evs = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const v of evs.length ? evs : [e.nativeEvent]) pts.current.push({ x: v.clientX, y: v.clientY, t: v.timeStamp });
    trail.current?.setAttribute("points", pts.current.slice(-40).map((p) => `${p.x},${p.y}`).join(" "));
  };
  const up = (e: React.PointerEvent) => {
    const p = pts.current;
    pts.current = [];
    trail.current?.setAttribute("points", "");
    if (p.length && e.type === "pointerup") shoot(p);
  };

  const practice = () => {
    setPanel(null);
    setTip("");
    setPrac({ yards, cond: conditionsFrom(Math.floor(Math.random() * 1e9)) });
    setMode("practice");
  };
  const back = () => { setTip(""); setMode("daily"); if (ses?.kick) setPanel("result"); };

  return (
    <main className="game">
      <canvas ref={canvas} role="img" aria-label={`Night stadium, ${yards}-yard field goal`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <svg className="swipe" aria-hidden="true"><polyline ref={trail} /></svg>

      <header className={flying ? "quiet" : ""}>
        <div className="brand">
          <h1>One Kick</h1>
          {ses && <Wind cond={cond} />}
        </div>
        <nav aria-label="Game">
          <button onClick={() => setPanel("leaders")} disabled={flying || !ses}>Leaders</button>
          <button onClick={() => setPanel("locker")} disabled={flying || !ses}>Locker</button>
          <button onClick={() => setPanel("rules")} disabled={flying}>Rules</button>
        </nav>
      </header>

      <p className="call" role="status">{call}</p>

      {!flying && panel === null && (
        <footer>
          {noGl && <p className="hint">This browser can&apos;t draw the stadium. Turn on WebGL or try another browser.</p>}
          {mode === "loading" && !noGl && <p className="hint">Walking out to the field…</p>}
          {mode === "failed" && <><p className="hint">Can&apos;t reach the stadium. Your streak is safe.</p><button className="main" onClick={load}>Try again</button></>}
          {mode === "daily" && !done && (
            <>
              <p className="hint">{tip || (streak > 0 ? `Streak ${streak}. Swipe up to kick.` : "Swipe up to kick.")}</p>
              <button className="plain" onClick={practice}>Practice first</button>
            </>
          )}
          {done && <button className="main" onClick={() => setPanel("result")}>See today&apos;s kick</button>}
          {mode === "practice" && (
            <div className="bench">
              <div className="from">
                <label htmlFor="yd">{prac.yards} yards</label>
                <input id="yd" type="range" min={20} max={80} value={prac.yards} onChange={(e) => setPrac({ ...prac, yards: Number(e.target.value) })} />
              </div>
              {tip && <p>{tip}</p>}
              <div className="row">
                <button onClick={() => setPrac({ ...prac, cond: conditionsFrom(Math.floor(Math.random() * 1e9)) })}>New weather</button>
                <button className="main" onClick={back}>{ses?.kick ? "Done" : "Take today's kick"}</button>
              </div>
            </div>
          )}
        </footer>
      )}

      {panel === "result" && ses?.kick && <Result ses={ses} unsaved={unsaved} fresh={fresh} onName={(name) => setSes({ ...ses, player: { ...ses.player, name } })} onPractice={practice} onLocker={() => setPanel("locker")} onClose={() => setPanel(null)} onLeaders={() => setPanel("leaders")} />}
      {panel === "locker" && prefs && ses && <Locker prefs={prefs} best={ses.player.best} change={change} onClose={() => setPanel(null)} />}
      {panel === "leaders" && ses && <Leaders online={ses.mode === "online"} onClose={() => setPanel(null)} />}
      {panel === "rules" && prefs && (
        <Rules sound={prefs.sound} onSound={(sound) => { setSound(sound); change({ sound }); }} onClose={() => { if (!prefs.seen) change({ seen: true }); setPanel(null); }} />
      )}
    </main>
  );
}
