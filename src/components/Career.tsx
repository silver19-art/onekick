"use client";
import { useState, type CSSProperties } from "react";
import { home, send, Sheet } from "./Sheets";
import { loadHall } from "@/game/save";
import { SKILLS, SKILL_MAX, cost, count, giveUp, legacy, money, newCareer, offseason, pct, proYears, rating, reach, reportToCamp, retire, sign, teamOf, upgrade, type Career, type Moment, type Outcome } from "@/lib/career";

type Set = (c: Career) => void;
const record = (w: number, l: number) => `${w}-${l}`;
const years = (n: number) => `${n} ${n === 1 ? "year" : "years"}`;
const tint = (id: string) => ({ "--team": teamOf(id).color, "--trim": teamOf(id).trim }) as CSSProperties;
const full = (id: string) => `${teamOf(id).place} ${teamOf(id).name}`;

function Skills({ c, set }: { c: Career; set: Set }) {
  return (
    <section className="skills" aria-label="Upgrades">
      <p className="split"><b>Upgrades</b><span>{c.points} {c.points === 1 ? "point" : "points"} to spend</span></p>
      {SKILLS.map((s) => {
        const at = c.skills[s.id], max = at >= SKILL_MAX, price = cost(at);
        return (
          <div className="skill" key={s.id}>
            <p><b>{s.name}</b> <span>{s.id === "leg" ? `Range about ${reach(c)} yards` : s.what}</span></p>
            <div className="pips" role="img" aria-label={`Level ${at} of ${SKILL_MAX}`}>{Array.from({ length: SKILL_MAX }, (_, i) => <i key={i} className={i < at ? "on" : ""} />)}</div>
            <button disabled={max || c.points < price} onClick={() => set(upgrade(c, s.id))} aria-label={max ? `${s.name} is maxed` : `Upgrade ${s.name} for ${price}`}>{max ? "Max" : `+1 for ${price}`}</button>
          </div>
        );
      })}
    </section>
  );
}

function History({ c }: { c: Career }) {
  const [tab, go] = useState<"news" | "years">("news");
  return (
    <section>
      <div className="tabs"><button aria-pressed={tab === "news"} onClick={() => go("news")}>Headlines</button><button aria-pressed={tab === "years"} onClick={() => go("years")}>Seasons</button></div>
      {tab === "news" ? <ul className="news">{c.news.slice(0, 12).map((n, i) => <li key={c.news.length - i}>{n}</li>)}</ul>
        : c.past.length === 0 ? <p className="next">Your finished seasons will show up here.</p>
        : <ol className="past">{[...c.past].reverse().map((p) => (
            <li key={p.season}><b>{teamOf(p.team).place}</b><em>{p.line.tried ? `${p.line.made}/${p.line.tried}` : "Did not play"}</em><span>{[p.stage === "college" ? `College year ${p.season}` : `Pro year ${p.season - 4}`, p.line.tried ? record(p.w, p.l) : "", p.line.long ? `long ${p.line.long}` : "", ...p.awards, p.note ?? ""].filter(Boolean).join(", ")}</span></li>
          ))}</ol>}
    </section>
  );
}

export function StartCareer({ onStart, onClose }: { onStart: (c: Career) => void; onClose: () => void }) {
  const [v, set] = useState(""), [hall] = useState(loadHall);
  return (
    <Sheet title="Career mode" onClose={onClose}>
      <p className="lead">Walk on at a college, win the job, and get drafted. Make your kicks and you get paid. Miss too many and you get cut.</p>
      <form className="name" onSubmit={(e) => { e.preventDefault(); onStart(newCareer(v, Math.floor(Math.random() * 1e9))); }}>
        <label htmlFor="last">Your kicker&apos;s last name</label>
        <div className="row"><input id="last" value={v} onChange={(e) => set(e.target.value)} maxLength={16} autoComplete="off" required /><button className="main">Start</button></div>
      </form>
      {hall.length > 0 && <section><p><b>Your past careers</b></p><ol className="past">{hall.map((h, i) => <li key={i}><b>{h.name}</b><em>{h.score}</em><span>{h.title}, {years(h.years)}, {h.made}/{h.tried}{h.titles ? `, ${h.titles} ${h.titles === 1 ? "title" : "titles"}` : ""}</span></li>)}</ol></section>}
      <p className="next">Careers are saved on this device.</p>
    </Sheet>
  );
}

/** Everything between kicks: the season review, the draft, contracts, getting cut, and the end. */
export function CareerSheet({ c, set, onPlay, onClose, onNew }: { c: Career; set: Set; onPlay: () => void; onClose: () => void; onNew: () => void }) {
  const [sure, ask] = useState(false), [said, say] = useState("");
  const t = teamOf(c.team), pro = c.stage === "pro", y = c.year, all = pro ? { made: c.pro.made + y.made, tried: c.pro.tried + y.tried, long: Math.max(c.pro.long, y.long) } : { made: c.college.made + y.made, tried: c.college.tried + y.tried, long: Math.max(c.college.long, y.long) };
  const go = (n: Career) => { set(n); if (n.phase === "season" || n.phase === "tryout") onPlay(); };

  if (c.phase === "over") {
    const L = legacy(c), l = c.pro, titles = count(c, "Champion"), yrs = proYears(c);
    const text = [`One Kick career 🏈`, `${c.name}: ${L.title}`, yrs ? `${years(yrs)} in the pros, ${l.made}/${l.tried}, long ${l.long}${titles ? `, ${titles} ${titles === 1 ? "title" : "titles"}` : ""}` : "Never made the pros", home()].filter(Boolean).join("\n");
    return (
      <Sheet key="over" title={L.title} onClose={onClose} tone={L.hall ? "good" : ""}>
        <p className="lead">{c.note} {L.words}</p>
        <dl><div><dt>Field goals</dt><dd>{l.made}<small>/{l.tried}</small></dd></div><div><dt>Game winners</dt><dd>{l.winners}</dd></div><div><dt>Longest</dt><dd>{l.long}</dd></div><div><dt>Pro years</dt><dd>{yrs}</dd></div><div><dt>Titles</dt><dd>{titles}</dd></div><div><dt>Legacy</dt><dd>{L.score}</dd></div></dl>
        {(count(c, "All-League") > 0 || c.records.length > 0 || c.earned > 0) && <ul className="news">{count(c, "Kicker of the Year") > 0 && <li>Kicker of the Year, {count(c, "Kicker of the Year")} {count(c, "Kicker of the Year") === 1 ? "time" : "times"}</li>}{count(c, "All-League") > 0 && <li>All-League, {count(c, "All-League")} {count(c, "All-League") === 1 ? "time" : "times"}</li>}{c.records.map((r) => <li key={r}>{r}</li>)}{c.earned > 0 && <li>{money(c.earned)} in career earnings</li>}</ul>}
        <div className="row"><button className="main" onClick={onNew}>New career</button><button onClick={() => send(text, say)}>{said || "Share"}</button></div>
        <History c={c} />
      </Sheet>
    );
  }
  if (c.phase === "draft") return (
    <Sheet key="draft" title={c.note.startsWith("Nobody") ? "Undrafted" : "You got drafted!"} onClose={onClose} tone={c.note.startsWith("Nobody") ? "" : "good"}>
      <div className="crest" style={tint(c.team)}><b>{t.place}</b><span>{t.name}</span></div>
      <p className="lead">{c.note}</p>
      <dl><div><dt>College</dt><dd>{pct(c.college)}<small>%</small></dd></div><div><dt>Longest</dt><dd>{c.college.long}</dd></div><div><dt>Salary</dt><dd>{money(c.deal!.pay).slice(0, -1)}<small>{money(c.deal!.pay).slice(-1)}</small></dd></div></dl>
      <Skills c={c} set={set} />
      <button className="main" onClick={() => go(reportToCamp(c))}>Report to camp</button>
    </Sheet>
  );
  if (c.phase === "offers" || c.phase === "cut") {
    const cut = c.phase === "cut";
    return (
      <Sheet key={c.phase} title={cut ? "You've been cut" : "Free agency"} onClose={onClose} tone={cut ? "miss" : ""}>
        <p className="lead">{cut ? `${t.place} let you go. ${c.offers.length ? "Someone still believes in you." : "You waited by the phone. It never rang."}` : `Your deal is up. Teams rate you ${rating(c)}. Pick where you kick next.`}</p>
        {c.offers.map((o) => (
          <button className="offer" style={tint(o.team)} key={o.team} onClick={() => go(sign(c, o))}><span><b>{full(o.team)}</b>{cut ? "Rest of this season" : `${o.home ? "Stay put" : "New start"}, ${years(o.years)}`}</span><em>{money(o.pay)}<small> a year</small></em></button>
        ))}
        {!c.offers.length || sure ? <button className={c.offers.length ? "danger" : "main"} onClick={() => set(giveUp(c))}>{c.offers.length ? "Yes, end my career" : "See your career"}</button> : <button className="link" onClick={() => ask(true)}>Retire instead</button>}
      </Sheet>
    );
  }
  if (c.phase === "recap") {
    const champ = c.awards.includes("Champion"), end = pro ? c.age >= 30 : false;
    return (
      <Sheet key={`recap${c.season}`} title={champ ? "Champions!" : pro ? `Year ${c.season - 4} is over` : `College year ${c.season} is over`} onClose={onClose} tone={champ ? "good" : ""}>
        <p className="lead">{t.place} finished {record(c.w, c.l)}. {c.note}.</p>
        <dl><div><dt>Field goals</dt><dd>{y.made}<small>/{y.tried}</small></dd></div><div><dt>Longest</dt><dd>{y.long || 0}</dd></div><div><dt>Game winners</dt><dd>{y.winners}</dd></div></dl>
        {c.awards.length > 0 && <ul className="medals">{c.awards.map((a) => <li key={a}>{a === "Champion" && !pro ? "National champion" : a}</li>)}</ul>}
        <Skills c={c} set={set} />
        <button className="main" onClick={() => go(offseason(c))}>{!pro && c.season >= 4 ? "Enter the draft" : "Next season"}</button>
        {end && (sure ? <button className="danger" onClick={() => set(retire(c))}>Yes, retire at {c.age}</button> : <button className="link" onClick={() => ask(true)}>Retire</button>)}
      </Sheet>
    );
  }
  return (
    <Sheet key="hub" title={c.name} onClose={onClose}>
      <div className="crest" style={tint(c.team)}><b>{t.place}</b><span>{t.name}</span></div>
      <p className="lead">{pro ? `Age ${c.age}, year ${c.season - 4} in the pros.${c.deal ? ` ${money(c.deal.pay)} a year, ${c.deal.years <= 1 ? "final year of the deal" : `${c.deal.years} years left`}.` : ""}` : `College year ${c.season} of 4.`} Rival: {teamOf(c.rival).place}{c.rivalry[0] + c.rivalry[1] ? ` (${record(...c.rivalry)})` : ""}.</p>
      <dl><div><dt>{pro ? "Pro kicks" : "Kicks"}</dt><dd>{all.made}<small>/{all.tried}</small></dd></div><div><dt>Longest</dt><dd>{all.long}</dd></div><div><dt>Rating</dt><dd>{rating(c)}</dd></div></dl>
      <Skills c={c} set={set} />
      <History c={c} />
      <button className="main" onClick={onPlay}>Back to the field</button>
      {sure ? <button className="danger" onClick={onNew}>Yes, erase this career</button> : <button className="link" onClick={() => ask(true)}>Start over</button>}
    </Sheet>
  );
}

/** The card over the field between kicks. */
export function CareerBar({ c, m, last, onSnap, onHub, onExit }: { c: Career; m: Moment; last: Outcome | null; onSnap: () => void; onHub: () => void; onExit: () => void }) {
  const camp = c.phase === "tryout";
  return (
    <div className="bench career" style={tint(c.team)}>
      {last && <p className={`flash ${last.made ? "yes" : "no"}`} role="status"><b>{last.head}</b> {last.sub}</p>}
      <p className="split"><b>{m.title}</b><span>{camp ? teamOf(c.team).place : `vs ${m.foe.place}${m.rival ? ", rival" : ""}`}</span></p>
      <p>{camp ? m.scene.line : `${m.yards} yards. ${m.scene.line}`}</p>
      {!camp && <div className="trust"><span>Job security</span><i role="img" aria-label={`${c.trust} of 100`}><b style={{ width: `${c.trust}%` }} className={c.trust < 25 ? "low" : ""} /></i><span>{c.year.made}/{c.year.tried}, {record(c.w, c.l)}</span></div>}
      <button className="main wide" onClick={onSnap}>Snap the ball</button>
      <div className="row"><button onClick={onHub}>{c.points ? `Upgrades (${c.points})` : "My career"}</button><button onClick={onExit}>Exit</button></div>
    </div>
  );
}
