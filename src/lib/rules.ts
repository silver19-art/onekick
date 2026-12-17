/** Shared rules. Used by the browser and the server, so both always agree. */
export const START = 20;
export const MAX_DISTANCE = 80;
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
export type Conditions = { sky: Sky; windX: number; windZ: number };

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
export const conditionsFor = (day: number) => conditionsFrom(day * 7919 + 13);

export const windSpeed = (c: Conditions) => Math.round(Math.hypot(c.windX, c.windZ));
export function windWords(c: Conditions): string {
  if (windSpeed(c) < 2) return "Calm";
  if (Math.abs(c.windX) >= Math.abs(c.windZ)) return c.windX > 0 ? "Blowing right" : "Blowing left";
  return c.windZ > 0 ? "In your face" : "At your back";
}
export const skyWords: Record<Sky, string> = { clear: "Clear", rain: "Rain", snow: "Snow", fog: "Fog" };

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
  { id: "hometown", name: "Hometown", need: 0 },
  { id: "bowl", name: "The bowl", need: 5 },
  { id: "downtown", name: "Downtown", need: 15 },
  { id: "moon", name: "The moon", need: 30 },
];
export const unlockedBetween = (before: number, after: number) =>
  [...BALLS, ...STADIUMS].filter((u) => u.need > before && u.need <= after);
