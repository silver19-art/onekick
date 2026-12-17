/** All sound is synthesised, so there is nothing to download or license. */
let ac: AudioContext | null = null;
let hum: GainNode | null = null;
let on = true;

function noise(a: AudioContext, secs: number) {
  const b = a.createBuffer(1, a.sampleRate * secs, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource();
  s.buffer = b;
  return s;
}
/** Call from a tap or swipe: browsers only start audio there. */
export function wakeAudio() {
  if (!on) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume();
    if (!hum) {
      const n = noise(ac, 3), f = ac.createBiquadFilter();
      n.loop = true; f.type = "bandpass"; f.frequency.value = 520; f.Q.value = 0.5;
      hum = ac.createGain(); hum.gain.value = 0.035;
      n.connect(f).connect(hum).connect(ac.destination);
      n.start();
    }
  } catch { /* no audio on this device */ }
}
export function setSound(v: boolean) {
  on = v;
  if (!v && ac) void ac.suspend();
  else if (v && ac) void ac.resume();
}
function tone(freq: number, to: number, secs: number, vol: number, type: OscillatorType = "sine", delay = 0) {
  if (!ac || !on) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + secs);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + secs);
}
function swell(peak: number, rise: number, fall: number, freq: number) {
  if (!ac || !on) return;
  const t = ac.currentTime, n = noise(ac, rise + fall), f = ac.createBiquadFilter(), g = ac.createGain();
  f.type = "bandpass"; f.frequency.setValueAtTime(freq * 0.7, t); f.frequency.linearRampToValueAtTime(freq, t + rise); f.Q.value = 0.6;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
  n.connect(f).connect(g).connect(ac.destination);
  n.start(t);
}
/** The roar follows the crowd meter. */
export function setRoar(level: number) {
  if (hum && ac) hum.gain.setTargetAtTime(0.018 + level * level * 0.2, ac.currentTime, 0.12);
}
export const sfx = {
  kick() { tone(170, 45, 0.16, 0.9); tone(900, 200, 0.04, 0.25, "triangle"); swell(0.06, 1.2, 1.4, 700); },
  snap() { tone(320, 120, 0.07, 0.3, "triangle"); },
  /** Stomping feet. The higher knock is there because phone speakers can't play the low part. */
  beat() {
    for (const [at, k] of [[0, 1], [0.15, 0.6]]) { tone(68, 42, 0.17, 0.6 * k, "sine", at); tone(190, 95, 0.09, 0.28 * k, "triangle", at); }
  },
  block() { tone(120, 40, 0.2, 0.9); swell(0.17, 0.12, 1.5, 380); },
  doink() { tone(1240, 1180, 0.9, 0.35); tone(2790, 2700, 0.5, 0.16); tone(410, 395, 0.6, 0.25, "triangle"); },
  /** One muffled boom and a crackle for each shell. */
  fireworks(times: number[]) {
    if (!ac || !on) return;
    for (const at of times) {
      tone(88, 34, 0.5, 0.42, "sine", at);
      const t = ac.currentTime + at, n = noise(ac, 0.7), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = "lowpass"; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.5);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.26, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      n.connect(f).connect(g).connect(ac.destination);
      n.start(t);
      for (let i = 0; i < 7; i++) tone(2200 + Math.random() * 2600, 1400, 0.018, 0.035, "square", at + 0.28 + Math.random() * 0.5);
    }
  },
  good() { swell(0.4, 0.18, 2.6, 1100); [523, 659, 784].forEach((f, i) => tone(f, f, 0.5, 0.09, "square", 0.1 + i * 0.11)); },
  miss() { swell(0.17, 0.12, 1.5, 380); tone(220, 130, 0.7, 0.12, "triangle", 0.05); },
};
