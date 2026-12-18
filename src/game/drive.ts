/**
 * A scripted offensive play for the sideline view: eleven on eleven, a real formation,
 * a pass to a receiver who runs his route and catches it (or a handoff through a hole),
 * and a defender who makes the tackle. Everything is a pure function of time since the snap,
 * in the squad's local frame: the line of scrimmage is at z = LOS and downfield is -z.
 */
export const LOS = -6.4;
export type Act = "set" | "block" | "rush" | "run" | "carry" | "catch" | "throw" | "hand" | "drop" | "down" | "stand" | "wrap";
/** fall: 0 standing, 1 flat on the turf (ball carrier and tackler only). */
export type At = { x: number; z: number; act: Act; fall?: number };
export type Play = {
  kind: "pass" | "run";
  /** Yards gained, in metres. */
  G: number;
  target: number; tackler: number;
  bx: number; bz: number; cx: number; cz: number; ex: number; ez: number;
  throwAt: number; catchAt: number; endAt: number;
};

/** Spots relative to the line: [x, metres behind the line]. Slots match the squad's men. */
const OURS: [number, number][] = [[0, 0.3], [-12, 0.4], [-7, 1.0], [-2.1, 0.5], [-1.05, 0.4], [1.05, 0.4], [2.1, 0.5], [3.1, 0.6], [12, 0.4], [0, 4.6], [-1.3, 4.7]];
const THEIRS: [number, number][] = [[-12, -6], [-2.9, -0.9], [-0.75, -0.9], [-3.4, -5], [0, -5.2], [0.75, -0.9], [3.4, -5], [12, -6], [-6, -12], [6, -13], [2.9, -0.9]];
export const O = { C: 0, WR1: 1, SLOT: 2, TE: 7, WR2: 8, QB: 9, RB: 10 };
const LINE = [0, 3, 4, 5, 6], DL = [1, 2, 5, 10], LB = [3, 4, 6], CB = [0, 7], S = [8, 9];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** Speeds up from a standstill and arrives at full speed. */
const go = (u: number) => { u = clamp(u); return u * u * (2 - u); };
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(bx - ax, bz - az);

export function makePlay(call: string, yards: number, seed: number): Play {
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const G = Math.max(0.6, yards * 0.9144);
  if (/^run/i.test(call) || (G < 3.5 && rnd() < 0.7)) {
    const hole = (rnd() < 0.5 ? -1 : 1) * (rnd() < 0.6 ? 1.6 : 3.3), ex = hole + (rnd() - 0.5) * 3;
    const speed = Math.max(6.2, G / 2.1), endAt = 1.25 + Math.hypot(G, ex - hole) / speed;
    const tackler = G > 11 ? (ex < 0 ? 8 : 9) : LB.reduce((a, b) => (Math.abs(THEIRS[b][0] - ex) < Math.abs(THEIRS[a][0] - ex) ? b : a));
    return { kind: "run", G, target: O.RB, tackler, bx: hole, bz: 0.2, cx: hole, cz: 0.2, ex, ez: -G, throwAt: -1, catchAt: 0.55, endAt };
  }
  const route = /out/i.test(call) ? "out" : /slant/i.test(call) ? "slant" : /middle/i.test(call) ? "middle" : (["out", "slant", "middle"] as const)[Math.floor(rnd() * 3)];
  const s = rnd() < 0.5 ? -1 : 1;
  let target: number, cx: number, yac: number, ex: number;
  if (route === "middle") { target = s < 0 ? O.SLOT : O.TE; cx = s * 1.6; yac = Math.min(G * 0.3, 6); ex = cx - s * 0.6; }
  else if (route === "out") { target = s < 0 ? O.WR1 : O.WR2; cx = s * 16.5; yac = Math.min(G * 0.15, 1.5); ex = cx + s * 1.2; }
  else { target = s < 0 ? O.WR1 : O.WR2; cx = s * 5.5; yac = Math.min(G * 0.35, 8); ex = cx - s * 1.8; }
  const [x0, z0] = OURS[target], D = Math.max(1.2, G - yac), cz = -D;
  // The route: a vertical stem, then the break to the catch point.
  const bx = route === "slant" ? x0 : x0 + (cx - x0) * 0.15, bz = route === "slant" ? Math.max(cz, -2.5) : cz - (route === "out" ? 1.2 : 0.6);
  // The ball is out once the drop is done (sooner on a slant) and lands as the receiver gets there.
  const flight = 0.3 + dist(0, 5.6, cx, cz) / 24;
  const catchAt = Math.max((route === "slant" ? 0.75 : 1.05) + flight, (dist(x0, z0, bx, bz) + dist(bx, bz, cx, cz)) / 8.6);
  const endAt = catchAt + Math.max(0.35, yac / 7);
  const tackler = route === "middle" ? (G < 11 ? 4 : s < 0 ? 8 : 9) : G > 16 ? (s < 0 ? 8 : 9) : s < 0 ? 0 : 7;
  return { kind: "pass", G, target, tackler, bx, bz, cx, cz, ex, ez: -G, throwAt: catchAt - flight, catchAt, endAt };
}

/** Where one of ours (o) or theirs (d) is, t seconds after the snap. */
export function spot(team: "o" | "d", n: number, t: number, p: Play): At {
  const [x, dz] = (team === "o" ? OURS : THEIRS)[n], z = LOS + dz;
  if (t < 0) return { x, z, act: "set" };
  const over = t > p.endAt + 0.6, tt = Math.min(t, p.endAt + 0.6);
  const at = team === "o" ? ours(n, tt, p, x, z) : theirs(n, tt, p, x, z);
  const pile = (team === "o" && n === p.target) || (team === "d" && n === p.tackler);
  if (pile) {
    // The tackle: contact, both go to the turf together (driven a step forward), stay down, then get up.
    const k = t - p.endAt;
    if (k >= 0) {
      const drop = Math.min(1, k / 0.42), up = Math.max(0, Math.min(1, (k - 1.7) / 0.55));
      const fall = drop * drop * (1 - up);
      at.fall = fall;
      at.act = up > 0.6 ? "stand" : "down";
    } else if (team === "d" && k > -0.35) at.act = "wrap";
  } else if (over) at.act = "stand";
  return at;
}

function carrier(t: number, p: Play): At { return ours(p.target, t, p, ...OURS[p.target].map((v, i) => (i ? LOS + v : v)) as [number, number]); }

function ours(n: number, t: number, p: Play, x: number, z: number): At {
  const pass = p.kind === "pass";
  if (n === p.target) {
    if (t >= p.endAt) return { x: p.ex, z: LOS + p.ez, act: "down" };
    if (t >= p.catchAt) { const u = (t - p.catchAt) / (p.endAt - p.catchAt); return { x: mix(p.cx, p.ex, u), z: LOS + mix(p.cz, p.ez, u), act: "carry" }; }
    if (!pass) {
      // Mesh with the quarterback, then hit the hole.
      if (t < 0.55) { const u = go(t / 0.55); return { x: mix(x, -0.35, u), z: mix(z, LOS + 4.3, u), act: "run" }; }
      const u = (t - 0.55) / 0.7; return { x: mix(-0.35, p.bx, clamp(u)), z: mix(LOS + 4.3, LOS + p.bz, clamp(u)), act: "carry" };
    }
    // Stem, break, and arrive at the catch point as the ball does.
    const a = dist(x, z, p.bx, LOS + p.bz), b = dist(p.bx, LOS + p.bz, p.cx, LOS + p.cz), k = go(t / p.catchAt) * (a + b);
    const at: At = k < a ? { x: mix(x, p.bx, k / a), z: mix(z, LOS + p.bz, k / a), act: "run" } : { x: mix(p.bx, p.cx, (k - a) / b), z: mix(LOS + p.bz, LOS + p.cz, (k - a) / b), act: "run" };
    if (t > p.catchAt - 0.3) at.act = "catch";
    return at;
  }
  if (n === O.QB) {
    if (pass) {
      const zq = mix(z, LOS + 5.6, go(t / 0.7));
      return { x, z: zq, act: t < 0.7 ? "drop" : t > p.throwAt - 0.35 && t < p.throwAt + 0.2 ? "throw" : "stand" };
    }
    if (t < 0.7) return { x, z, act: t > 0.3 ? "hand" : "stand" };
    const u = (t - 0.7) / 0.9; return { x: mix(x, 2.2, clamp(u)), z: mix(z, LOS + 5.6, clamp(u)), act: u < 1 ? "run" : "stand" };
  }
  if (n === O.RB) return { x: mix(x, -0.9, go(t / 0.5)), z: mix(z, LOS + 4.0, go(t / 0.5)), act: "block" };
  if (LINE.includes(n) || n === O.TE) {
    if (pass) return { x, z: z + 0.9 * go(t / 0.6), act: "block" };
    return { x: x + (p.bx - x) * 0.12 * clamp(t / 1.2), z: z - 1.0 * clamp(t / 1.2), act: "block" };
  }
  // Receivers not getting the ball: go routes on a pass, run off and block on a run.
  if (pass) { const k = t < 2 ? 7.5 * t * go(t / 0.6) : 15 - 4.5 * 0.6 + (t - 2) * 3; return { x: x + Math.sign(x) * Math.min(t, 2) * 0.4, z: z - Math.max(0, k), act: t < 2.4 ? "run" : "stand" }; }
  return { x, z: z - 4 * go(t / 0.9), act: t < 0.9 ? "run" : "block" };
}

function theirs(n: number, t: number, p: Play, x: number, z: number): At {
  const pass = p.kind === "pass";
  const pursue = pass ? p.catchAt : 0.6;
  const E = { x: p.ex, z: LOS + p.ez };
  if (n === p.tackler) {
    // Shadow the ball, close in after the catch or handoff, and wrap him up at the spot.
    const start = pass ? cover(n, Math.min(t, p.catchAt), p, x, z) : { x, z };
    if (t <= pursue && pass) return { ...start, act: "run" };
    const t0 = pass ? p.catchAt : 0.3, u = go((t - t0) / (p.endAt - t0));
    if (t >= p.endAt) return { x: E.x + 0.25, z: E.z - 0.55, act: "down" };
    const s = pass ? cover(n, p.catchAt, p, x, z) : { x, z };
    return { x: mix(s.x, E.x + 0.25, u), z: mix(s.z, E.z - 0.55, u), act: "run" };
  }
  if (DL.includes(n)) {
    if (pass) return { x, z: z + 1.3 * go(t / 0.8), act: "rush" };
    return { x, z: z - 0.6 * clamp(t / 1.2), act: "rush" };
  }
  // Everyone else drops into coverage, then runs to the ball and pulls up short of the pile.
  const before = (tt: number): At => {
    if (CB.includes(n)) {
      const wr = ours(n === 0 ? O.WR1 : O.WR2, tt, p, ...OURS[n === 0 ? O.WR1 : O.WR2].map((v, i) => (i ? LOS + v : v)) as [number, number]);
      return pass ? { x: mix(x, wr.x, 0.8), z: Math.min(z, wr.z - 2), act: "drop" } : { x: wr.x, z: wr.z - 1, act: "block" };
    }
    return { x, z: z - (pass ? 3 : 0.8) * go(tt / 1.1), act: "drop" };
  };
  if (t <= pursue) return before(t);
  const s = before(pursue), d = dist(s.x, s.z, E.x, E.z), stop = 1.4 + (n % 4) * 0.5;
  const k = Math.min(6.3 * (t - pursue), Math.max(0, d - stop));
  return { x: s.x + ((E.x - s.x) / (d || 1)) * k, z: s.z + ((E.z - s.z) / (d || 1)) * k, act: k < d - stop - 0.05 ? "run" : "stand" };
}

/** A covering defender trails the receiver by a step until the catch. */
function cover(n: number, t: number, p: Play, x: number, z: number): { x: number; z: number } {
  const r = ours(p.target, t, p, ...OURS[p.target].map((v, i) => (i ? LOS + v : v)) as [number, number]);
  const k = clamp(t / 1.1);
  return { x: mix(x, r.x + Math.sign(r.x || 1) * -0.6, k), z: mix(z, r.z + 1.1, k) };
}

/** The football: snapped to the quarterback, then thrown or handed off, carried, and spotted. */
export function ballAt(t: number, p: Play): { x: number; y: number; z: number; flying: boolean } {
  if (t < 0) return { x: 0, y: 0.15, z: LOS, flying: false };
  const qb = ours(O.QB, Math.min(t, p.endAt), p, OURS[O.QB][0], LOS + OURS[O.QB][1]);
  if (t < 0.32) { const u = t / 0.32; return { x: 0, y: mix(0.15, 1.15, u) + Math.sin(u * Math.PI) * 0.35, z: mix(LOS, qb.z - 0.3, u), flying: true }; }
  if (t >= p.endAt) return { x: p.ex, y: 0.2, z: LOS + p.ez - 0.4, flying: false };
  if (p.kind === "run" && t >= p.catchAt || p.kind === "pass" && t >= p.catchAt) {
    const c = carrier(t, p);
    return { x: c.x + 0.25, y: 1.05, z: c.z - 0.15, flying: false };
  }
  if (p.kind === "run") return { x: qb.x - 0.2 * clamp((t - 0.3) / 0.25), y: 1.1, z: qb.z - 0.3, flying: false };
  if (t < p.throwAt - 0.3) return { x: qb.x + 0.15, y: 1.2, z: qb.z - 0.3, flying: false };
  if (t < p.throwAt) { const u = (t - (p.throwAt - 0.3)) / 0.3; return { x: qb.x + 0.25, y: mix(1.2, 2.0, u), z: qb.z + 0.1 * u, flying: false }; }
  const u = (t - p.throwAt) / (p.catchAt - p.throwAt), sx = qb.x + 0.25, sz = qb.z, d = dist(sx, sz, p.cx, LOS + p.cz);
  return { x: mix(sx, p.cx, u), y: mix(2.1, 1.35, u) + Math.sin(u * Math.PI) * (0.6 + d * 0.1), z: mix(sz, LOS + p.cz, u), flying: true };
}
