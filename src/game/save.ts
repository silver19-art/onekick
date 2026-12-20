import type { Crew, Kick, Leader, Player, Rank, Recent, Stats } from "@/lib/store";
import type { Career } from "@/lib/career";
import { cleanInput, simulate, type KickInput } from "@/lib/physics";
import { conditionsFor, dayKey, distanceFor, liveStreak } from "@/lib/rules";

export type Session = { mode: "online" | "device"; day: number; player: Player; kick: Kick | null; stats: Stats | null; recent?: Recent; rank?: Rank | null };
export type Prefs = { ball: string; stadium: string; sound: boolean; seen: boolean; shake: boolean; foot: "right" | "left"; v?: number };

/** Set only in the bundle for the public address, whose server lives elsewhere. */
const API = process.env.NEXT_PUBLIC_API ?? "";
const RECENT = "onekick:recent", ME = "onekick:me", ID = "onekick:id", PENDING = "onekick:pending", PREFS = "onekick:prefs";
const get = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
const put = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

const fresh: Player = { streak: 0, best: 0, lastDay: null, name: null, endless: 0 };
export function loadPrefs(): Prefs {
  const p = { ball: "leather", stadium: "primetime", sound: true, seen: false, shake: true, foot: "right" as const, ...get<Prefs>(PREFS) };
  // Hometown used to be the default: move those players to the new one once.
  if (p.v !== 2 && p.stadium === "hometown") p.stadium = "primetime";
  return { ...p, v: 2 };
}
export const savePrefs = (p: Prefs) => put(PREFS, p);

let mine: string | null = null;
function myId() {
  mine ??= get<string>(ID);
  if (!mine) put(ID, (mine = crypto.randomUUID()));
  return mine;
}

async function call<T>(url: string, body?: unknown, wait = 7000): Promise<{ ok: boolean; status: number; data: T }> {
  const headers: Record<string, string> = { ...(body ? { "content-type": "application/json" } : {}), ...(API ? { "x-onekick-id": myId() } : {}) };
  const r = await fetch(API + url, { headers, ...(body ? { method: "POST", body: JSON.stringify(body), keepalive: true } : {}), signal: AbortSignal.timeout(wait) });
  return { ok: r.ok, status: r.status, data: await r.json() };
}

function device(): Session {
  const day = dayKey(), s = get<{ player: Player; kick: Kick | null }>(ME);
  return { mode: "device", day, player: { ...fresh, ...s?.player }, kick: s?.kick?.day === day ? s.kick : null, stats: null, recent: get<Recent>(RECENT) ?? [] };
}

/** Throws when the server should answer but can't, so nobody loses a streak to a bad connection. */
export async function open(): Promise<Session> {
  if (process.env.NEXT_PUBLIC_DEVICE_ONLY) return device();
  const wait = get<{ day: number } & KickInput>(PENDING);
  if (wait) {
    const r = await call("/api/kick", wait);
    if (r.ok || r.status === 409 || r.status === 400) put(PENDING, null);
  }
  const r = await call<{ online: boolean; day: number; player: Player | null; kick: Kick | null; stats: Stats; recent?: Recent; rank?: Rank | null }>("/api/me", undefined, 20000);
  if (!r.ok) throw new Error("unreachable");
  if (!r.data.online) return device();
  return { mode: "online", day: r.data.day, player: r.data.player ?? fresh, kick: r.data.kick, stats: r.data.stats, recent: r.data.recent, rank: r.data.rank };
}

/** Saved the moment the ball leaves the foot, before anyone knows the result. */
export async function record(s: Session, raw: KickInput): Promise<Session> {
  const input = cleanInput(raw);
  if (s.mode === "device") {
    const alive = liveStreak(s.player, s.day), yards = distanceFor(alive), f = simulate(input, yards, conditionsFor(s.day));
    const streak = f.made ? alive + 1 : 0;
    const player = { ...s.player, streak, best: Math.max(s.player.best, streak), lastDay: s.day };
    const kick: Kick = { day: s.day, yards, made: f.made, reason: f.reason, feet: f.feet, hitPost: f.hitPost };
    const recent = [...(get<Recent>(RECENT) ?? []), f.made].slice(-10);
    put(ME, { player, kick });
    put(RECENT, recent);
    return { ...s, player, kick, recent };
  }
  const body = { day: s.day, ...input };
  put(PENDING, body);
  for (let i = 0; ; i++) {
    try {
      const r = await call<{ kick: Kick; player: Player; stats: Stats; recent?: Recent; rank?: Rank | null }>("/api/kick", body);
      if (r.ok) { put(PENDING, null); return { ...s, ...r.data }; }
      if (r.status === 409) { put(PENDING, null); throw new Error("late"); }
    } catch (e) {
      if ((e as Error).message === "late" || i >= 2) throw e;
    }
    if (i >= 2) throw new Error("unsaved");
    await new Promise((ok) => setTimeout(ok, 1200 * (i + 1)));
  }
}
/** Ends an endless run. On a lost connection the best still counts on this device. */
export async function finishRun(s: Session, run: number, kicks: KickInput[], made: number): Promise<Session> {
  const player = { ...s.player, endless: Math.max(s.player.endless, made) };
  if (s.mode === "device") { put(ME, { player, kick: s.kick }); return { ...s, player }; }
  if (!made) return s;
  try {
    const r = await call<{ player: Player }>("/api/endless", { run, kicks });
    if (r.ok) return { ...s, player: r.data.player };
  } catch { /* keep the local best for now */ }
  return { ...s, player };
}
export async function setName(name: string): Promise<string> {
  const r = await call<{ name?: string; error?: string }>("/api/name", { name });
  if (!r.ok || !r.data.name) throw new Error(r.data.error ?? "Couldn't save that. Try again.");
  return r.data.name;
}
export async function leaders() {
  const r = await call<{ now: Leader[]; ever: Leader[]; endless: Leader[] }>("/api/leaderboard");
  if (!r.ok) throw new Error();
  return r.data;
}

/* Careers stay on this device. Each kick is saved as it leaves the foot, so a reload can't undo a miss. */
const CAREER = "onekick:career", HALL = "onekick:hall";
export type Legend = { name: string; title: string; score: number; made: number; tried: number; years: number; titles: number };
export function loadCareer(): Career | null { const c = get<Career>(CAREER); return c?.v === 1 ? c : null; }
export const saveCareer = (c: Career | null) => put(CAREER, c);
export const loadHall = () => get<Legend[]>(HALL) ?? [];
export const addLegend = (l: Legend) => put(HALL, [...loadHall(), l].sort((a, b) => b.score - a.score).slice(0, 10));

const STARS = "onekick:moments";
export const loadStars = () => get<Record<string, number>>(STARS) ?? {};
export const saveStar = (id: string, n: number) => { const s = loadStars(); if (n > (s[id] ?? 0)) put(STARS, { ...s, [id]: n }); return Math.max(n, s[id] ?? 0); };

/* Friends boards */
export const isOnline = () => !process.env.NEXT_PUBLIC_DEVICE_ONLY;
export async function crews(): Promise<Crew[]> {
  const r = await call<{ crews: Crew[] }>("/api/crew");
  if (!r.ok) throw new Error();
  return r.data.crews;
}
export async function crewDo(body: { create: true } | { join: string } | { leave: string }): Promise<{ code: string | null; crews: Crew[] }> {
  const r = await call<{ code: string | null; crews: Crew[]; error?: string }>("/api/crew", body);
  if (!r.ok) throw new Error(r.data.error ?? "Couldn't reach the board. Try again.");
  return r.data;
}

/* This week's moment */
export async function weekStats(): Promise<{ id: string; stats: Stats } | null> {
  if (!isOnline()) return null;
  try { const r = await call<{ id: string; stats: Stats }>("/api/moment"); return r.ok ? r.data : null; } catch { return null; }
}
export async function weekKick(id: string, raw: KickInput): Promise<Stats | null> {
  if (!isOnline()) return null;
  try { const r = await call<{ stats: Stats }>("/api/moment", { id, ...cleanInput(raw) }); return r.ok ? r.data.stats : null; } catch { return null; }
}
