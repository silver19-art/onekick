import * as THREE from "three";
import { type Conditions, type Scenario, rng, windSpeed } from "@/lib/rules";
import { Fireworks } from "./fireworks";
import type { Kit } from "./player";
import { Refs } from "./refs";
import { LOOKS, NET, buildStadium, onGrass, pad, tex, type Built, type Look } from "./stadium";
import { Squad } from "./squad";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { makePlay } from "./drive";
import { BAR, CATCH, HALF, HOLD, RUSH, TOP, YARD, type Flight } from "@/lib/physics";

const TRAIL: Record<string, string> = { leather: "#ffffff", white: "#cfe0ff", gold: "#ffcf3f", ice: "#7fe3ff", fire: "#ff6a1f", galaxy: "#b884ff" };

const ease = (t: number) => t * t * (3 - 2 * t);

/** A team. `kit` overrides any part of its uniform, `board` its scoreboard color. */
type Side = { id: string; color: string; trim: string; kit?: Partial<Kit>; board?: string };
/** Paint the venue in another team's colors (end zones, crowd), e.g. when you're the visitors. */
type Venue = { zone: string; team: [string, string] };
export type StageEvents = { doink(): void; fireworks(): void; crossed(f: Flight): void; done(f: Flight): void };

/** Metres from the front of the sideline net to the kicking holder: about three and a half yards. */
const SPOT = 3.2;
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
  private show: Fireworks | null = null;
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
  onNoise: (level: number, db: number) => void = () => {};
  onBeat: () => void = () => {};
  shake = true;
  private noise = 0.3;
  private heat = 0.3;
  private raf = 0;
  private last = 0;
  private w = 1;
  private h = 1;
  private calm = false;
  private stadium = "";
  private built: Built | null = null;
  private hype = { value: 0.15 };
  private wave = { value: new THREE.Vector2(0, 0) };
  private mood: "wait" | "hold" | "flight" | "joy" | "groan" = "wait";
  private key = new THREE.DirectionalLight("#ffffff", 2.7);
  private caught: { t: number; x: number; y: number } | null = null;
  private slow = 0;
  private frames = 0;
  private level = 0;
  private ballId = "";
  private look: Look = LOOKS.primetime;
  private usBoard: string | undefined;
  private venueId = "";
  private angle = 0;
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private tmp3 = new THREE.Vector3();
  private aimAt = new THREE.Vector3();
  private sides = "";
  private glow = dot();
  auto = true;
  /** Soft studio reflections, used only on the players so helmets shine. */
  private env: THREE.Texture;

  constructor(private canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.2;
    this.gl.shadowMap.enabled = true;
    const pm = new THREE.PMREMGenerator(this.gl);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.key.position.set(-10, 17, 8);
    this.key.target.position.set(0, 0, -3.5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1536, 1536);
    Object.assign(this.key.shadow.camera, { left: -9, right: 9, top: 10, bottom: -10, near: 4, far: 42 });
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.02;
    this.scene.add(this.key, this.key.target);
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
      const raw = this.last ? (now - this.last) / 1000 : 0;
      if (raw) this.watch(raw);
      const dt = raw ? Math.min(raw, 0.05) : 0.016;
      this.last = now;
      this.step(dt);
    };
    this.raf = requestAnimationFrame(loop);
  };

  /** If a phone can't keep up, trade sharpness and then shadows for smooth motion. */
  private watch(raw: number) {
    if (raw > 0.25 || this.level >= 3) return;
    this.frames++;
    this.slow += raw;
    if (this.frames < 50) return;
    const avg = this.slow / this.frames;
    this.frames = this.slow = 0;
    if (avg < 0.026) return;
    this.level++;
    if (this.level === 2) this.key.castShadow = false;
    this.resize(this.w, this.h, true);
  }

  dispose() {
    this.built?.sheets.forEach((t) => t.dispose());
    cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this.wake);
    free(this.scene);
    this.gl.dispose();
  }

  resize(w: number, h: number, keep = false) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, [2, 1.5, 1.25, 1][this.level]));
    this.gl.setSize(this.w, this.h, false);
    this.cam.aspect = this.w / this.h;
    if (keep) this.cam.updateProjectionMatrix(); else this.home();
  }

  /** Line everyone up for the snap. */
  set(o: { heat: number; yards: number; angle: number; cond: Conditions; stadium: string; ball: string; foot: "right" | "left"; scene: Scenario; team?: Side; foe?: Side; venue?: Venue }) {
    const place = `${o.stadium}/${o.team?.id ?? ""}/${o.venue?.zone ?? ""}`, sides = `${place}/${o.foe?.id ?? ""}`;
    if (sides !== this.sides) {
      const base = LOOKS[o.stadium] ?? LOOKS.primetime;
      const look: Look = o.venue ? { ...base, ...o.venue } : o.team ? { ...base, zone: o.team.color, team: [o.team.color, o.team.trim] } : base;
      const cream = "#f2eadb", night = o.stadium === "moon" ? "#b24d1f" : "#222a5e", white = "#eceeee";
      const own = o.team?.color ?? look.zone;
      const home: Kit = { jersey: own, trim: cream, pants: "#e8e0d2", helmet: own, stripe: o.team?.trim ?? cream, sock: own, ...o.team?.kit };
      // Visitors wear road whites in a career, so any two teams can be told apart.
      const away: Kit = o.foe ? { jersey: white, trim: o.foe.color, pants: o.foe.color, helmet: o.foe.color, stripe: o.foe.trim, sock: white } : { jersey: night, trim: "#f5c21b", pants: "#b9bfd0", helmet: night, stripe: "#f5c21b", sock: night };
      if (o.foe?.kit) Object.assign(away, o.foe.kit);
      this.usBoard = o.team?.board;
      this.look = look;
      if (place !== this.venueId) { this.venueId = place; this.stadium = o.stadium; this.build(look, { home, away }); }
      this.sides = sides;
      if (this.squad) { this.scene.remove(this.squad.root); free(this.squad.root); }
      this.squad = new Squad(home, away, this.glow);
      this.squad.root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m?.userData?.env) { m.envMap = this.env; m.envMapIntensity = m.userData.env; }
      });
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
    this.venue.rotation.y = o.angle;
    this.angle = o.angle;
    this.venue.updateMatrixWorld(true);
    this.caught = null;
    this.built!.hit.value.z = 0;
    this.paintNumber(o.yards);
    this.paintScore(o.scene);
    this.mood = "wait";
    this.heat = o.heat;
    this.noise = Math.min(this.noise, 0.38);
    this.setWeather();
    this.trail.forEach((s) => (s.material.opacity = 0));
    this.show!.stop();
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
    // Flat and nose-first at about 35 mph, three and a half turns, so the laces arrive on top and end up facing the posts.
    const fly = THREE.MathUtils.clamp((t - 0.09) / (CATCH - 0.09), 0, 1), down = ease(THREE.MathUtils.clamp((t - CATCH - 0.03) / (HOLD - CATCH - 0.05), 0, 1));
    const y = (-0.08 + fly * 0.4 + Math.sin(fly * Math.PI) * 0.1) * (1 - down);
    this.place(0.22 * this.side * fly * (1 - down), y, -6.1 * (1 - fly) - 0.12 * fly * (1 - down), 0);
    this.ball.scale.setScalar(1.7 + 0.4 * fly);
    this.ball.rotation.set(THREE.MathUtils.lerp(Math.PI / 2 - 0.07 * Math.cos(fly * Math.PI), -0.12, down), fly * 7 * Math.PI, 0);
  }

  kick(f: Flight, ev: StageEvents) {
    this.cue = null;
    this.squad?.kicked(f.reason === "blocked");
    this.flight = { f, t: 0, ev, said: new Set() };
    this.aimAt.copy(this.cam.getWorldDirection(this.tmp).multiplyScalar(20).add(this.cam.position));
  }

  private place(x: number, y: number, z: number, spin: number, yaw = 0, tip = 0, near = 1) {
    const far = Math.max(0, -z);
    this.ball.position.set(x, y + 0.28 * near, z);
    this.ball.rotation.set(-0.12 - spin, Math.PI + yaw, tip);
    this.ball.scale.setScalar(THREE.MathUtils.lerp(1.15, 2.1 + far * 0.035, near));
    this.shadow.position.set(x, 0.035, z);
    const s = 0.9 + y * 0.08 + far * 0.015;
    this.shadow.scale.set(s, s, 1);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.6 / (1 + y * 0.25);
  }

  /* ---------- the sideline: watch the drive, warm up into the net ---------- */
  private sideFov = 60;
  private sl: { t: number; i: number; lines: number[]; calls: string[]; yaw: number; pitch: number; to: THREE.Vector3; from: THREE.Vector3; ev: { play(i: number): void; done(): void }; warm: THREE.Object3D; net: THREE.Group; shot: { t: number; dx: number; up: number } | null; spin: number; follow: boolean; goal: { yaw: number; pitch: number } | null } | null = null;
  private static PLAY = 6.5;
  private line(l: number) { return -this.yards * YARD + (10 + l) * YARD; }
  /** Just off the field, in front of the bench (the bench starts about 27 m out). */
  private camAt() { return new THREE.Vector3(-25.4, 1.72, -4.6); }
  /** First person on the home sideline while the offense drives. lines: yards from the goal at each snap, ending where the kick is. */
  sideline(lines: number[], ev: { play(i: number): void; done(): void }, calls: string[] = []) {
    this.leaveSideline();
    this.venue.rotation.y = 0;
    this.venue.updateMatrixWorld(true);
    // Modelled on the sideline cage most pro and college kickers warm up into: about 4 ft wide, 7.5 ft tall and 3.5 ft deep,
    // black steel frame, black twine on the back, sides and top, open at the front, with a kicking block a few yards away.
    const c = this.camAt(), net = new THREE.Group(), warm = this.ball.clone(), W = 1.22, H = 2.29, D = 1.07;
    const steel = new THREE.MeshStandardMaterial({ color: "#1b1d22", roughness: 0.45, metalness: 0.5 });
    const bar = (a: THREE.Vector3, b: THREE.Vector3) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, a.distanceTo(b), 8), steel); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); net.add(m); };
    const P = (x: number, y: number, z: number) => new THREE.Vector3(x * W / 2, y * H, -z * D);
    for (const x of [-1, 1]) { bar(P(x, 0, 0), P(x, 1, 0)); bar(P(x, 0, 1), P(x, 0.82, 1)); bar(P(x, 1, 0), P(x, 0.82, 1)); bar(P(x, 0, 0), P(x, 0, 1)); }
    bar(P(-1, 1, 0), P(1, 1, 0)); bar(P(-1, 0.82, 1), P(1, 0.82, 1)); bar(P(-1, 0, 1), P(1, 0, 1));
    const [cv, g] = pad(256, 256);
    g.strokeStyle = "rgba(20,22,28,.9)"; g.lineWidth = 4;
    for (let i = 0; i <= 256; i += 21) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 10, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i + 6); g.stroke(); }
    const t = tex(cv, true); t.repeat.set(2, 3);
    const twine = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const panel = (w: number, h: number, at: THREE.Vector3, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 6, 6), twine); m.position.copy(at); m.rotation.set(rx, ry, 0); net.add(m); return m; };
    const back = panel(W, H * 0.82, P(0, 0.41, 1));
    for (const x of [-1, 1]) panel(D, H * 0.9, P(x, 0.45, 0.5), Math.PI / 2);
    panel(W, Math.hypot(D, H * 0.18), P(0, 0.91, 0.5), 0, -Math.PI / 2 + Math.atan2(H * 0.18, D));
    // A spring-arm kicking holder: the arm comes up beside the ball, on the side a holder's hand would be, the kind kickers use on the sideline without a teammate: a rubber base with a
    // thin steel arm whose pad rests on the top of the ball, so it stands up on its own.
    const holder = new THREE.Group(), rubber = new THREE.MeshStandardMaterial({ color: "#16181d", roughness: 0.9 }), orange = new THREE.MeshStandardMaterial({ color: "#f26a1b", roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.3), rubber); base.position.y = 0.011; holder.add(base);
    const tee = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.08), orange); tee.position.set(0, 0.036, 0); holder.add(tee);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), steel); const hs = this.side || 1; arm.position.set(hs * 0.17, 0.16, 0); holder.add(arm);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.016, 0.07), orange); cap.position.set(hs * 0.11, 0.3, 0); cap.rotation.z = hs * -0.35; cap.scale.set(2.4, 1.1, 0.7); holder.add(cap);
    holder.position.set(0, 0, SPOT); net.add(holder);
    net.position.set(c.x, 0, c.z - 1.7 - SPOT);
    net.userData.back = back;
    this.scene.add(net, warm);
    this.squad!.qb = false;
    this.sl = { t: 0, i: 0, lines, calls, yaw: -1.45, pitch: -0.08, to: new THREE.Vector3(), from: new THREE.Vector3(), ev, warm, net, shot: null, spin: 0, follow: true, goal: null };
    this.restWarm();
    this.snapAt(0);
    ev.play(0);
  }
  /** A fresh ball stood up in the holder. */
  private restWarm(pop = 1) { const s = this.sl!; s.warm.position.set(s.net.position.x, 0.2, s.net.position.z + SPOT); s.warm.rotation.set(-0.12, 0, 0); s.warm.scale.setScalar(1.15 * pop); s.warm.visible = true; }
  private snapAt(i: number) {
    const s = this.sl!, z = this.line(s.lines[i]), last = i >= s.lines.length - 1;
    this.squad!.shift = z + 6.4;
    // Every snap but the last is a real play from scrimmage; the last one lines up the field goal unit.
    this.squad!.drive = last ? null : makePlay(s.calls[i + 1] ?? "", s.lines[i] - s.lines[i + 1], i * 31 + s.lines[i]);
    this.squad!.lineUp();
    this.place(0, 0, z, 0);
    this.ball.scale.setScalar(1.15);
  }
  leaveSideline() {
    const s = this.sl;
    if (!s) return;
    this.sl = null;
    this.scene.remove(s.net, s.warm);
    free(s.net);
    this.squad!.qb = false;
    this.squad!.drive = null;
    this.squad!.shift = 0;
    this.squad!.lineUp();
    this.venue.rotation.y = this.angle;
    this.venue.updateMatrixWorld(true);
    this.carry(0);
    this.cam.rotation.order = "XYZ";
    this.home();
  }
  /** Drag to look around. */
  lookAround(dx: number, dy: number) {
    const s = this.sl;
    if (!s || (s.goal && !s.follow)) return;
    s.follow = false; s.goal = null;
    s.yaw = THREE.MathUtils.clamp(s.yaw + dx * 0.0045, -2.9, 1.2);
    s.pitch = THREE.MathUtils.clamp(s.pitch + dy * 0.003, -0.55, 0.35);
  }
  get facingNet() { return !!this.sl && Math.abs(this.sl.yaw) < 0.6; }
  /** Turn to the net, or back to the field. */
  face(to: "net" | "field") { const s = this.sl; if (!s) return; s.follow = to === "field"; s.goal = to === "net" ? { yaw: 0, pitch: -0.32 } : null; }
  /** A warm-up kick into the net. Returns a word on how it felt and whether it counts. */
  netKick(r: { dx: number; dy: number; power: number; curve: number }) {
    const s = this.sl;
    if (!s || s.shot) return null;
    const lean = r.dx / -r.dy;
    s.shot = { t: 0, dx: THREE.MathUtils.clamp(lean * 1.6 + r.curve * 0.25, -0.5, 0.5), up: 0.5 + r.power * 1.3 };
    const good = r.power >= 0.42 && Math.abs(lean) < 0.24 && Math.abs(r.curve) < 0.45;
    const word = good ? (r.power > 0.8 ? "Pure. That one felt great." : "Good swing.") : r.power < 0.42 ? "Too soft. Swipe faster." : Math.abs(r.curve) >= 0.45 ? "Hooked it. Keep the swipe straight." : lean < 0 ? "Pulled it left." : "Pushed it right.";
    return { good, word };
  }
  private sideStep(dt: number) {
    const s = this.sl!, P = Stage.PLAY;
    s.t += dt;
    const into = s.t - s.i * P, last = s.i >= s.lines.length - 1;
    // Each play: about two and a half seconds to line up, then the snap and the play itself.
    const since = into - 2.4;
    this.squad!.step(dt, last ? -9 : since);
    if (!last) {
      const sq = this.squad!, b = sq.ball, d = sq.drive!;
      // A thrown ball spirals nose first; otherwise it is tucked or on the grass.
      const spin = sq.ballFlying ? since * 3 : 0;
      this.place(b.x, b.y, b.z, spin, 0, sq.ballFlying ? since * 28 : 0, 0);
      if (since >= d.endAt && since - dt < d.endAt) this.cheer = 0.6;
      if (into >= P) { s.i++; this.snapAt(s.i); s.ev.play(s.i); }
    } else if (into > 2.2) { const ev = s.ev; this.leaveSideline(); ev.done(); return; }
    // Warm-up ball: off the holder, into the back of the net, it drops and is cleared away, and a new ball is set in the holder.
    if (s.shot) {
      const k = (s.shot.t += dt), w = s.warm, n = s.net.position, F = 0.34;
      const back = s.net.userData.back as THREE.Mesh;
      if (k < F) { const u = k / F; w.position.set(n.x + s.shot.dx * u, 0.2 + s.shot.up * u + Math.sin(u * Math.PI) * 0.35, n.z + SPOT - (SPOT + 0.85) * u); w.rotation.x -= dt * 34; w.scale.setScalar(1.15); }
      else if (k < 0.9) { w.position.y = Math.max(0.13, w.position.y - dt * 3.4); w.position.z = n.z - 0.85; w.rotation.x -= dt * 4; if (k > 0.7) w.scale.setScalar(1.15 * Math.max(0.01, (0.9 - k) / 0.2)); }
      else if (s.shot.t - dt < 0.9) {
        // The kicked ball is gone; the next one is set in the holder.
        this.restWarm(0.01);
      } else if (k < 1.15) { const u = (k - 0.9) / 0.25; w.scale.setScalar(1.15 * Math.min(1, 0.01 + u * 1.1)); }
      else { s.shot = null; this.restWarm(); }
      back.position.z = -1.07 - Math.max(0, Math.sin(Math.min(1, Math.max(0, k - F) / 0.5) * Math.PI)) * 0.22 * Math.exp(-Math.max(0, k - F) * 3);
    }
    // Until you look somewhere yourself, your eyes follow the ball.
    if (s.follow) { const b = this.ball.position, c0 = this.camAt(); s.yaw += (Math.atan2(-(b.x - c0.x), -(b.z - c0.z)) - s.yaw) * Math.min(1, dt * 2.5); s.pitch += (Math.atan2(0.9 - c0.y, Math.max(3, Math.hypot(b.x - c0.x, b.z - c0.z))) - s.pitch) * Math.min(1, dt * 2); }
    else if (s.goal) { s.yaw += (s.goal.yaw - s.yaw) * Math.min(1, dt * 5); s.pitch += (s.goal.pitch - s.pitch) * Math.min(1, dt * 5); }
    const c = this.camAt();
    this.cam.rotation.order = "YXZ";
    // Following the drive, zoom like a sideline TV camera so the players fill the frame; at the net or looking around, a normal view.
    const b = this.ball.position, far = Math.hypot(b.x - c.x, b.z - c.z);
    const want = s.follow ? THREE.MathUtils.clamp(2 * Math.atan(8 / Math.max(1, far)) * 180 / Math.PI, 26, 60) : 60;
    this.sideFov += (want - this.sideFov) * Math.min(1, dt * 2.5);
    this.cam.fov = this.sideFov; this.cam.updateProjectionMatrix();
    this.cam.position.copy(c);
    this.cam.rotation.set(s.pitch, s.yaw, 0);
    this.cam.updateMatrixWorld();
  }

  step(dt: number) {
    this.clock.value += dt;
    if (this.sl) this.sideStep(dt);
    if (this.play >= 0) {
      const was = this.play;
      this.play += dt;
      if (!this.flight) this.carry(this.play);
      if (was < HOLD && this.play >= HOLD) this.cue?.hold();
      if (this.cue && this.play >= HOLD + RUSH) { const c = this.cue; this.cue = null; c.late(); }
    }
    if (this.mood === "wait" && this.play >= 0) this.mood = "hold";
    if (this.mood === "hold" && this.flight) this.mood = "flight";
    const want = { wait: 0.16, hold: 0.34, flight: 0.5, joy: 0.97, groan: 0.02 }[this.mood];
    this.hype.value += (want - this.hype.value) * Math.min(1, dt * (this.mood === "joy" ? 7 : 2.5));
    if (this.built?.ribbon && !this.calm) this.built.ribbon.offset.x -= dt * 0.012;
    if (!this.sl) this.squad?.step(dt, this.play - HOLD);
    this.refs?.step(dt);
    this.pulse(dt);
    const t = this.clock.value;
    const fl = this.flight;
    if (fl) {
      const { f, ev, said } = fl;
      const close = f.hitPost || (f.crossAt > 0 && f.feet < 3.5);
      const gap = (f.hitPost && f.doinkAt > 0 ? f.doinkAt : f.crossAt) - fl.t;
      // Every kick eases down as it reaches the posts so you can watch it go through; close calls slow down even more.
      const ease = f.crossAt > 0 || f.hitPost ? 1 - 0.55 * Math.exp(-((gap - 0.05) ** 2) / 0.09) : 1;
      const slow = !this.calm && close && gap < 0.42 && gap > -0.12 ? 0.28 : this.calm ? 1 : ease;
      fl.t += dt * slow;
      const n = f.path.length / 3 - 1;
      const i = Math.min(fl.t * 60, n), a = Math.floor(i), b = Math.min(a + 1, n), u = i - a;
      const at = (k: number) => f.path[a * 3 + k] * (1 - u) + f.path[b * 3 + k] * u;
      let x = at(0), y = at(1), z = at(2);
      // The net stops the ball, gives a little, and drops it.
      if (f.crossAt > 0 && fl.t > f.crossAt && this.built) {
        const p = this.venue.worldToLocal(new THREE.Vector3(x, y, z)), hit = this.built.hit.value;
        if (!this.caught && p.z < NET.z && p.z > NET.z - 2.5 && Math.abs(p.x) < NET.w / 2 - 0.3 && p.y > NET.low + 0.2 && p.y < NET.high) {
          this.caught = { t: fl.t, x: p.x, y: p.y };
          hit.set(p.x, p.y - (NET.low + NET.high) / 2, 0);
        }
        if (this.caught) {
          const age = fl.t - this.caught.t, give = Math.exp(-age * 3.2) * Math.sin(Math.min(age * 9, Math.PI * 3));
          hit.z = give;
          const w = this.venue.localToWorld(new THREE.Vector3(this.caught.x, Math.max(0.14, this.caught.y - 4.9 * Math.max(0, age - 0.12) ** 2), NET.z + 0.3 - Math.max(0, give) * 1.6));
          x = w.x; y = w.y; z = w.z;
        }
      }
      // Makes turn end over end cleanly. Misses wobble off their axis, and a blocked ball tumbles every which way as it bounces.
      const bad = f.reason === "blocked" ? 2 : f.made ? 0 : 1, t = fl.t;
      const roll = bad === 2 ? t * 31 * Math.exp(-t * 0.9) : this.caught ? this.caught.t * 15 + (t - this.caught.t) * 2 : t * (bad ? 17 : 15);
      const yaw = bad === 2 ? Math.sin(t * 11) * 1.4 + t * 6 : bad ? Math.sin(t * 8.5) * Math.min(1, t * 1.5) * 0.45 : 0;
      const tip = bad === 2 ? t * 9 * Math.exp(-t * 0.6) : bad ? Math.cos(t * 6.3) * Math.min(1, t * 1.5) * 0.3 : 0;
      // Near the posts the ball shrinks back to its true size and height, so what you see touch the upright is what the physics hit.
      const near = THREE.MathUtils.smoothstep(Math.hypot(x, z + this.yards * YARD), 4, 13);
      this.place(x, y, z, roll, yaw, tip, near);
      // Trail the ball from behind and a little above, close enough to watch it turn over, with the posts kept in frame.
      if (!this.calm && f.reason !== "blocked") {
        const goal = -this.yards * YARD, k = Math.min(1, dt * 3.4);
        const want = this.tmp.set(THREE.MathUtils.clamp(x * 0.6, -4, 4), Math.max(2.35, y * 0.85 + 1.2), Math.min(5.4, Math.max(z + 9.5, goal + 11)));
        this.cam.position.lerp(want, k);
        this.aimAt.lerp(this.tmp2.set(x, y, z).lerp(this.tmp3.set(0, BAR + 1.5, goal), 0.22), Math.min(1, dt * 6));
        this.cam.lookAt(this.aimAt);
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
      if (f.doink2At > 0) once("doink2", f.doink2At, ev.doink);
      once("cross", f.crossAt, () => { this.refs?.call(f.made ? "good" : "no"); this.mood = f.made ? "joy" : "groan"; this.paintCall(f.hitPost && !f.made ? "Off the post!" : f.made ? "It's good!" : f.reason === "short" ? "Short" : `Wide ${f.reason}`, `${this.yards} yards`, f.made); if (f.made) { this.cheer = 3; this.squad?.celebrate(); this.jump.value = 1; if (!this.calm && this.look.back !== "dome") { this.show?.fire(this.h / 844 * this.gl.getPixelRatio() * (54 / this.cam.fov)); ev.fireworks(); } } ev.crossed(f); });
      // Off the upright and back into the field: the refs wave it off right after the doink instead of waiting for the ball to stop.
      const bounced = f.crossAt < 0 && f.hitPost && f.doinkAt > 0, last = Math.max(f.doinkAt, f.doink2At);
      if (f.crossAt < 0) once("down", bounced ? last + 0.55 : n / 60, () => { this.refs?.call("no"); this.mood = "groan"; this.paintCall(f.reason === "blocked" ? "Blocked" : bounced ? (f.doink2At > 0 ? "Double doink" : f.reason === "short" ? "Off the crossbar" : `Off the ${f.reason} upright`) : "Short", `${this.yards} yards`, false); ev.crossed(f); });
      // Long enough to see the officials make the call, and the fireworks on a make.
      once("done", (f.crossAt > 0 ? f.crossAt : bounced ? Math.min(n / 60, f.doinkAt + 1.4) : n / 60) + (f.made && !this.calm ? 2.9 : 2.1), () => ev.done(f));
    }
    for (const s of this.trail) s.material.opacity = Math.max(0, s.material.opacity - dt * 0.9);

    const mph = windSpeed(this.cond);
    this.ribbons.forEach((r, k) => {
      const g = r.geometry as THREE.PlaneGeometry, p = g.attributes.position;
      r.rotation.y = -Math.atan2(this.cond.windZ, this.cond.windX) - this.venue.rotation.y;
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
      this.weather.pts.position.x = this.sl ? this.cam.position.x : 0;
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
    this.show?.step(dt);
    const k = this.rattle();
    this.cam.position.x += k.x; this.cam.position.y += k.y; this.cam.rotation.x += k.pitch; this.cam.rotation.z += k.roll;
    this.gl.render(this.scene, this.cam);
    this.cam.position.x -= k.x; this.cam.position.y -= k.y; this.cam.rotation.x -= k.pitch; this.cam.rotation.z -= k.roll;
    if (k.x) this.cam.updateMatrixWorld();
  }

  /**
   * Crowd noise, 0 to 1. It creeps up while you stand over the ball, surges on the snap, hushes in flight.
   * Louder means more shake, more roar and a wobblier wind reading. `heat` is how big the moment is.
   */
  private pulse(dt: number) {
    const m = this.mood, h = this.heat;
    const want = m === "wait" ? 0.46 + 0.4 * h : m === "hold" ? 0.74 + 0.26 * h : m === "flight" ? 0.5 : m === "joy" ? 1 : 0.12;
    const speed = m === "wait" ? 0.22 : m === "hold" ? 1.5 : m === "joy" ? 5 : 1.8;
    this.noise += (want - this.noise) * Math.min(1, dt * speed);
    const n = this.noise, t = this.clock.value;
    this.cheer = Math.max(0, this.cheer - dt);
    this.beatAt += dt * (m === "hold" || m === "joy" ? 2.1 : 1.2 + n * 0.5);
    if (this.beatAt >= 1) { this.beatAt %= 1; if (m === "hold") this.onBeat(); }
    const b = Math.exp(-this.beatAt * 4.2);
    this.wave.value.set(this.beatAt * 32, this.calm ? 0 : n * n * (1 - this.beatAt * 0.3));
    this.jump.value = this.calm ? 0 : this.cheer > 0 ? 1 : n * n * (0.25 + b * 0.3);
    this.built?.pulse(this.calm ? 0.3 : n * (0.35 + b * 0.5));
    const level = Math.min(1, Math.max(0, n + (Math.sin(t * 7.3) + Math.sin(t * 12.1 + 1)) * 0.018));
    this.onNoise(level, Math.round(76 + level * 46));
  }

  /** Camera rattle for this frame only. It never touches the aim, so a swipe always goes where it points. */
  private rattle() {
    const t = this.clock.value, over = Math.max(0, (this.noise - 0.42) / 0.58), thump = Math.exp(-this.beatAt * 6);
    const a = !this.shake || this.calm || this.sl || this.mood === "flight" ? 0 : over * over * (0.55 + thump * 0.75);
    const w = (f: number, p: number) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 1.73 + p * 2.1) * 0.4;
    return { x: w(71, 0) * 0.05 * a, y: w(83, 2) * 0.045 * a, pitch: w(64, 4) * 0.0062 * a, roll: w(53, 1) * 0.0085 * a };
  }

  private setWeather() {
    if (this.weather) { this.scene.remove(this.weather.pts); free(this.weather.pts); this.weather = null; }
    const look = this.look, sky = this.cond.sky;
    const range: Record<string, [number, number]> = { clear: [70, 520], rain: [40, 260], snow: [34, 230], fog: [10, 150] };
    this.scene.fog = new THREE.Fog(sky === "fog" ? "#8d95a6" : look.haze, ...range[sky]);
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
    const look = this.look;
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
      this.decal = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.1), onGrass(new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.95, depthWrite: false }), 0.75));
      this.decal.receiveShadow = true;
      this.decal.rotation.x = -Math.PI / 2;
      this.decal.position.set(0.55, 0.025, -3.55);
      this.scene.add(this.decal);
    }
    // At an angle it would land on the real yard numbers
    this.decal.visible = Math.abs(this.venue.rotation.y) < 0.07;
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
    body.castShadow = true;
    const lace = new THREE.MeshBasicMaterial({ color: id === "white" ? "#1d2c7a" : "#ffffff" });
    const bar = (w: number, h: number, y: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.008), lace); b.position.set(0, y, 0.0885 - y * y * 3.2); this.ball.add(b); };
    bar(0.007, 0.1, 0);
    for (let i = -3; i <= 3; i++) bar(0.036, 0.006, i * 0.0145);
    this.trail.forEach((s) => s.material.color.set(TRAIL[id] ?? "#fff"));
  }

  private build(k: Look, kits: { home: Kit; away: Kit }) {
    this.built?.sheets.forEach((t) => t.dispose());
    free(this.venue);
    this.venue.clear();
    this.ribbons = [];
    const v = this.venue;
    this.built = buildStadium(this.gl, k, kits, this.glow, { hype: this.hype, jump: this.jump, time: this.clock, wave: this.wave });
    this.built.flashes.visible = !this.calm;
    v.add(this.built.root);
    this.key.color.set(k.light);
    this.show = new Fireworks(k.team);
    v.add(this.show.points);
    this.refs = new Refs();
    v.add(this.refs.root);

    // Goal posts stand at z = 0. The field runs toward the kicker.
    const yellow = new THREE.MeshStandardMaterial({ color: "#f5c21b", emissive: "#f0a800", emissiveIntensity: 0.22, roughness: 0.35, metalness: 0.1 });
    const tube = (h: number, rad: number) => new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 16), yellow);
    for (const s of [-1, 1]) {
      const up = tube(TOP - BAR, 0.075);
      up.position.set(s * (HALF + 0.1), (TOP + BAR) / 2, 0);
      const rib = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.42, 8, 1), new THREE.MeshLambertMaterial({ color: "#ff5a2b", emissive: "#a02c08", side: THREE.DoubleSide }));
      rib.position.set(s * (HALF + 0.1), TOP - 0.2, 0);
      rib.scale.set(0.62, 0.42, 0.62);
      rib.frustumCulled = false;
      this.ribbons.push(rib);
      v.add(up, rib);
    }
    const bar = tube(HALF * 2 + 0.36, 0.085);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = BAR - 0.1;
    const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, -2], [0, 1.7, -2], [0, 2.6, -1.4], [0, 2.95, 0]].map((p) => new THREE.Vector3(...p))), 24, 0.14, 14), yellow);
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.85, 20), new THREE.MeshStandardMaterial({ color: k.zone, roughness: 0.6 }));
    cushion.position.set(0, 0.93, -2);
    v.add(bar, neck, cushion);
  }

  /** Broadcast-style score bug. Phones only see the middle, so everything that matters sits there. */
  private paintScore(s: Scenario) {
    const b = this.built?.board;
    if (!b) return;
    const { g, map } = b, k = this.look, font = (w: number, px: number) => `${w} ${px}px 'Archivo Variable', sans-serif`;
    this.screen(g, k);
    g.textAlign = "center"; g.textBaseline = "middle";
    const side = (x: number, label: string, n: number, color: string) => {
      g.fillStyle = color; g.fillRect(x - 118, 66, 236, 252);
      g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(x - 118, 66, 236, 58);
      g.fillStyle = "#fff"; g.font = font(700, 38); g.fillText(label, x, 98, 216);
      g.font = font(800, 168); g.fillText(String(n), x, 226, 220);
    };
    side(768 - 262, s.home ?? "Home", s.us, this.usBoard ?? k.zone);
    side(768 + 262, s.away ?? "Away", s.them, s.foe ?? (this.stadium === "moon" ? "#b24d1f" : "#222a5e"));
    g.fillStyle = "#ffd23f"; g.font = font(800, s.clock ? 104 : 58); g.fillText(s.clock || s.mid || "Overtime", 768, 176, 270);
    g.fillStyle = "#fff"; g.font = font(700, 46); g.fillText(s.sub ?? (s.clock ? "4th quarter" : "Next score wins"), 768, 262, 270);
    this.pixels(g);
    map.needsUpdate = true;
  }

  private paintCall(main: string, sub: string, good: boolean) {
    const b = this.built?.board;
    if (!b) return;
    const { g, map } = b;
    this.screen(g, this.look);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = good ? "#ffd23f" : "#ffffff";
    g.font = "800 132px 'Archivo Variable', sans-serif"; g.fillText(main, 768, 168, 760);
    g.fillStyle = "#fff"; g.font = "700 62px 'Archivo Variable', sans-serif"; g.fillText(sub, 768, 292, 700);
    this.pixels(g);
    map.needsUpdate = true;
  }
  private screen(g: CanvasRenderingContext2D, k: Look) {
    const l = g.createLinearGradient(0, 0, 0, 384);
    l.addColorStop(0, "#10151f"); l.addColorStop(1, "#05070c");
    g.fillStyle = l; g.fillRect(0, 0, 1536, 384);
    for (const s of [-1, 1]) { g.fillStyle = k.zone; g.beginPath(); g.moveTo(768 + s * 440, 0); g.lineTo(768 + s * 768, 0); g.lineTo(768 + s * 768, 384); g.lineTo(768 + s * 520, 384); g.fill(); g.fillStyle = k.team[1]; g.globalAlpha = 0.9; g.font = "78px Graduate, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s < 0 ? "One" : "Kick", 768 + s * 630, 196); g.globalAlpha = 1; }
  }
  private pixels(g: CanvasRenderingContext2D) {
    g.fillStyle = "rgba(0,0,0,.2)";
    for (let y = 0; y < 384; y += 4) g.fillRect(0, y, 1536, 1);
    for (let x = 0; x < 1536; x += 4) g.fillRect(x, 0, 1, 384);
  }
}

/* ---------- painted textures ---------- */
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
function free(root: THREE.Object3D) {
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    m.geometry?.dispose();
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      x.dispose();
    }
  });
}
