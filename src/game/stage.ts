import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Conditions, type Scenario, rng, windSpeed } from "@/lib/rules";
import { Refs } from "./refs";
import { Squad } from "./squad";
import { BAR, HALF, RUSH, TOP, YARD, type Flight } from "@/lib/physics";

type Look = {
  sky: [string, string, string]; turf: [string, string]; paint: string; concrete: string;
  crowd: string[]; rows: number; sideRows: number; light: string; fog: string; zone: string; stars: number; roof?: string;
};
const LOOKS: Record<string, Look> = {
  primetime: { sky: ["#04303f", "#0e6470", "#f2a65e"], turf: ["#2b9150", "#237f45"], paint: "#fffaf0", concrete: "#8a5a45", crowd: ["#ff8a3c", "#fff3dd", "#19a7a0", "#ffce2b", "#b8431f", "#fff3dd"], rows: 8, sideRows: 22, light: "#fff1d8", fog: "#3b7a7c", zone: "#b8431f", stars: 160, roof: "#c06a35" },
  hometown: { sky: ["#10184f", "#4b3a86", "#f08a5d"], turf: ["#2c8a4b", "#257a41"], paint: "#f6f8ff", concrete: "#59639a", crowd: ["#ffce2b", "#f6f8ff", "#e4572e", "#3656c9", "#c7cdf0"], rows: 9, sideRows: 8, light: "#fff4d6", fog: "#6a4f86", zone: "#26378f", stars: 350 },
  bowl: { sky: ["#071a4a", "#123d8a", "#3f86d6"], turf: ["#239152", "#1c8047"], paint: "#ffffff", concrete: "#2d4f94", crowd: ["#d92b3a", "#ffffff", "#d92b3a", "#f3b6ba", "#1b2c66"], rows: 24, sideRows: 24, light: "#e9f3ff", fog: "#2a5ca6", zone: "#b3202f", stars: 120 },
  downtown: { sky: ["#1a1147", "#5b2a86", "#e0508c"], turf: ["#1f8a66", "#197a59"], paint: "#f4fbff", concrete: "#4c3a82", crowd: ["#29c5d6", "#ffffff", "#ffce2b", "#e0508c", "#8a7be0"], rows: 12, sideRows: 14, light: "#e6f7ff", fog: "#6d3a8c", zone: "#0f7f93", stars: 80 },
  moon: { sky: ["#05060f", "#0b1026", "#1c2850"], turf: ["#a3a8ba", "#979cb0"], paint: "#1d2748", concrete: "#6d7391", crowd: ["#f2f5ff", "#9fe3ff", "#ffce2b", "#d4d9ee"], rows: 6, sideRows: 5, light: "#ffffff", fog: "#1c2850", zone: "#39437a", stars: 1800 },
};
const TRAIL: Record<string, string> = { leather: "#ffffff", white: "#cfe0ff", gold: "#ffcf3f", ice: "#7fe3ff", fire: "#ff6a1f", galaxy: "#b884ff" };

const ACROSS = 48.77, LONG = 109.73;
const HOLD = 0.95;
const ease = (t: number) => t * t * (3 - 2 * t);

export type StageEvents = { doink(): void; crossed(f: Flight): void; done(f: Flight): void };

export class Stage {
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
  private venue = new THREE.Group();
  private ball = new THREE.Group();
  private shadow: THREE.Mesh;
  private decal: THREE.Mesh | null = null;
  private ribbons: THREE.Mesh[] = [];
  private weather: { pts: THREE.Points; kind: "rain" | "snow" } | null = null;
  private trail: THREE.Sprite[] = [];
  private confetti: { mesh: THREE.InstancedMesh; p: Float32Array; v: Float32Array; born: number } | null = null;
  private jump = { value: 0 };
  private clock = { value: 0 };
  private yards = 20;
  private cond: Conditions = { sky: "clear", windX: 0, windZ: 0 };
  private flight: { f: Flight; t: number; ev: StageEvents; said: Set<string> } | null = null;
  private squad: Squad | null = null;
  private refs: Refs | null = null;
  /** Seconds since the snap, or -1 while everyone is set. */
  private play = -1;
  private cue: { hold(): void; late(): void } | null = null;
  private side = 1;
  private beatAt = 0;
  private cheer = 0;
  onBeat: (hard: boolean) => void = () => {};
  private raf = 0;
  private last = 0;
  private w = 1;
  private h = 1;
  private calm = false;
  private stadium = "";
  private board: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture } | null = null;
  private ballId = "";
  private glow = dot();
  auto = true;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.25;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.scene.add(this.venue, this.ball);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.glow, color: "#000", transparent: true, opacity: 0.55, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.trail.push(s);
      this.scene.add(s);
    }
    document.addEventListener("visibilitychange", this.wake);
    this.wake();
  }

  private wake = () => {
    cancelAnimationFrame(this.raf);
    if (document.hidden) return;
    this.last = 0;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      if (!this.auto) return;
      const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0.016;
      this.last = now;
      this.step(dt);
    };
    this.raf = requestAnimationFrame(loop);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this.wake);
    free(this.scene);
    this.gl.dispose();
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.gl.setSize(this.w, this.h, false);
    this.cam.aspect = this.w / this.h;
    this.home();
  }

  /** Line everyone up for the snap. */
  set(o: { yards: number; cond: Conditions; stadium: string; ball: string; foot: "right" | "left"; scene: Scenario }) {
    if (o.stadium !== this.stadium) {
      this.stadium = o.stadium;
      const look = LOOKS[o.stadium] ?? LOOKS.hometown;
      this.build(look);
      if (this.squad) { this.scene.remove(this.squad.root); free(this.squad.root); }
      const cream = "#fff6e6", night = o.stadium === "moon" ? "#d4602a" : "#222a5e";
      this.squad = new Squad(
        { jersey: look.zone, trim: cream, pants: cream, helmet: look.zone, stripe: cream, sock: look.zone },
        { jersey: night, trim: "#ffce2b", pants: "#c3c9dd", helmet: night, stripe: "#ffce2b", sock: night },
        this.glow,
      );
      this.scene.add(this.squad.root);
    }
    this.side = o.foot === "right" ? 1 : -1;
    this.squad!.setFoot(o.foot);
    this.squad!.lineUp();
    this.refs!.call(null);
    this.play = -1;
    this.cue = null;
    this.cheer = 0;
    if (o.ball !== this.ballId) { this.ballId = o.ball; this.dressBall(o.ball); }
    this.yards = o.yards;
    this.cond = o.cond;
    this.flight = null;
    this.jump.value = 0;
    this.venue.position.z = -o.yards * YARD;
    this.paintNumber(o.yards);
    this.paintBoard(`${o.scene.us} - ${o.scene.them}`, o.scene.clock ? `${o.scene.period}  ${o.scene.clock}` : o.scene.period);
    this.setWeather();
    this.trail.forEach((s) => (s.material.opacity = 0));
    if (this.confetti) this.confetti.mesh.visible = false;
    this.carry(0);
    this.home();
  }

  private home() {
    const k = THREE.MathUtils.clamp((this.yards - 20) / 60, 0, 1);
    this.cam.fov = 54 - 11 * k;
    this.cam.position.set(0, 2.35, 5.4);
    this.cam.rotation.set(THREE.MathUtils.degToRad(-(5.5 + 3 * k)), 0, 0);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
  }

  private px(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.cam);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h };
  }

  /** The ball goes where the swipe points: extend the swipe from the ball up to the posts. */
  aim(dx: number, dy: number): number {
    const z = -this.yards * YARD;
    const b = this.px(0, 0.3, 0), t = this.px(0, BAR + 2, z), m = this.px(1, BAR + 2, z);
    const at = b.x + (dx / dy) * (t.y - b.y);
    return Math.atan2((at - t.x) / (m.x - t.x), -z);
  }

  snap(cue: { hold(): void; late(): void }) {
    this.play = 0;
    this.cue = cue;
  }

  /** Ball from the snapper's hands, through the air, to the hold. */
  private carry(t: number) {
    const fly = THREE.MathUtils.clamp((t - 0.08) / 0.5, 0, 1), down = ease(THREE.MathUtils.clamp((t - 0.62) / 0.28, 0, 1));
    const y = 0.02 + Math.sin(fly * Math.PI) * 0.55 + fly * 0.5 * (1 - down);
    this.place(0.25 * this.side * fly * (1 - down), y, -6.1 * (1 - fly), 0);
    this.ball.scale.setScalar(1.7 + 0.4 * fly);
    this.ball.rotation.set(-0.12 * down + (1 - down) * 1.35, 0, fly < 1 ? fly * 12 : 0);
  }

  kick(f: Flight, ev: StageEvents) {
    this.cue = null;
    this.squad?.kicked(f.reason === "blocked");
    this.flight = { f, t: 0, ev, said: new Set() };
  }

  private place(x: number, y: number, z: number, spin: number) {
    const far = Math.max(0, -z);
    this.ball.position.set(x, y + 0.28, z);
    this.ball.rotation.set(-0.12 - spin, 0, 0);
    this.ball.scale.setScalar(2.1 + far * 0.035);
    this.shadow.position.set(x, 0.035, z);
    const s = 0.9 + y * 0.08 + far * 0.015;
    this.shadow.scale.set(s, s, 1);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.6 / (1 + y * 0.25);
  }

  step(dt: number) {
    this.clock.value += dt;
    if (this.play >= 0) {
      const was = this.play;
      this.play += dt;
      if (!this.flight) this.carry(this.play);
      if (was < HOLD && this.play >= HOLD) this.cue?.hold();
      if (this.cue && this.play >= HOLD + RUSH) { const c = this.cue; this.cue = null; c.late(); }
    }
    this.squad?.step(dt, this.play - HOLD);
    this.refs?.step(dt);
    this.pulse(dt);
    const t = this.clock.value;
    const fl = this.flight;
    if (fl) {
      const { f, ev, said } = fl;
      const close = f.crossAt > 0 && (f.hitPost || f.feet < 3.5);
      const gap = (f.hitPost && f.doinkAt > 0 ? f.doinkAt : f.crossAt) - fl.t;
      const slow = !this.calm && close && gap < 0.42 && gap > -0.12 ? 0.28 : 1;
      fl.t += dt * slow;
      const n = f.path.length / 3 - 1;
      const i = Math.min(fl.t * 60, n), a = Math.floor(i), b = Math.min(a + 1, n), u = i - a;
      const at = (k: number) => f.path[a * 3 + k] * (1 - u) + f.path[b * 3 + k] * u;
      const x = at(0), y = at(1), z = at(2);
      this.place(x, y, z, fl.t * 15);
      // Chase from behind, always keeping the posts in frame.
      if (!this.calm && f.reason !== "blocked") {
        const goal = -this.yards * YARD;
        const p = ease(Math.min(1, fl.t / Math.max(0.6, f.crossAt > 0 ? f.crossAt : 2.2)));
        const z1 = Math.min(5.4, goal + 17);
        this.cam.position.set(THREE.MathUtils.clamp(x * 0.25, -0.7, 0.7) * p, 2.35 + 1.5 * p, 5.4 + (z1 - 5.4) * p);
        const tilt = THREE.MathUtils.degToRad(-5.5 + 10 * p);
        this.cam.rotation.x += (tilt - this.cam.rotation.x) * Math.min(1, dt * 5);
      }
      const step = Math.floor(fl.t * 45) % this.trail.length;
      if (z < -0.5 && y > 0.3) {
        const s = this.trail[step];
        s.position.copy(this.ball.position);
        s.scale.setScalar(0.5 + -z * 0.012);
        s.material.opacity = 0.5;
      }
      const once = (k: string, when: number, go: () => void) => { if (when > 0 && fl.t >= when && !said.has(k)) { said.add(k); go(); } };
      once("doink", f.doinkAt, ev.doink);
      once("cross", f.crossAt, () => { this.refs?.call(f.made ? "good" : "no"); this.paintBoard(f.made ? "It's good!" : f.reason === "short" ? "Short" : `Wide ${f.reason}`, `${this.yards} yards`); if (f.made) { this.cheer = 3; this.squad?.celebrate(); this.jump.value = 1; if (!this.calm) this.pop(); } ev.crossed(f); });
      if (f.crossAt < 0) once("down", n / 60, () => { this.refs?.call("no"); this.paintBoard(f.reason === "blocked" ? "Blocked" : "Short", `${this.yards} yards`); ev.crossed(f); });
      // Long enough to see the officials make the call.
      once("done", (f.crossAt > 0 ? f.crossAt : n / 60) + 2.1, () => ev.done(f));
    }
    for (const s of this.trail) s.material.opacity = Math.max(0, s.material.opacity - dt * 0.9);

    const mph = windSpeed(this.cond);
    this.ribbons.forEach((r, k) => {
      const g = r.geometry as THREE.PlaneGeometry, p = g.attributes.position;
      r.rotation.y = -Math.atan2(this.cond.windZ, this.cond.windX);
      const lift = Math.min(1, mph / 9);
      for (let i = 0; i < p.count; i++) {
        const u = (i % 9) / 8, row = i < 9 ? 1 : 0;
        p.setXYZ(i, u * 1.9 * (0.25 + 0.75 * lift), row * 0.42 - u * 1.5 * (1 - lift) + Math.sin(t * (4 + mph * 0.6) - u * 5 + k) * 0.13 * u, Math.sin(t * (5 + mph * 0.5) - u * 6 + k) * 0.2 * u);
      }
      p.needsUpdate = true;
    });

    if (this.weather) {
      const p = this.weather.pts.geometry.attributes.position as THREE.BufferAttribute;
      const a = p.array as Float32Array, rain = this.weather.kind === "rain";
      const fall = (rain ? 20 : 2.6) * dt, wx = this.cond.windX * 0.447 * dt * (rain ? 0.7 : 1), wz = this.cond.windZ * 0.447 * dt;
      const cz = this.cam.position.z;
      for (let i = 0; i < a.length; i += 3) {
        a[i] += wx + (rain ? 0 : Math.sin(t * 1.5 + i) * 0.006);
        a[i + 1] -= fall;
        a[i + 2] += wz;
        if (a[i + 1] < 0) a[i + 1] += 14;
        if (a[i] > 14) a[i] -= 28; else if (a[i] < -14) a[i] += 28;
        if (a[i + 2] > cz) a[i + 2] -= 34; else if (a[i + 2] < cz - 34) a[i + 2] += 34;
      }
      p.needsUpdate = true;
    }
    if (this.confetti?.mesh.visible) {
      const c = this.confetti, m = new THREE.Matrix4(), e = new THREE.Euler(), qn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
      for (let i = 0; i < c.mesh.count; i++) {
        const j = i * 3;
        c.v[j + 1] -= 7 * dt;
        for (let k = 0; k < 3; k++) { c.v[j + k] *= 1 - 1.4 * dt; c.p[j + k] += c.v[j + k] * dt; }
        qn.setFromEuler(e.set(t * 5 + i, t * 3 + i, 0));
        c.mesh.setMatrixAt(i, m.compose(v.set(c.p[j], Math.max(0.05, c.p[j + 1]), c.p[j + 2]), qn, one));
      }
      c.mesh.instanceMatrix.needsUpdate = true;
    }
    this.gl.render(this.scene, this.cam);
  }

  /** The whole stadium beats like a heart: slow before the snap, faster on the hold, loud on a make. Stays well under 3 flashes a second. */
  private pulse(dt: number) {
    const waiting = !this.flight, hold = this.play >= 0;
    this.cheer = Math.max(0, this.cheer - dt);
    this.beatAt += dt * (this.cheer > 0 ? 2.2 : hold ? 1.9 : 1.05);
    if (this.beatAt >= 1) { this.beatAt %= 1; if (waiting) this.onBeat(hold); }
    const b = Math.exp(-this.beatAt * 5), size = this.calm ? 0 : this.cheer > 0 ? 0.32 : waiting ? (hold ? 0.26 : 0.15) : 0;
    this.gl.toneMappingExposure = 1.25 - size * 0.4 + size * b * 1.6;
    if (this.cheer === 0) this.jump.value = !this.calm && waiting ? b * (hold ? 0.3 : 0.16) : 0;
  }

  private pop() {
    const n = 260, r = Math.random;
    if (!this.confetti) {
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.26), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
      mesh.frustumCulled = false;
      const cols = ["#ffce2b", "#ffffff", "#e4572e", "#4f74ff", "#3ecf7a"].map((c) => new THREE.Color(c));
      for (let i = 0; i < n; i++) mesh.setColorAt(i, cols[i % cols.length]);
      this.confetti = { mesh, p: new Float32Array(n * 3), v: new Float32Array(n * 3), born: 0 };
      this.scene.add(mesh);
    }
    const c = this.confetti, z = -this.yards * YARD;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      c.p.set([side * (HALF + 0.1), BAR + 1, z], i * 3);
      c.v.set([side * (r() * 6 - 4.5), 5 + r() * 9, 1 + r() * 7], i * 3);
    }
    c.mesh.visible = true;
  }

  private setWeather() {
    if (this.weather) { this.scene.remove(this.weather.pts); free(this.weather.pts); this.weather = null; }
    const look = LOOKS[this.stadium] ?? LOOKS.hometown, sky = this.cond.sky;
    const range: Record<string, [number, number]> = { clear: [90, 420], rain: [45, 210], snow: [40, 190], fog: [9, 105] };
    this.scene.fog = new THREE.Fog(sky === "fog" ? "#8f9cc4" : look.fog, ...range[sky]);
    if (sky !== "rain" && sky !== "snow") return;
    const n = sky === "rain" ? 1500 : 1100, a = new Float32Array(n * 3), r = rng(5);
    for (let i = 0; i < n; i++) a.set([r() * 28 - 14, r() * 14, 5 - r() * 34], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: sky === "rain" ? streak() : this.glow, size: sky === "rain" ? 0.5 : 0.15, transparent: true, opacity: sky === "rain" ? 0.75 : 0.95, depthWrite: false, fog: false }));
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.weather = { pts, kind: sky };
  }

  /** Today's distance, painted on the grass in front of the ball. */
  private paintNumber(yards: number) {
    const [c, g] = pad(1024, 768);
    const look = LOOKS[this.stadium] ?? LOOKS.hometown;
    g.fillStyle = look.paint;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.font = "800px Graduate, serif";
    g.fillText(String(yards), 512, 670, 1000);
    // Worn paint, so it reads as grass and not a sticker.
    g.globalCompositeOperation = "destination-out";
    const r = rng(yards);
    for (let i = 0; i < 5200; i++) { g.globalAlpha = r() * 0.4; g.fillRect(r() * 1024, r() * 768, 2, 4 + r() * 9); }
    const map = tex(c);
    map.anisotropy = 8;
    if (!this.decal) {
      this.decal = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.93, depthWrite: false }));
      this.decal.rotation.x = -Math.PI / 2;
      this.decal.position.set(0.55, 0.025, -3.55);
      this.scene.add(this.decal);
    }
    this.decal.position.x = -0.55 * this.side;
    const m = this.decal.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = map;
    m.needsUpdate = true;
  }

  private dressBall(id: string) {
    free(this.ball);
    this.ball.clear();
    const [c, g] = pad(256, 256), r = rng(9);
    const base: Record<string, string> = { leather: "#8f4722", white: "#eef3ff", gold: "#f2b21c", ice: "#8fdcff", fire: "#ff5a14", galaxy: "#3b1d8f" };
    g.fillStyle = base[id] ?? base.leather;
    g.fillRect(0, 0, 256, 256);
    const speck = (n: number, cols: string[], s: number) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.globalAlpha = 0.25 + r() * 0.6; g.fillRect(r() * 256, r() * 256, s * (0.5 + r()), s * (0.5 + r())); } g.globalAlpha = 1; };
    if (id === "leather") speck(2600, ["#743615", "#a65a30"], 2.4);
    if (id === "gold") speck(700, ["#fff0a8", "#c98508"], 3);
    if (id === "ice") speck(260, ["#ffffff", "#4fb8ef"], 11);
    if (id === "fire") { const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, "#ffe04a"); l.addColorStop(0.5, "#ff5a14"); l.addColorStop(1, "#b3160c"); g.fillStyle = l; g.fillRect(0, 0, 256, 256); }
    if (id === "galaxy") { speck(70, ["#e0508c", "#2e7dff", "#7b3bff"], 34); speck(220, ["#ffffff"], 2.6); }
    if (id === "leather" || id === "white") { g.fillStyle = id === "white" ? "#1d2c7a" : "#f6f8ff"; g.fillRect(0, 44, 256, 15); g.fillRect(0, 197, 256, 15); }
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 22; i++) { const u = (i / 22) * 2 - 1; prof.push(new THREE.Vector2(0.088 * Math.pow(Math.max(0, 1 - u * u), 0.72) + 0.0001, u * 0.145)); }
    const shine = id === "leather" ? 0.12 : id === "white" ? 0.4 : 0.6;
    const map = tex(c);
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshStandardMaterial({ map, roughness: 0.5, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: shine }));
    this.ball.add(body);
    const lace = new THREE.MeshBasicMaterial({ color: id === "white" ? "#1d2c7a" : "#ffffff" });
    const bar = (w: number, h: number, y: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.008), lace); b.position.set(0, y, 0.0885 - y * y * 3.2); this.ball.add(b); };
    bar(0.007, 0.1, 0);
    for (let i = -3; i <= 3; i++) bar(0.036, 0.006, i * 0.0145);
    this.trail.forEach((s) => s.material.color.set(TRAIL[id] ?? "#fff"));
  }

  private build(k: Look) {
    free(this.venue);
    this.venue.clear();
    this.ribbons = [];
    this.board = null;
    const v = this.venue, r = rng(42);
    const hue = (c: string) => new THREE.Color(c);

    // Sky
    const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: hue(k.sky[0]) }, b: { value: hue(k.sky[1]) }, c: { value: hue(k.sky[2]) } },
      vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "varying vec3 p;uniform vec3 a,b,c;void main(){float h=max(p.y,0.);vec3 k=mix(c,b,smoothstep(0.,.16,h));k=mix(k,a,smoothstep(.1,.5,h));gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}",
    }));
    v.add(sky);
    const sp = new Float32Array(k.stars * 3);
    for (let i = 0; i < k.stars; i++) { const a = r() * Math.PI * 2, y = 0.12 + r() * 0.85, f = Math.sqrt(1 - y * y) * 560; sp.set([Math.cos(a) * f, y * 560, Math.sin(a) * f], i * 3); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    v.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: "#fff", size: 2, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false })));

    // Light
    v.add(new THREE.HemisphereLight(k.light, k.turf[1], 2.1));
    const key = new THREE.DirectionalLight(k.light, 2.4);
    key.position.set(-30, 45, 40);
    v.add(key, key.target);

    // Turf. Goal posts sit at z = 0, the field runs toward the kicker.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshLambertMaterial({ color: k.turf[1] }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    const field = new THREE.Mesh(new THREE.PlaneGeometry(ACROSS, LONG), new THREE.MeshLambertMaterial({ map: turf(k, this.gl.capabilities.getMaxAnisotropy()) }));
    field.rotation.x = -Math.PI / 2;
    field.position.z = LONG / 2;
    const blades = new THREE.Mesh(new THREE.PlaneGeometry(ACROSS, LONG), new THREE.MeshBasicMaterial({ map: grass(), transparent: true, opacity: 0.5, depthWrite: false }));
    blades.rotation.x = -Math.PI / 2;
    blades.position.set(0, 0.012, LONG / 2);
    v.add(ground, field, blades);

    this.refs = new Refs();
    v.add(this.refs.root);

    // Posts
    const yellow = new THREE.MeshStandardMaterial({ color: "#ffce2b", emissive: "#ffb800", emissiveIntensity: 0.45, roughness: 0.4 });
    const tube = (h: number, rad: number) => new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 14), yellow);
    for (const s of [-1, 1]) {
      const up = tube(TOP - BAR, 0.1);
      up.position.set(s * (HALF + 0.1), (TOP + BAR) / 2, 0);
      const rib = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.42, 8, 1), new THREE.MeshBasicMaterial({ color: "#ff5a2b", side: THREE.DoubleSide, fog: false }));
      rib.position.set(s * (HALF + 0.1), TOP - 0.35, 0);
      rib.frustumCulled = false;
      this.ribbons.push(rib);
      v.add(up, rib);
    }
    const bar = tube(HALF * 2 + 0.4, 0.1);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = BAR - 0.1;
    const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, -2], [0, 1.7, -2], [0, 2.6, -1.4], [0, 2.95, 0]].map((p) => new THREE.Vector3(...p))), 20, 0.15, 12), yellow);
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.8, 16), new THREE.MeshLambertMaterial({ color: k.zone }));
    cushion.position.set(0, 0.9, -2);
    v.add(bar, neck, cushion);

    // Stands and crowd
    const spots: THREE.Matrix4[] = [], o = new THREE.Object3D();
    const concrete = new THREE.MeshLambertMaterial({ color: k.concrete });
    const stand = (x: number, z: number, turn: number, len: number, rows: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = turn;
      g.updateMatrix();
      const rise = 0.62, deep = 0.95;
      const shape = new THREE.Shape([[0, 0], [0, 1.3], [rows * deep, 1.3 + rows * rise], [rows * deep, 0]].map((p) => new THREE.Vector2(...(p as [number, number]))));
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false }), concrete);
      body.rotation.y = Math.PI / 2;
      body.position.x = -len / 2;
      g.add(body);
      for (let i = 0; i < rows; i++) for (let a = -len / 2 + 0.5; a < len / 2; a += 0.78) {
        if (r() < 0.13 || Math.abs((a + 400) % 13) < 1.1) continue;
        o.position.set(a + r() * 0.2, 1.72 + i * rise, -(i + 0.45) * deep);
        o.rotation.y = 0;
        o.scale.set(1, 0.85 + r() * 0.35, 1);
        o.updateMatrix();
        spots.push(new THREE.Matrix4().multiplyMatrices(g.matrix, o.matrix));
      }
      v.add(g);
    };
    stand(0, -13, 0, 62, k.rows);
    stand(-33, 34, Math.PI / 2, 84, k.sideRows);
    stand(33, 34, -Math.PI / 2, 84, k.sideRows);
    const part = (w: number, h: number, d: number, y: number, head: number) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
      return g.setAttribute("head", new THREE.BufferAttribute(new Float32Array(24).fill(head), 1));
    };
    const body = mergeGeometries([part(0.5, 0.62, 0.34, -0.1, 0), part(0.27, 0.29, 0.27, 0.37, 1)]);
    const fans = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial(), spots.length);
    const jump = this.jump, clock = this.clock;
    (fans.material as THREE.MeshLambertMaterial).onBeforeCompile = (s) => {
      s.uniforms.uJump = jump; s.uniforms.uT = clock;
      s.vertexShader = "uniform float uJump,uT;attribute float head;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat hh=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.2)))*43758.5);if(head>.5)vColor.rgb=mix(vec3(.16,.07,.035),vec3(.85,.5,.33),fract(hh*7.3));transformed.y+=abs(sin(uT*(5.+hh*4.)+hh*6.3))*(.05+uJump*.75)*step(.35-uJump,hh);");
    };
    const cols = k.crowd.map(hue);
    spots.forEach((m, i) => { fans.setMatrixAt(i, m); fans.setColorAt(i, cols[Math.floor(r() * cols.length)].clone().multiplyScalar(0.55 + r() * 0.45)); });
    fans.frustumCulled = false;
    v.add(fans);

    if (k.roof) { this.roof(k, k.roof); return; }

    // Light towers
    const steel = new THREE.MeshLambertMaterial({ color: "#39447e" }), lamp = new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false });
    const tall = 17 + k.rows * 0.55;
    for (const [x, z] of [[-25, -16 - k.rows], [25, -16 - k.rows], [-40 - k.sideRows * 0.5, 22], [40 + k.sideRows * 0.5, 22]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.45, tall, 8), steel);
      pole.position.set(x, tall / 2, z);
      const head = new THREE.Group();
      head.position.set(x, tall + 1.4, z);
      head.add(new THREE.Mesh(new THREE.BoxGeometry(7, 3.6, 0.4), steel));
      const bulbs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.48, 14), lamp, 15);
      for (let i = 0; i < 15; i++) { o.position.set(((i % 5) - 2) * 1.3, (Math.floor(i / 5) - 1) * 1.12, 0.22); o.rotation.y = 0; o.scale.setScalar(1); o.updateMatrix(); bulbs.setMatrixAt(i, o.matrix); }
      head.add(bulbs);
      head.lookAt(new THREE.Vector3(0, 4, 45).add(v.position));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: k.light, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      halo.position.copy(head.position);
      halo.scale.setScalar(24);
      v.add(pole, head, halo);
    }
    this.backdrop(k, r);
  }

  /** Prime time: a copper canopy over the stands, open to the weather in the middle, and one huge screen. */
  private roof(k: Look, copper: string) {
    const v = this.venue, o = new THREE.Object3D();
    const skin = new THREE.MeshLambertMaterial({ color: copper }), beam = new THREE.MeshLambertMaterial({ color: "#5c3324" });
    const strip = new THREE.MeshBasicMaterial({ color: k.light, fog: false });
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, tilt = 0) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.rotation.z = tilt;
      v.add(b);
    };
    for (const s of [-1, 1]) {
      box(30, 0.8, 112, s * 54, 23.5, 24, skin, s * -0.13);
      box(0.5, 0.6, 112, s * 38.9, 25.2, 24, strip);
      const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(30, 1.3, 0.6), beam, 15);
      for (let i = 0; i < 15; i++) { o.position.set(s * 54, 22.5, -30 + i * 7.7); o.rotation.set(0, 0, s * -0.13); o.scale.setScalar(1); o.updateMatrix(); ribs.setMatrixAt(i, o.matrix); }
      v.add(ribs);
      for (const z of [-24, 4, 32]) {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: k.light, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        halo.position.set(s * 38.5, 25, z);
        halo.scale.setScalar(20);
        v.add(halo);
      }
    }
    // Screen wall behind the posts
    box(96, 18, 1, 0, 9, -27, beam);
    box(52, 13.6, 1, 0, 14.6, -25.6, skin);
    box(96, 1.2, 16, 0, 23.6, -32, skin);
    box(96, 0.5, 0.5, 0, 22.9, -24, strip);
    const [c, g] = pad(1536, 384), map = tex(c);
    map.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(48, 12), new THREE.MeshBasicMaterial({ map, fog: false }));
    face.position.set(0, 14.6, -25);
    v.add(face);
    this.board = { g, map };
  }

  private paintBoard(main: string, sub: string) {
    if (!this.board) return;
    const { g, map } = this.board;
    g.fillStyle = "#0b3b47";
    g.fillRect(0, 0, 1536, 384);
    // Slanted bars at both ends; the middle stays clear because phones only see that part.
    ["#ff8a3c", "#ffce2b", "#19a7a0"].forEach((col, i) => {
      g.fillStyle = col;
      for (const s of [-1, 1]) { const x = 768 + s * (700 - i * 95); g.beginPath(); g.moveTo(x - 34 + 45 * s, 0); g.lineTo(x + 34 + 45 * s, 0); g.lineTo(x + 34 - 45 * s, 384); g.lineTo(x - 34 - 45 * s, 384); g.fill(); }
    });
    g.fillStyle = "#fffaf0";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "118px Graduate, serif";
    g.fillText(main, 768, 200, 590);
    g.font = "58px Graduate, serif";
    g.fillText(sub, 768, 312, 590);
    map.needsUpdate = true;
  }

  private backdrop(k: Look, r: () => number) {
    const v = this.venue, o = new THREE.Object3D(), id = this.stadium;
    if (id === "hometown") {
      const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(4.6, 15, 7), new THREE.MeshLambertMaterial({ color: "#27306d" }), 150);
      for (let i = 0; i < 150; i++) {
        const back = i < 90, s = 0.6 + r() * 0.75;
        if (back) o.position.set((i - 45) * 3.4 + r() * 3, 7 * s, -45 - r() * 22);
        else { const sd = i % 2 ? 1 : -1; o.position.set(sd * (66 + r() * 22), 7 * s, -45 + r() * 150); }
        o.scale.setScalar(s);
        o.updateMatrix();
        trees.setMatrixAt(i, o.matrix);
      }
      v.add(trees);
    }
    if (id === "downtown") {
      const [c, g] = pad(128, 256);
      g.fillStyle = "#2a1b5e";
      g.fillRect(0, 0, 128, 256);
      for (let y = 6; y < 250; y += 12) for (let x = 6; x < 122; x += 12) { const q = r(); g.fillStyle = q < 0.4 ? "#ffd98a" : q < 0.5 ? "#8fe6ff" : "#3b2a78"; g.fillRect(x, y, 6, 7); }
      const map = tex(c);
      for (let i = 0; i < 46; i++) {
        const h = 26 + r() * r() * 95, w = 11 + r() * 9, side = i > 28;
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setScalar(0.6 + r() * 0.4) }));
        b.position.set(side ? (i % 2 ? 1 : -1) * (78 + r() * 30) : (i - 14) * 10.5 + r() * 4, h / 2, side ? -40 + r() * 120 : -62 - r() * 50);
        v.add(b);
      }
    }
    if (id === "bowl") {
      // Ribbon board and roof edge
      const gold = new THREE.MeshBasicMaterial({ color: "#ffce2b" });
      const b = new THREE.Mesh(new THREE.BoxGeometry(62, 1.2, 0.3), gold);
      b.position.set(0, 17.6, -36);
      v.add(b);
    }
    if (id === "moon") {
      const [c, g] = pad(512, 512), w = g.createRadialGradient(190, 170, 40, 256, 256, 250);
      w.addColorStop(0, "#8fd0ff"); w.addColorStop(0.6, "#2f7be0"); w.addColorStop(1, "#0c2a6b");
      g.beginPath(); g.arc(256, 256, 248, 0, 7); g.clip();
      g.fillStyle = w; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 46; i++) { g.fillStyle = i % 3 ? "#ffffff" : "#4fb06d"; g.globalAlpha = i % 3 ? 0.3 : 0.75; g.beginPath(); g.ellipse(r() * 512, r() * 512, 25 + r() * 70, 10 + r() * 32, r() * 1.2 - 0.4, 0, 7); g.fill(); }
      const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), transparent: true, fog: false, depthWrite: false }));
      e.position.set(-62, 112, -330);
      e.scale.setScalar(88);
      v.add(e);
      for (let i = 0; i < 26; i++) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(14 + r() * 24, 1), new THREE.MeshLambertMaterial({ color: "#7c829c", flatShading: true }));
        m.position.set((i - 13) * 15, -7, -95 - r() * 60);
        m.scale.y = 0.6;
        v.add(m);
      }
    }
  }
}

/* ---------- painted textures ---------- */
function pad(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}
function tex(c: HTMLCanvasElement) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function dot() {
  const [c, g] = pad(128, 128), l = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  l.addColorStop(0, "rgba(255,255,255,1)"); l.addColorStop(0.25, "rgba(255,255,255,.55)"); l.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = l; g.fillRect(0, 0, 128, 128);
  return tex(c);
}
function streak() {
  const [c, g] = pad(64, 64), l = g.createLinearGradient(0, 0, 0, 64);
  l.addColorStop(0, "rgba(220,232,255,0)"); l.addColorStop(1, "rgba(220,232,255,1)");
  g.fillStyle = l; g.fillRect(31, 0, 2, 64);
  return tex(c);
}
function grass() {
  const [c, g] = pad(256, 256), r = rng(3);
  for (let i = 0; i < 5200; i++) { g.fillStyle = i % 2 ? "#0b3d22" : "#c8ffd2"; g.globalAlpha = r() * 0.28; g.fillRect(r() * 256, r() * 256, 1.4, 3 + r() * 7); }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(24, 54);
  t.anisotropy = 8;
  return t;
}
/** Top of the canvas is the far end line, under the posts. */
function turf(k: Look, aniso: number) {
  const W = 1536, H = 3456, [c, g] = pad(W, H), yd = H / 120, X = W / 53.33;
  for (let i = 0; i < 24; i++) { g.fillStyle = k.turf[i % 2]; g.fillRect(0, i * 5 * yd, W, 5 * yd + 1); }
  g.fillStyle = k.zone;
  g.fillRect(0, 0, W, 10 * yd);
  g.fillStyle = "#f6f8ff";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `${6.4 * yd}px Graduate, serif`;
  g.save(); g.translate(W / 2, 5.3 * yd); g.scale(1.35, 1); g.fillText("One Kick", 0, 0); g.restore();
  g.fillStyle = k.paint;
  for (let y = 10; y <= 110; y += 5) g.fillRect(0, y * yd - 3, W, y === 10 ? 9 : 6);
  for (let y = 11; y < 110; y++) for (const x of [0.6, 23.58, 29.75, 52]) g.fillRect(x * X, y * yd - 2, 0.67 * X, 4);
  g.font = `${3 * yd}px Graduate, serif`;
  for (let y = 20; y < 110; y += 10) {
    const n = String(y <= 60 ? y - 10 : 110 - y);
    for (const [x, t] of [[9, Math.PI / 2], [44.3, -Math.PI / 2]]) { g.save(); g.translate(x * X, y * yd); g.rotate(t); g.fillText(n, 0, 0); g.restore(); }
  }
  g.fillRect(0, 0, W, 10); g.fillRect(0, 0, 12, H); g.fillRect(W - 12, 0, 12, H);
  const t = tex(c);
  t.anisotropy = Math.min(16, aniso);
  return t;
}
function free(root: THREE.Object3D) {
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    m.geometry?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      x.dispose();
    }
  });
}
