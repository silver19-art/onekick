import { PUBLIC_SITE } from "@/lib/site";

/** Recorded-style clips, made with ElevenLabs (credited in the rules). They live on the public site, in /sfx. */
const CLIPS = ["crowd", "roar", "cheer", "groan", "kick", "doink", "whistle", "chant", "drums", "firework", "pads"] as const;
type Clip = (typeof CLIPS)[number];
/** Measured from the files: seconds of lead-in to skip, and the gain that brings each to a common loudness. */
const FIT: Record<Clip, [skip: number, gain: number]> = {
  crowd: [0, 4.5], roar: [0, 1], cheer: [0.3, 2.8], groan: [0.2, 3], kick: [0.42, 1.4], doink: [0.16, 1], whistle: [0.04, 1], chant: [0, 1], drums: [0.9, 5], firework: [0, 4], pads: [1.24, 6],
};
const BASE = `${PUBLIC_SITE}/sfx/`;

const raw: Partial<Record<Clip, ArrayBuffer>> = {};
const ready: Partial<Record<Clip, AudioBuffer>> = {};
let ac: AudioContext | null = null;
let out: AudioNode | null = null;
let low: GainNode | null = null, high: GainNode | null = null;
let music: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
let next: ReturnType<typeof setTimeout> | undefined;
let on = true, asked = false, waiting = true, turn = 0;

/** Fetched right away but only decoded after a tap, because browsers don't allow sound before one. */
export function loadAudio() {
  if (asked || process.env.NEXT_PUBLIC_DEVICE_ONLY) return;
  asked = true;
  for (const c of CLIPS) fetch(`${BASE}${c}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => { raw[c] = b; void decode(c); }).catch(() => { /* play without it */ });
}
async function decode(c: Clip) {
  const b = raw[c];
  if (!ac || !b) return;
  delete raw[c];
  try { ready[c] = await ac.decodeAudioData(b); } catch { return; }
  if (c === "crowd" || c === "roar") bed(c);
}
/** Folds the end of a clip over its start, so it repeats without a gap. */
function seamless(a: AudioContext, b: AudioBuffer, secs: number) {
  const f = Math.min(Math.floor(secs * b.sampleRate), b.length >> 1), n = b.length - f, r = a.createBuffer(b.numberOfChannels, n, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const s = b.getChannelData(c), d = r.getChannelData(c);
    d.set(s.subarray(0, n));
    for (let i = 0; i < f; i++) { const u = (i / f) * (Math.PI / 2); d[i] = s[i] * Math.sin(u) + s[n + i] * Math.cos(u); }
  }
  return r;
}
/** Two crowds always running: a murmur, and a roar that the crowd meter brings in. */
function bed(c: "crowd" | "roar") {
  const g = c === "crowd" ? low : high;
  if (!ac || !g) return;
  const s = ac.createBufferSource();
  s.buffer = seamless(ac, ready[c]!, 0.8);
  s.loop = true;
  const fit = ac.createGain();
  fit.gain.value = FIT[c][1];
  s.connect(fit).connect(g);
  s.start(0, Math.random() * s.buffer.duration);
}
/** Call from a tap or swipe. */
export function wakeAudio() {
  if (!on) return;
  try {
    if (!ac) {
      ac = new AudioContext();
      const c = ac.createDynamicsCompressor();
      c.threshold.value = -14; c.ratio.value = 5; c.attack.value = 0.004; c.release.value = 0.22;
      c.connect(ac.destination);
      const loud = ac.createGain();
      loud.gain.value = 1.7;
      loud.connect(c);
      out = loud;
      low = ac.createGain(); low.gain.value = 0; low.connect(out);
      high = ac.createGain(); high.gain.value = 0; high.connect(out);
      for (const k of CLIPS) void decode(k);
      document.addEventListener("visibilitychange", () => { if (document.hidden) void ac?.suspend(); else if (on) void ac?.resume(); });
      ambience(waiting);
    }
    if (ac.state !== "running") void ac.resume();
  } catch { /* no audio on this device */ }
}
export function setSound(v: boolean) {
  on = v;
  if (!ac) return;
  if (v) void ac.resume(); else void ac.suspend();
}
function play(c: Clip, vol: number, { delay = 0, rate = 1 } = {}) {
  const b = ready[c];
  if (!ac || !out || !on || !b || ac.state !== "running") return null;
  const src = ac.createBufferSource(), gain = ac.createGain();
  src.buffer = b; src.playbackRate.value = rate; gain.gain.value = vol * FIT[c][1];
  src.connect(gain).connect(out);
  src.start(ac.currentTime + delay, FIT[c][0]);
  return { src, gain };
}
const vary = (by: number) => 1 + (Math.random() - 0.5) * by;

/** Follows the crowd meter, 0 to 1. */
export function setRoar(level: number) {
  if (!ac || !low || !high) return;
  low.gain.setTargetAtTime(1.1 - level * 0.3, ac.currentTime, 0.2);
  high.gain.setTargetAtTime(Math.max(0, level - 0.4) ** 1.3 * 1.1, ac.currentTime, 0.12);
}
/** Between kicks the drumline and the crowd take turns. Both stop for the snap. */
export function ambience(go: boolean) {
  waiting = go;
  clearTimeout(next);
  if (!ac) return;
  if (!go) {
    if (music) { music.gain.gain.setTargetAtTime(0, ac.currentTime, 0.12); music.src.stop(ac.currentTime + 0.7); music = null; }
    return;
  }
  next = setTimeout(() => {
    if (!document.hidden) music = turn++ % 2 ? play("chant", 0.4) : play("drums", 0.3);
    next = setTimeout(() => ambience(waiting), 12000 + Math.random() * 9000);
  }, 3500);
}
export const sfx = {
  snap() { play("pads", 0.5, { delay: 0.1, rate: vary(0.1) }); },
  kick() { play("kick", 1, { rate: vary(0.06) }); },
  block() { play("pads", 0.95, { rate: 0.9 }); },
  doink() { play("doink", 1.35, { rate: vary(0.05) }); },
  whistle() { play("whistle", 0.4, { delay: 0.15 }); },
  fireworks(times: number[]) { for (const at of times) play("firework", 0.4 + Math.random() * 0.15, { delay: at, rate: vary(0.3) }); },
  good() { play("cheer", 0.95); },
  gain() { play("cheer", 0.32, { rate: vary(0.1) }); },
  warm() { play("kick", 0.55, { rate: vary(0.08) }); },
  miss() { play("groan", 0.8); },
};
