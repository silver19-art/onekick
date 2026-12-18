import { type Flight, type KickInput } from "./physics";
import { type Conditions, type Scenario, conditionsFrom, rng } from "./rules";

/** Career mode. Everything here is plain data in, plain data out, and runs on the player's device. All teams are invented. */
export type Skill = "leg" | "aim" | "wind";
export const SKILLS: { id: Skill; name: string; what: string }[] = [
  { id: "leg", name: "Leg", what: "Kick it farther" },
  { id: "aim", name: "Accuracy", what: "Small misses drift back in" },
  { id: "wind", name: "Wind", what: "Weather moves the ball less" },
];
export const SKILL_MAX = 10;
export type Team = { id: string; place: string; name: string; color: string; trim: string };
const team = (place: string, name: string, color: string, trim: string): Team => ({ id: place.toLowerCase().replace(/\W/g, ""), place, name, color, trim });
export const COLLEGES: Team[] = [
  team("Ashbourne State", "Harriers", "#8c1d2f", "#f2eadb"), team("Westlake Tech", "Pioneers", "#1d4e89", "#f4c542"), team("Millbrook", "Millers", "#2d6a3e", "#f2eadb"), team("Northgate", "Sentinels", "#3b3f8f", "#e8e8ee"),
  team("Cedar Hollow", "Woodsmen", "#7a4a1f", "#f0d9a8"), team("Harlow State", "Larks", "#c2571a", "#16243f"), team("Pinehollow", "Porters", "#14606b", "#f2eadb"), team("Kingsmere", "Crowns", "#5b2a7a", "#f1c84b"),
];
export const PROS: Team[] = [
  team("Port Mercer", "Lanterns", "#b5371c", "#f6d365"), team("Redwater", "Foxes", "#9c2b23", "#f2eadb"), team("Stonebridge", "Rooks", "#33415c", "#e9edf5"), team("Silver Mesa", "Vipers", "#2f7d4f", "#e6e9ec"),
  team("Iron Valley", "Anvils", "#4a4f57", "#f08a24"), team("Cape Dorado", "Gulls", "#1877a8", "#f7f3e6"), team("Granite Pass", "Boulders", "#6b3f2a", "#f3d9a4"), team("Bayhaven", "Tugs", "#16406e", "#ff7a3d"),
  team("Summit Ridge", "Owls", "#5a3d8a", "#f2d16b"), team("Prairie Junction", "Twisters", "#0f6b5e", "#f4e9c9"), team("Lakeshore", "Herons", "#2b5fa8", "#ffffff"), team("Cinder Falls", "Furnace", "#a8201a", "#202226"),
];
export const teamOf = (id: string) => [...COLLEGES, ...PROS].find((t) => t.id === id)!;

export type Line = { made: number; tried: number; long: number; winners: number; exp: number };
const line = (): Line => ({ made: 0, tried: 0, long: 0, winners: 0, exp: 0 });
export type Offer = { team: string; years: number; pay: number; home?: boolean };
export type Phase = "tryout" | "season" | "recap" | "draft" | "offers" | "cut" | "over";
export type Award = "Champion" | "Bowl win" | "Kicker of the Year" | "All-League" | "All-Conference";
export type Past = { season: number; stage: "college" | "pro"; team: string; line: Line; w: number; l: number; awards: Award[]; note?: string };
export type Career = {
  v: 1; seed: number; name: string; stage: "college" | "pro"; phase: Phase; season: number; age: number; team: string; rival: string;
  skills: Record<Skill, number>; points: number; trust: number; deal: { years: number; pay: number } | null; earned: number;
  /** Kick number inside the season or tryout. */
  n: number; hits: number; year: Line; w: number; l: number; round: "" | "semi" | "final"; awards: Award[]; cuts: number;
  college: Line; pro: Line; past: Past[]; offers: Offer[]; news: string[]; rivalry: [number, number]; records: string[]; note: string;
};

const hash = (...n: number[]) => n.reduce((h, v) => Math.imul(h ^ (v + 0x9e3779b9 + (h << 6) + (h >>> 2)), 2654435761), 7) >>> 0;
const dice = (c: Career, salt: number) => { const r = rng(hash(c.seed, c.season, c.n, salt, c.stage === "pro" ? 1 : 0, c.cuts)); r(); r(); return r; };
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];
export const pct = (l: Line) => (l.tried ? Math.round((l.made / l.tried) * 100) : 0);
const add = (a: Line, b: Line): Line => ({ made: a.made + b.made, tried: a.tried + b.tried, long: Math.max(a.long, b.long), winners: a.winners + b.winners, exp: a.exp + b.exp });
/** How often a steady kicker makes one from here. */
const odds = (yards: number) => Math.max(0.35, Math.min(0.98, 1.16 - yards * 0.0088));

export const GAMES = { college: 8, pro: 9 };
export const TRYOUT = { college: { kicks: 5, need: 3 }, pro: { kicks: 5, need: 4 } };

export function newCareer(name: string, seed: number): Career {
  const r = rng(seed), clean = name.trim().replace(/\s+/g, " ").slice(0, 16) || "Rookie";
  r(); r();
  const home = pick(r, COLLEGES), rival = pick(r, COLLEGES.filter((t) => t !== home));
  return {
    v: 1, seed, name: clean, stage: "college", phase: "tryout", season: 1, age: 18, team: home.id, rival: rival.id,
    skills: { leg: 1, aim: 0, wind: 0 }, points: 2, trust: 60, deal: null, earned: 0,
    n: 0, hits: 0, year: line(), w: 0, l: 0, round: "", awards: [], cuts: 0,
    college: line(), pro: line(), past: [], offers: [], news: [`${clean} walks on at ${home.place}. Five kicks decide the job.`], rivalry: [0, 0], records: [], note: "",
  };
}

/* ---------- skills ---------- */
export const cost = (level: number) => 1 + Math.floor(level / 3);
export function upgrade(c: Career, s: Skill): Career {
  const at = c.skills[s];
  if (at >= SKILL_MAX || c.points < cost(at)) return c;
  return { ...c, points: c.points - cost(at), skills: { ...c.skills, [s]: at + 1 } };
}
/** What the kicker's skills do to a swipe and to the weather. The kick itself then runs on the same physics as everywhere else. */
export function tune(c: Career, k: KickInput, w: Conditions, warm = 0): [KickInput, Conditions] {
  // Up to three clean warm-up kicks on the sideline net steady the real one a little.
  const { leg, aim, wind } = c.skills, calm = 1 - wind * 0.06, loose = Math.min(3, warm);
  return [{ ...k, aim: k.aim * (1 - aim * 0.04 - loose * 0.03), power: Math.min(1, k.power * (1 + loose * 0.012)) * (0.58 + leg * 0.042) }, { ...w, windX: w.windX * calm, windZ: w.windZ * calm }];
}
export const reach = (c: Career) => Math.round(14 + (0.58 + c.skills.leg * 0.042) * 54);
export function rating(c: Career): number {
  const last = c.past.at(-1), l = last && last.stage === c.stage ? add(c.year, last.line) : c.year;
  const over = (l.made - l.exp) / (l.tried + 5);
  return Math.round(Math.max(40, Math.min(99, 62 + (c.skills.leg + c.skills.aim + c.skills.wind) * 0.95 + over * 75)));
}

/* ---------- the next kick ---------- */
export type Moment = { title: string; foe: Team; rival: boolean; yards: number; angle: number; cond: Conditions; scene: Scenario; stake: "camp" | "win" | "tie" | "lead" | "early"; heat: number };
export function nextKick(c: Career): Moment {
  const r = dice(c, 1), pro = c.stage === "pro", us = teamOf(c.team);
  const others = (pro ? PROS : COLLEGES).filter((t) => t.id !== c.team), rivalWeek = !c.round && c.phase === "season" && c.n === 4;
  const foe = rivalWeek ? teamOf(c.rival) : others[(Math.floor(rng(hash(c.seed, c.season))() * 97) + c.n * 5) % others.length];
  const cond = conditionsFrom(hash(c.seed, c.season, c.n, 77));
  if (c.phase === "tryout") {
    const t = TRYOUT[c.stage], yards = (pro ? [30, 36, 41, 45, 49] : [23, 28, 32, 36, 40])[c.n] + Math.floor(r() * 3);
    return {
      title: `${pro ? "Training camp" : "Walk-on tryout"}, kick ${c.n + 1} of ${t.kicks}`, foe, rival: false, yards, angle: 0, cond, stake: "camp", heat: 0.25,
      scene: { us: c.hits, them: c.n - c.hits, clock: "", period: "Tryout", tag: "", line: `${yards} yards. You've made ${c.hits}, and you need ${t.need}.`, good: "", bad: "", home: "Made", away: "Missed", mid: `${c.n + 1} of ${t.kicks}`, sub: "Tryout", foe: "#4a4f57" },
    };
  }
  const roll = r(), big = !!c.round;
  const stake: Moment["stake"] = big || rivalWeek ? (roll < 0.68 ? "win" : "tie") : roll < 0.36 ? "win" : roll < 0.52 ? "tie" : roll < 0.72 ? "lead" : "early";
  const grown = Math.min(c.season, 4), lo = pro ? 25 : 21, hi = pro ? Math.min(58, 49 + c.skills.leg) : 40 + grown * 2;
  const yards = Math.round(lo + Math.pow(r(), 0.9) * (Math.min(hi, reach(c) - 2) - lo));
  const angle = Math.round((r() * 2 - 1) * Math.min(0.28, 5 / (yards * 0.9144)) * 1000) / 1000;
  const them = pick(r, [10, 13, 16, 17, 20, 21, 23, 24, 27]), clock = `0:0${1 + Math.floor(r() * 8)}`;
  const down = stake === "win" ? Math.floor(r() * 3) : 3;
  const base = { home: us.name, away: foe.name, foe: foe.color, good: "", bad: "", tag: "" };
  const scene: Scenario =
    stake === "lead" ? { ...base, us: them + 1 + Math.floor(r() * 4), them, clock: `1:${10 + Math.floor(r() * 45)}`, period: "4th", line: "Protecting a small lead. Make it and that's the game." }
    : stake === "early" ? { ...base, us: Math.max(0, them - 10), them: Math.max(0, them - 10), clock: `0:${10 + Math.floor(r() * 45)}`, period: "2nd", sub: "2nd quarter", line: "Tied before halftime. Points here matter." }
    : { ...base, us: them - down, them, clock, period: "4th", line: stake === "tie" ? `Down 3 with ${clock} left. Make it to force overtime.` : `${down ? `Down ${down}` : "Tied"} with ${clock} left. Make it and you win.` };
  const title = c.round === "final" ? (pro ? "League championship" : "National championship") : c.round === "semi" ? (pro ? "Playoff semifinal" : "Bowl game") : `${rivalWeek ? "Rivalry week" : `Game ${c.n + 1} of ${GAMES[c.stage]}`}`;
  return { title, foe, rival: rivalWeek, yards, angle, cond, scene, stake, heat: c.round === "final" ? 1 : big || rivalWeek ? 0.85 : stake === "win" || stake === "tie" ? 0.6 : 0.35 };
}

/* ---------- what happened ---------- */
export type Outcome = { career: Career; head: string; sub: string; made: boolean; won: boolean | null };
const tell = (c: Career, s: string): Career => ({ ...c, news: [s, ...c.news].slice(0, 40) });

export function settle(c: Career, f: Pick<Flight, "made" | "reason" | "hitPost" | "feet">): Outcome {
  const m = nextKick(c), r = dice(c, 2), us = teamOf(c.team), how = f.reason === "blocked" ? "blocked" : f.reason === "short" ? "short" : f.hitPost ? "off the post" : `wide ${f.reason}`;
  if (c.phase === "tryout") {
    const t = TRYOUT[c.stage], n = c.n + 1, hits = c.hits + +f.made, next = { ...c, n, hits };
    const left = t.kicks - n, sub = `${hits} for ${n}. `;
    if (hits >= t.need) return { career: startSeason(tell({ ...next, trust: 58 }, `${c.name} wins the ${us.place} job.`)), head: "You won the job!", sub: `${us.place} has a new kicker.`, made: f.made, won: true };
    if (hits + left < t.need) return { ...failTryout(next), made: f.made, won: false };
    return { career: next, head: f.made ? "Coach nods" : `Missed, ${how}`, sub: `${sub}${t.need - hits} more to win the job.`, made: f.made, won: null };
  }
  const odd = odds(m.yards), y: Line = { made: c.year.made + +f.made, tried: c.year.tried + 1, long: f.made ? Math.max(c.year.long, m.yards) : c.year.long, winners: c.year.winners, exp: c.year.exp + odd };
  const won = m.stake === "win" ? f.made || (m.scene.us === m.scene.them && r() < 0.35) : m.stake === "tie" ? f.made && r() < 0.55 : m.stake === "lead" ? f.made || r() < 0.4 : r() < (f.made ? 0.58 : 0.32);
  if (won && f.made && m.stake === "win") y.winners++;
  // Coaches forgive long misses and remember short ones.
  let trust = c.trust + (f.made ? 3 + (m.yards >= 50 ? 4 : 0) + (m.stake === "win" ? 4 : 0) : -(8 + odd * 14) - (!won && m.stake !== "early" ? 4 : 0)) * (m.rival || c.round ? 1.3 : 1);
  trust = Math.round(Math.max(0, Math.min(100, trust)));
  const foe = m.foe.place, N = c.name, at = `${m.yards} yards`;
  const head = f.made
    ? m.stake === "win" ? pick(r, [`${N} wins it from ${m.yards}!`, `Game over: ${N} beats ${foe}`, `${N} silences ${foe}`]) : m.stake === "tie" ? (won ? `${N} forces overtime, ${us.place} wins` : `${N} ties it, but ${foe} wins in overtime`) : m.stake === "lead" ? `${N} puts ${foe} away` : won ? `${N} chips in, ${us.place} beats ${foe}` : `${N} connects, ${us.place} still falls`
    : won ? pick(r, [`${N} misses, ${us.place} survives`, `Teammates bail out ${N}`]) : m.stake === "early" ? `${us.place} falls to ${foe} after an early miss` : pick(r, [`${N} misses, ${foe} celebrates`, `Heartbreak in ${us.place}`, `${N} can't believe it`]);
  const fans = f.made ? (m.yards >= 55 ? ["“That had no business going in.”", "“Give him a statue.”"] : m.rival ? ["“Frame that kick.”", `“${foe} is very quiet tonight.”`] : ["“Never in doubt.”", "“Ice in his veins.”", "“Pay that man.”"]) : f.reason === "blocked" ? ["“You have to get that off faster.”"] : m.rival ? ["“Anyone but them.”", "“I can't go to work tomorrow.”"] : m.yards >= 50 ? ["“Tough one. Shake it off.”"] : ["“My grandma makes that.”", "“Open tryouts. Tomorrow.”", "“I'm turning the TV off.”"];
  let next: Career = { ...c, n: c.n + 1, year: y, trust, w: c.w + +won, l: c.l + +!won };
  if (m.rival) next.rivalry = [c.rivalry[0] + +won, c.rivalry[1] + +!won];
  if (m.rival || c.round || m.stake === "win" || m.yards >= 55) next = tell(next, head);
  next = breakRecords(next);
  const sub = `${f.made ? `Good from ${at}.` : `${at}, ${how}.`} ${pick(r, fans)}`;
  if (c.round === "final") {
    if (won) next = tell({ ...next, awards: [...next.awards, "Champion"] }, `${us.place} ${us.name} are champions!`);
    return { career: wrapUp(next), head: won ? "Champions!" : head, sub, made: f.made, won };
  }
  if (trust <= 0) return { career: lostJob(next), head, sub, made: f.made, won };
  if (c.round === "semi") {
    if (won && c.stage === "college") next.awards = [...next.awards, "Bowl win"];
    if (won && (c.stage === "pro" || next.w >= 8)) return { career: { ...next, round: "final" }, head, sub, made: f.made, won };
    return { career: wrapUp(next), head, sub, made: f.made, won };
  }
  if (next.n >= GAMES[c.stage]) {
    if (next.w >= (c.stage === "pro" ? 7 : 5)) return { career: tell({ ...next, round: "semi" }, `${us.place} is ${next.w}-${next.l} and ${c.stage === "pro" ? "in the playoffs" : "going bowling"}.`), head, sub, made: f.made, won };
    return { career: wrapUp(next), head, sub, made: f.made, won };
  }
  return { career: next, head, sub, made: f.made, won };
}

const RECORDS: [string, (l: Line) => boolean][] = [
  ["Longest field goal in league history", (l) => l.long >= 62], ["Most career makes", (l) => l.made >= 150], ["Most career game winners", (l) => l.winners >= 60],
];
function breakRecords(c: Career): Career {
  if (c.stage !== "pro") return c;
  const all = add(c.pro, c.year), fresh = RECORDS.filter(([n, ok]) => ok(all) && !c.records.includes(n)).map(([n]) => n);
  return fresh.reduce((k, n) => tell({ ...k, records: [...k.records, n] }, `Record: ${n.toLowerCase()} now belongs to ${c.name}.`), c);
}

const startSeason = (c: Career): Career => ({ ...c, phase: "season", n: 0, hits: 0, year: line(), w: 0, l: 0, round: "", awards: [], note: "" });

function failTryout(c: Career): { career: Career; head: string; sub: string } {
  if (c.stage === "pro" || c.season >= 4) return { career: finish(tell(c, `${c.name} hangs up the cleats.`), c.stage === "pro" ? "You didn't make the roster, and no other team called." : "Four years, and the job never came."), head: "Cut from camp", sub: "That was the last chance." };
  const past: Past = { season: c.season, stage: "college", team: c.team, line: line(), w: 0, l: 0, awards: [], note: "Backup" };
  return { career: tell({ ...c, past: [...c.past, past], season: c.season + 1, age: c.age + 1, n: 0, hits: 0, points: c.points + 4 }, `${c.name} spends the year as a backup, and works on his game.`), head: "Not this year", sub: "You spent the season as the backup and earned 4 upgrade points. Tryouts are open again." };
}

function wrapUp(c: Career): Career {
  const l = c.year, p = l.tried ? l.made / l.tried : 0, awards = [...c.awards], full = l.tried >= GAMES[c.stage];
  const over = l.made - l.exp;
  if (full && p >= 0.86 && over > 0.8) awards.push(c.stage === "pro" ? "All-League" : "All-Conference");
  if (c.stage === "pro" && full && p >= 0.9 && over > 1.6 && l.winners >= 2) awards.push("Kicker of the Year");
  const points = 3 + +(l.winners >= 2) + +(p >= 0.8) + +(awards.includes("All-League") || awards.includes("All-Conference")) + 2 * +awards.includes("Champion");
  let k: Career = { ...c, awards, points: c.points + points, phase: "recap", note: c.note || `+${points} upgrade points` };
  for (const a of awards) if (a !== "Champion" && a !== "Bowl win") k = tell(k, `${c.name} named ${a === "Kicker of the Year" ? a : `${a} kicker`}.`);
  return k;
}
/** Out of trust. College kickers sit and win the job back. Pros get released on the spot. */
function lostJob(c: Career): Career {
  if (c.stage === "college") return { ...wrapUp(tell(c, `${teamOf(c.team).place} benches ${c.name}.`)), note: "Benched. You'll have to win the job back." };
  const k = tell({ ...c, cuts: c.cuts + 1 }, `${teamOf(c.team).place} releases ${c.name}.`), r = dice(k, 5), score = rating(k);
  const calls = score >= 74 ? 2 : score >= 64 || r() < 0.3 ? 1 : 0;
  return { ...k, phase: "cut", offers: deals(k, r, calls).map((o) => ({ ...o, years: 1, pay: Math.round(o.pay * 5) / 10 })) };
}
function deals(c: Career, r: () => number, count: number): Offer[] {
  const worth = 1 + Math.pow(Math.max(0, rating(c) - 60) / 39, 1.5) * 6.5, pool = PROS.filter((t) => t.id !== c.team), out: Offer[] = [];
  while (out.length < count) { const [t] = pool.splice(Math.floor(r() * pool.length), 1); out.push({ team: t.id, years: 1 + Math.floor(r() * 4), pay: Math.round(worth * (0.8 + r() * 0.5) * 10) / 10 }); }
  return out;
}

/** Season review is read; on to whatever comes next. */
export function offseason(c: Career): Career {
  if (c.phase !== "recap") return c;
  const pro = c.stage === "pro", past: Past = { season: c.season, stage: c.stage, team: c.team, line: c.year, w: c.w, l: c.l, awards: c.awards, ...(c.note.startsWith("Benched") ? { note: "Benched" } : {}) };
  const age = c.age + 1, worn = pro && age >= 37;
  let k: Career = { ...c, past: [...c.past, past], [pro ? "pro" : "college"]: add(pro ? c.pro : c.college, c.year), season: c.season + 1, age, n: 0, hits: 0, cuts: 0, year: line(), awards: [], round: "", note: "", skills: worn ? { ...c.skills, leg: Math.max(0, c.skills.leg - 1) } : c.skills };
  if (pro && c.deal) k = { ...k, earned: Math.round((c.earned + c.deal.pay) * 10) / 10, deal: { ...c.deal, years: c.deal.years - 1 } };
  if (worn) k = tell(k, `At ${age}, ${c.name}'s leg isn't what it was.`);
  const r = dice(k, 6);
  if (!pro) {
    if (c.season < 4) return past.note ? { ...k, phase: "tryout", trust: 60 } : startSeason({ ...k, trust: Math.max(45, Math.round((c.trust + 60) / 2)) });
    return draft(k, r);
  }
  if (age >= 45) return finish(k, "Nobody kicks forever. You walked off at 45.");
  if (k.deal && k.deal.years > 0) return startSeason({ ...k, trust: Math.max(42, Math.round((c.trust + 55) / 2)) });
  const score = rating(k), mine: Offer[] = c.trust >= 40 && score >= 58 ? deals(k, r, 1).map((o) => ({ ...o, team: c.team, years: 2 + Math.floor(r() * 3), home: true })) : [];
  const offers = [...mine, ...deals(k, r, score >= 80 ? 2 : score >= 64 ? 1 : 0)];
  if (!offers.length) return finish(tell(k, `No calls for ${c.name}.`), "Your contract ran out and the phone never rang.");
  return { ...k, phase: "offers", offers };
}

function draft(c: Career, r: () => number): Career {
  const l = c.college, p = l.tried ? l.made / l.tried : 0, stars = c.past.filter((x) => x.awards.includes("All-Conference")).length;
  const score = p * 100 + stars * 4 + (l.long >= 45 ? 3 : 0) + (l.winners >= 5 ? 3 : 0), round = l.tried < 8 ? 0 : score >= 95 ? 3 : score >= 88 ? 5 : score >= 80 ? 6 : score >= 70 ? 7 : 0;
  const to = pick(r, PROS), rival = pick(r, PROS.filter((t) => t !== to));
  const k: Career = { ...c, stage: "pro", season: 5, team: to.id, rival: rival.id, trust: 60, phase: "draft", rivalry: [0, 0] };
  if (!round) return tell({ ...k, note: `Nobody drafted you, but ${to.place} invited you to camp. Make 4 of 5 and you're on the team.`, deal: { years: 2, pay: 0.8 } }, `${c.name} goes undrafted, gets a camp invite from ${to.place}.`);
  return tell({ ...k, note: `${to.place} picked you in round ${round}. You have four years to prove them right.`, deal: { years: 4, pay: { 3: 1.6, 5: 1.2, 6: 1.1, 7: 1 }[round]! } }, `${to.place} drafts ${c.name} in round ${round}.`);
}
export const reportToCamp = (c: Career): Career => (c.note.startsWith("Nobody") ? { ...c, phase: "tryout", n: 0, hits: 0, note: "" } : startSeason(c));

export function sign(c: Career, o: Offer): Career {
  const t = teamOf(o.team), moved = o.team !== c.team, r = dice(c, 8);
  const k = tell({ ...c, team: o.team, deal: { years: o.years, pay: o.pay }, offers: [], rival: moved || c.rival === o.team ? pick(r, PROS.filter((x) => x.id !== o.team)).id : c.rival, rivalry: moved ? [0, 0] : c.rivalry }, moved ? `${c.name} signs with ${t.place}.` : `${c.name} stays in ${t.place}.`);
  // Signed mid-season: pick up where the year left off.
  if (c.phase === "cut") {
    const on = { ...k, phase: "season" as const, trust: 46 };
    return c.round || on.n >= GAMES.pro ? wrapUp({ ...on, round: "" }) : on;
  }
  return startSeason({ ...k, trust: moved ? 58 : 64 });
}
export const giveUp = (c: Career): Career => finish({ ...c, pro: c.phase === "cut" ? add(c.pro, c.year) : c.pro, past: c.phase === "cut" ? [...c.past, { season: c.season, stage: c.stage, team: c.team, line: c.year, w: c.w, l: c.l, awards: c.awards, note: "Released" }] : c.past }, c.phase === "cut" ? "Released, and that was the end of the road." : "You walked away.");
export const retire = (c: Career): Career => (c.phase === "recap" ? { ...finishYear(c), phase: "over", note: "You walked away on your own terms." } : giveUp(c));
const finishYear = (c: Career): Career => tell({ ...c, past: [...c.past, { season: c.season, stage: c.stage, team: c.team, line: c.year, w: c.w, l: c.l, awards: c.awards }], [c.stage]: add(c[c.stage], c.year), earned: Math.round((c.earned + (c.deal?.pay ?? 0)) * 10) / 10, year: line(), awards: [] }, `${c.name} retires.`);
const finish = (c: Career, note: string): Career => ({ ...c, phase: "over", offers: [], note });

/* ---------- the legacy ---------- */
export const count = (c: Career, a: Award) => c.past.reduce((n, p) => n + p.awards.filter((x) => x === a && (a !== "Champion" || p.stage === "pro")).length, 0);
export const proYears = (c: Career) => c.past.filter((p) => p.stage === "pro").length;
export function legacy(c: Career): { score: number; title: string; words: string; hall: boolean } {
  const score = Math.round(c.pro.made * 0.12 + c.pro.winners * 0.5 + count(c, "Champion") * 10 + count(c, "All-League") * 3 + count(c, "Kicker of the Year") * 5 + c.records.length * 5 + proYears(c));
  const [title, words] = score >= 205 ? ["First-ballot Hall of Famer", "There was nothing to debate."] : score >= 160 ? ["Hall of Famer", "The vote wasn't close."] : score >= 100 ? ["Fan favorite", "Just short of the Hall, but they'll never buy a drink in town."] : score >= 45 ? ["Solid pro", "A long, honest career."] : proYears(c) ? ["Cup of coffee", "You made it to the pros. Most people don't."] : ["What might have been", "The pros never came calling."];
  return { score, title, words, hall: score >= 160 };
}
export const money = (m: number) => (m >= 1 ? `$${m.toFixed(1).replace(/\.0$/, "")}M` : `$${Math.round(m * 1000)}K`);

/* ---------- the drive you watch from the sideline ---------- */
export type Drive = { lines: number[]; calls: string[] };
const spot = (l: number) => (l === 50 ? "midfield" : l > 50 ? `your own ${100 - l}` : `their ${l}`);
/** A short drive that ends exactly where the kick comes from. Lines are yards from the goal line. */
export function driveTo(c: Career, yards: number): Drive {
  const r = dice(c, 9), end = Math.max(3, yards - 17), plays = 3 + Math.floor(r() * 2);
  const start = Math.min(80, end + 22 + Math.floor(r() * 22)), lines = [start];
  for (let i = 1; i < plays; i++) lines.push(Math.round(start - ((start - end) * i) / plays + (r() - 0.5) * 4));
  lines.push(end);
  const calls = lines.map((l, i) => {
    if (i === 0) return `Your offense takes over at ${spot(l)}.`;
    const g = lines[i - 1] - l;
    return i === lines.length - 1 ? `${pick(r, ["Caught", "Completed", "Run"])} for ${g}. That's field goal range. You're up.` : `${pick(r, ["Completed", "Caught over the middle", "Out route", "Quick slant"])} for ${g}, to ${spot(l)}.`;
  });
  return { lines, calls };
}
