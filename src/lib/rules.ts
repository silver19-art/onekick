/** Shared rules. Used by the browser and the server, so both always agree. */
export const START = 20;
export const MAX_DISTANCE = 70;
export const RECORD_YARDS = 68; // longest field goal in an NFL game (Cam Little, 2025)
export const ZONE = "America/New_York"; // one global day, flips at midnight Eastern
const LAUNCH = Date.UTC(2026, 11, 16) / 864e5;

/** Whole-number day since 1970 in Eastern time. */
export function dayKey(now = Date.now()): number {
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return Date.parse(s + "T00:00:00Z") / 864e5;
}
export const gameNumber = (day: number) => Math.max(1, day - LAUNCH + 1);

export function msToNextDay(now = Date.now()): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return 864e5 - (n("hour") * 3600 + n("minute") * 60 + n("second")) * 1000 - (now % 1000);
}

export const distanceFor = (streak: number) => Math.min(MAX_DISTANCE, START + streak);

export type Record_ = { streak: number; best: number; lastDay: number | null };
/** A streak only survives if yesterday's (or today's) kick was taken. */
export const liveStreak = (r: Record_, day: number) => (r.lastDay !== null && r.lastDay >= day - 1 ? r.streak : 0);

export type Sky = "clear" | "rain" | "snow" | "fog";
/** windX: + blows left to right. windZ: + blows back at the kicker. Both in mph. */
export type Conditions = { sky: Sky; windX: number; windZ: number; thin?: boolean };

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function conditionsFrom(seed: number): Conditions {
  const r = rng(seed);
  for (let i = 0; i < 4; i++) r();
  const k = r();
  const sky: Sky = k < 0.5 ? "clear" : k < 0.7 ? "rain" : k < 0.88 ? "snow" : "fog";
  // Fog is calm, storms blow harder.
  const top = sky === "fog" ? 7 : sky === "clear" ? 17 : 21;
  const mph = Math.round(2 + r() * (top - 2));
  const a = r() * Math.PI * 2;
  return { sky, windX: round(Math.cos(a) * mph), windZ: round(Math.sin(a) * mph * 0.6) };
}
const round = (n: number) => Math.round(n * 10) / 10;
export const conditionsFor = (day: number) => conditionsFrom(seedFor(day));

export const windSpeed = (c: Conditions) => Math.round(Math.hypot(c.windX, c.windZ));
export function windWords(c: Conditions): string {
  if (windSpeed(c) < 2) return "Calm";
  if (Math.abs(c.windX) >= Math.abs(c.windZ)) return c.windX > 0 ? "Blowing right" : "Blowing left";
  return c.windZ > 0 ? "In your face" : "At your back";
}
export const skyWords: Record<Sky, string> = { clear: "Clear", rain: "Rain", snow: "Snow", fog: "Fog" };

/** The story around the kick. It never changes the physics. */
export type Scenario = { us: number; them: number; clock: string; period: string; tag: string; line: string; good: string; bad: string; home?: string; away?: string; mid?: string; sub?: string; foe?: string };
export function scenarioFrom(seed: number): Scenario {
  const r = rng(seed ^ 0x5ca1ab1e);
  r(); r();
  const them = [13, 16, 17, 20, 21, 23, 24, 27, 28, 30, 31][Math.floor(r() * 11)];
  const k = r();
  const clock = `0:0${1 + Math.floor(r() * 8)}`;
  if (k < 0.16) return { us: them, them, clock: "", period: "Overtime", tag: "overtime", line: "Overtime, tied. Make it and you win.", good: `You win ${them + 3}-${them} in overtime.`, bad: `Still tied at ${them}.` };
  const down = k < 0.4 ? 0 : k < 0.58 ? 1 : k < 0.78 ? 2 : 3, us = them - down;
  const tag = down ? `down ${down}, ${clock} left` : `tied, ${clock} left`;
  const line = `${down ? `Down ${down}` : "Tied"} with ${clock} left. Make it ${down === 3 ? "to tie" : "and you win"}.`;
  return {
    us, them, clock, period: "4th", tag, line,
    good: down === 3 ? `Tied at ${them}. You're going to overtime.` : `You win ${us + 3}-${them}.`,
    bad: down ? `You lose ${them}-${us}.` : `Still tied at ${them}. Overtime.`,
  };
}
const seedFor = (day: number) => day * 7919 + 13;
export const scenarioFor = (day: number) => scenarioFrom(seedFor(day));

type Result = { yards: number; made: boolean; reason: string; feet: number; hitPost: boolean };
/** 0 to 1,000. Makes earn 500 plus accuracy and distance, so two friends who both made it can still compare. */
export function scoreFor(k: Result): number {
  if (k.reason === "blocked") return 0;
  if (!k.made) return Math.round(Math.max(0, 300 - k.feet * 20));
  return Math.round(500 + 350 * Math.min(1, k.feet / 8) + 150 * Math.min(1, (k.yards - START) / (MAX_DISTANCE - START)));
}
export function kickerType(k: Result): string {
  if (k.reason === "blocked") return "Deer in the headlights";
  if (k.made) return k.hitPost ? "Lucky bounce" : k.feet >= 7.5 ? "Automatic" : k.feet >= 4.5 ? "Ice veins" : k.feet >= 1.5 ? "Gets it done" : "Heart attack kicker";
  if (k.hitPost) return "Doink artist";
  if (k.reason === "short") return "Skipped leg day";
  return k.feet < 3 ? "So close it hurts" : k.feet < 15 ? "Big leg, no aim" : "Parking lot legend";
}

export type Spot = { yards: number; angle: number; seed: number };
export const ENDLESS_MAX = 400;
/** Kick number n (from 0) of an endless run. Starts friendly, then gets longer, wider and windier. */
export function spotFor(run: number, n: number): Spot {
  const seed = (Math.imul(run ^ 0x9e3779b9, 2654435761) + Math.imul(n + 1, 40503 * 977)) >>> 0, r = rng(seed);
  r(); r();
  const far = Math.min(56, 30 + n * 2.2), yards = Math.round(20 + r() * (far - 20));
  // Stay inside the sidelines: short kicks can be sharper than long ones.
  const widest = Math.min(0.2 + n * 0.035, 0.62, Math.asin(Math.min(1, 21 / (yards * 0.9144))));
  return { yards, angle: Math.round((r() * 2 - 1) * widest * 1000) / 1000, seed };
}
export function spotWords(s: Spot): string {
  const a = Math.abs(s.angle);
  return a < 0.07 ? "straight on" : `${a < 0.25 ? "just " : a > 0.45 ? "way " : ""}off to the ${s.angle > 0 ? "left" : "right"}`;
}

export type Ball = { id: string; name: string; need: number };
export const BALLS: Ball[] = [
  { id: "leather", name: "Game ball", need: 0 },
  { id: "white", name: "Night white", need: 3 },
  { id: "gold", name: "Gold", need: 7 },
  { id: "ice", name: "Ice", need: 14 },
  { id: "fire", name: "Fire", need: 25 },
  { id: "galaxy", name: "Record breaker", need: 50 },
];
export type Stadium = { id: string; name: string; need: number };
export const STADIUMS: Stadium[] = [
  { id: "primetime", name: "Prime time", need: 0 },
  { id: "hometown", name: "Hometown", need: 0 },
  { id: "bowl", name: "The bowl", need: 5 },
  { id: "dome", name: "The dome", need: 10 },
  { id: "downtown", name: "Downtown", need: 15 },
  { id: "moon", name: "The moon", need: 30 },
];
export const unlockedBetween = (before: number, after: number) =>
  [...BALLS, ...STADIUMS].filter((u) => u.need > before && u.need <= after);

/** What the officials signal: a ball that hits an upright or the crossbar is called off the post, made or missed. */
export function callFor(f: { made: boolean; reason: string; hitPost: boolean; doink2At?: number }) {
  if (f.reason === "blocked") return "Blocked";
  if (f.made) return f.hitPost ? "Off the post and in!" : "It's good!";
  if (f.hitPost) return (f.doink2At ?? -1) > 0 ? "Double doink!" : "Off the post!";
  return f.reason === "short" ? "Short" : `Wide ${f.reason}`;
}
