/**
 * Ball flight. Pure and fixed-step: the browser runs it to animate the kick and
 * the server runs it again on the same three numbers to decide if it was good.
 * Metres and seconds. The ball starts at the origin and travels toward -z.
 */
import type { Conditions } from "./rules";

export const YARD = 0.9144;
export const HALF = 2.82; // half the 18.5 ft gap between uprights
export const BAR = 3.05;
export const TOP = 10.7;
const POST_R = 0.1;
const BALL_R = 0.11;
const DT = 1 / 240;
const MPH = 0.447;

/** late: the rush got there before the swipe did. */
export type KickInput = { aim: number; power: number; curve: number; late?: boolean };
/** Pro timing. The snap is caught at half a second and set down a quarter second later; a kicker is gone by 1.3 and an edge rusher arrives at 1.6. */
export const CATCH = 0.5;
/** Seconds from the snap until the ball is down and can be kicked. */
export const HOLD = 0.74;
/** Seconds from the hold until the rush arrives. A real one leaves 0.86; this is a little kinder to thumbs. */
export const RUSH = 1.3;
export type Reason = "good" | "left" | "right" | "short" | "blocked";
export type Flight = {
  made: boolean;
  reason: Reason;
  hitPost: boolean;
  /** Feet from the nearest edge at the goal line: room to spare if good, distance missed if not. */
  feet: number;
  /** x,y,z sampled at 60 per second */
  path: number[];
  crossAt: number;
  doinkAt: number;
  /** A second hit off the frame (the double doink), or -1. */
  doink2At: number;
};

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const q = (n: number) => Math.round(n * 1e4) / 1e4;

export function cleanInput(i: KickInput): KickInput {
  return { aim: q(clamp(i.aim, -0.8, 0.8)), power: q(clamp(i.power, 0, 1)), curve: q(clamp(i.curve, -1, 1)), ...(i.late ? { late: true } : {}) };
}

/** angle: how far the posts are turned away from the kicker, in radians. 0 is straight on. */
export function simulate(raw: KickInput, yards: number, c: Conditions, angle = 0): Flight {
  const k = cleanInput(raw);
  const goal = -yards * YARD;
  if (k.late) {
    const path: number[] = [];
    for (let i = 0; i <= 75; i++) { const t = i / 60; path.push(1.9 * t, Math.max(0.12, Math.abs(Math.sin(t * 4.2)) * 1.1 * Math.exp(-t)), 1.5 * t - 2.2 * t * t); }
    return { made: false, reason: "blocked", hitPost: false, feet: 0, path, crossAt: -1, doinkAt: -1, doink2At: -1 };
  }
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const heavy = c.sky === "rain" ? 0.975 : c.sky === "snow" ? 0.96 : 1;
  // Tuned to real kicks: a perfect full swing in still air carries 68 yards, the pro record, and barely clears from there.
  const speed = (15 + 15.5 * k.power) * heavy;
  const loft = 0.61;
  const flat = Math.cos(loft) * speed;
  let vx = Math.sin(k.aim) * flat, vy = Math.sin(loft) * speed, vz = -Math.cos(k.aim) * flat;
  let x = 0, y = 0.15, z = 0;
  // Wind works through air drag, so a headwind costs real distance and a crosswind drifts the ball more the longer it flies.
  const wx = c.windX * MPH, wz = c.windZ * MPH;
  // Thin mountain air means less drag.
  const drag = 0.0058 * (c.thin ? 0.8 : 1), bend = k.curve * 0.11;
  const path: number[] = [x, y, z];
  let post = 0, made = false, reason: Reason = "short", hitPost = false, crossAt = -1, doinkAt = -1, doink2At = -1, feet = 0, crossed = false, cool = 0;

  for (let n = 1; n <= 240 * 7; n++) {
    // Wind eases in with height, so it is calmer at grass level.
    const gust = clamp(0.35 + y / 12, 0.35, 1);
    const rx = vx - wx * gust, rz = vz - wz * gust;
    const s = Math.sqrt(rx * rx + vy * vy + rz * rz);
    const air = y > 0.2 ? bend : 0;
    vx += (-drag * s * rx - vz * air) * DT;
    vy += (-9.81 - drag * s * vy) * DT;
    vz += (-drag * s * rz + vx * air) * DT;
    const before = x * sa + (z - goal) * ca;
    x += vx * DT; y += vy * DT; z += vz * DT;

    if (cool > 0) cool--;
    else if (Math.abs(x * sa + (z - goal) * ca) < 0.4) {
      const R = POST_R + BALL_R;
      for (const side of [-HALF - POST_R, HALF + POST_R]) {
        const dx = x - side * ca, dz = z - goal + side * sa, d = Math.sqrt(dx * dx + dz * dz);
        if (y > BAR && y < TOP && d < R && d > 0) {
          const nx = dx / d, nz = dz / d, vn = vx * nx + vz * nz;
          if (vn < 0) {
            // A round steel upright: the ball loses most of its speed along the contact line and some of the rest, and caroms off.
            vx -= 1.5 * vn * nx; vz -= 1.5 * vn * nz; vx *= 0.7; vz *= 0.7; vy *= 0.85;
            if (!hitPost) doinkAt = n * DT; else if (doink2At < 0) doink2At = n * DT;
            hitPost = true; post = side; cool = 24;
          }
        }
      }
      // Across and through, measured from the middle of the crossbar
      const across = x * ca - (z - goal) * sa, thru = x * sa + (z - goal) * ca;
      const dy = y - (BAR - POST_R), d = Math.sqrt(dy * dy + thru * thru);
      if (Math.abs(across) < HALF && d < R && d > 0) {
        const ny = dy / d, nt = thru / d, vn = vy * ny + (vx * sa + vz * ca) * nt;
        if (vn < 0) { vy -= 1.6 * vn * ny; vx -= 1.6 * vn * nt * sa; vz -= 1.6 * vn * nt * ca; if (!hitPost) doinkAt = n * DT; else if (doink2At < 0) doink2At = n * DT; hitPost = true; cool = 24; }
      }
    }

    const across = x * ca - (z - goal) * sa;
    if (!crossed && before > 0 && x * sa + (z - goal) * ca <= 0) {
      crossed = true;
      crossAt = n * DT;
      const side = HALF - Math.abs(across), up = y - BAR;
      if (side > 0 && up > 0) { made = true; reason = "good"; feet = Math.min(side, up) * 3.281; }
      else if (side <= 0) { reason = across < 0 ? "left" : "right"; feet = -side * 3.281; }
      else { reason = "short"; feet = -up * 3.281; }
    }
    if (y < 0.12) {
      y = 0.12; vy = Math.abs(vy) * 0.45; vx *= 0.7; vz *= 0.7;
      if (!crossed && feet === 0) feet = Math.abs(z - goal) * 3.281;
    }
    if (n % 4 === 0) path.push(x, y, z);
    if (crossed && n * DT > crossAt + 1.6) break;
    if (!crossed && y <= 0.13 && vx * vx + vz * vz < 1) break;
  }
  if (!made && hitPost && !crossed) {
    reason = post < 0 ? "left" : post > 0 ? "right" : "short";
    feet = 0;
  }
  return { made, reason, hitPost, feet: Math.max(0, feet), path, crossAt, doinkAt, doink2At };
}

/** Turn a finger path (CSS pixels, y down) into power and curve. Aim needs the camera, so the stage works it out. */
export type Pt = { x: number; y: number; t: number };
export function readSwipe(pts: Pt[], height: number): { dx: number; dy: number; power: number; curve: number } | null {
  if (pts.length < 2) return null;
  const a = pts[0], b = pts[pts.length - 1];
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  if (dy > -40 || len < 50 || Math.abs(dx) > -dy * 1.6) return null;
  // Speed over the last stretch of the swipe, measured in screen heights per second.
  const ref = clamp(height, 560, 900);
  let i = pts.length - 1;
  while (i > 0 && b.t - pts[i - 1].t < 130) i--;
  if (i === pts.length - 1) i--;
  const s = pts[i];
  const v = Math.hypot(b.x - s.x, b.y - s.y) / Math.max(b.t - s.t, 16) * 1000 / ref;
  const power = clamp((v - 0.25) / 2.1, 0, 1);
  let bow = 0;
  for (const p of pts) {
    const off = ((p.x - a.x) * dy - (p.y - a.y) * dx) / len / len;
    if (Math.abs(off) > Math.abs(bow)) bow = off;
  }
  // A path that bulges left hooks back right, and the other way round.
  const dead = 0.035;
  const curve = Math.abs(bow) < dead ? 0 : clamp((bow - Math.sign(bow) * dead) / 0.2, -1, 1);
  return { dx, dy, power, curve };
}
