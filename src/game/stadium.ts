import * as THREE from "three";
import { rng } from "@/lib/rules";
import { HALF } from "@/lib/physics";
import type { Kit } from "./player";
import { seatedCrowd, sideline, type Mood, type Spot } from "./crowd";

export type Look = {
  sky: [string, string, string]; glow: string; stars: number; haze: string;
  turf: [string, string]; paint: string; zone: string;
  seats: string; concrete: string; team: [string, string];
  /** Rows of seats: sidelines, end zone, upper deck. */
  lower: number; end: number; upper: number; suites: boolean;
  board: number; back: "trees" | "mountains" | "city" | "moon" | "none" | "dome";
  light: string; night: number;
};

export const LOOKS: Record<string, Look> = {
  primetime: { sky: ["#04060f", "#0a1226", "#25304a"], glow: "#4b5672", stars: 60, haze: "#1d2638", turf: ["#4c7438", "#436a31"], paint: "#f3f4ee", zone: "#b03f1c", seats: "#33394a", concrete: "#8b8d92", team: ["#b03f1c", "#f2eadb"], lower: 26, end: 15, upper: 24, suites: true, board: 40, back: "none", light: "#fff6e6", night: 1 },
  hometown: { sky: ["#0c1533", "#39365f", "#c9744f"], glow: "#e79a68", stars: 160, haze: "#4a4258", turf: ["#4f763a", "#466c33"], paint: "#f3f4ee", zone: "#24408a", seats: "#8f959e", concrete: "#7f8288", team: ["#24408a", "#f0c53a"], lower: 11, end: 0, upper: 0, suites: false, board: 17, back: "trees", light: "#fff0d2", night: 0.95 },
  bowl: { sky: ["#23386f", "#a65a6e", "#ffb169"], glow: "#ffd08a", stars: 0, haze: "#a97a78", turf: ["#547a3a", "#4b7033"], paint: "#f5f3ea", zone: "#7d1626", seats: "#6b4a44", concrete: "#a39a90", team: ["#7d1626", "#ecc46b"], lower: 42, end: 22, upper: 0, suites: false, board: 34, back: "mountains", light: "#ffe9cc", night: 1.05 },
  downtown: { sky: ["#070818", "#1a1a3c", "#4b3560"], glow: "#8a5a82", stars: 30, haze: "#2a2742", turf: ["#48723c", "#3f6835"], paint: "#f3f5f2", zone: "#0c6673", seats: "#2b3a46", concrete: "#82868e", team: ["#0c6673", "#eef4f4"], lower: 24, end: 15, upper: 20, suites: true, board: 40, back: "city", light: "#f3f8ff", night: 1 },
  /** Indoors under a roof, like the big domes in the north. */
  dome: { sky: ["#15181f", "#1c2029", "#262b36"], glow: "#3a4050", stars: 0, haze: "#2a2f3a", turf: ["#4a7a3c", "#427035"], paint: "#f4f5f0", zone: "#0076b6", seats: "#1f5f97", concrete: "#9a9ca2", team: ["#0076b6", "#b0b7bc"], lower: 26, end: 15, upper: 24, suites: true, board: 40, back: "dome", light: "#f6f8ff", night: 1.05 },
  moon: { sky: ["#000003", "#02030a", "#0a0f1e"], glow: "#141b30", stars: 1800, haze: "#10131d", turf: ["#8d9098", "#82858e"], paint: "#1f2a44", zone: "#39437a", seats: "#3d4356", concrete: "#8c909c", team: ["#5363b8", "#e9edf7"], lower: 13, end: 10, upper: 0, suites: false, board: 0, back: "moon", light: "#ffffff", night: 1 },
};

export const ACROSS = 48.77, LONG = 109.73;
const WIDE = 33, BACK = -13, CORNER = 17, FAR = LONG + 13;
const DEEP = 0.82, RISE = 0.44, UPRISE = 0.6, GAP = 27;

/* ---------- canvas helpers ---------- */
export function pad(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}
export function tex(c: HTMLCanvasElement, wrap = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const shade = (c: string, k: number) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();

/* ---------- grass ---------- */
let blades: THREE.Texture | null = null;
function bladeTex() {
  if (blades) return blades;
  const [c, g] = pad(512, 512), r = rng(3);
  g.fillStyle = "#808080";
  g.fillRect(0, 0, 512, 512);
  g.lineWidth = 1.3;
  for (let i = 0; i < 15000; i++) {
    const x = r() * 512, y = r() * 512, a = -Math.PI / 2 + (r() - 0.5) * 1.5, l = 5 + r() * 10, v = Math.floor(40 + r() * 190);
    g.strokeStyle = `rgba(${v},${v},${v},.55)`;
    for (const [ox, oy] of [[0, 0], [x > 490 ? -512 : 0, y < 20 ? 512 : 0]]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
  }
  blades = new THREE.CanvasTexture(c);
  blades.wrapS = blades.wrapT = THREE.RepeatWrapping;
  blades.anisotropy = 8;
  return blades;
}
/** Adds real blade detail to anything lying on the field, paint included. */
export function onGrass<T extends THREE.Material>(m: T, strength = 1): T {
  m.customProgramCacheKey = () => `grass-${strength}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uBlades = { value: bladeTex() };
    s.vertexShader = "varying vec3 vGround;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = "varying vec3 vGround;uniform sampler2D uBlades;\n" + s.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      float b1 = texture2D(uBlades, vGround.xz * .62).r, b2 = texture2D(uBlades, vGround.zx * .11 + .37).r, b3 = texture2D(uBlades, vGround.xz * .021).r;
      diffuseColor.rgb *= mix(1., .28 + .92 * b1 + .34 * b2 + .18 * b3, ${strength.toFixed(2)});`);
  };
  return m;
}

/** Field markings. The top of the canvas is the end line, under the posts. */
function turf(k: Look, aniso: number) {
  const W = 1536, H = 3456, [c, g] = pad(W, H), yd = H / 120, X = W / 53.33, r = rng(11);
  for (let i = 0; i < 24; i++) { g.fillStyle = k.turf[i % 2]; g.fillRect(0, i * 5 * yd, W, 5 * yd + 1); }
  // Uneven growth and wear, heaviest between the hashes
  for (let i = 0; i < 900; i++) {
    const worn = i < 260, x = worn ? W / 2 + (r() + r() - 1) * W * 0.2 : r() * W, y = r() * H, s = 20 + r() * 90, l = g.createRadialGradient(x, y, 0, x, y, s);
    const col = worn ? "150,140,80" : r() < 0.5 ? "20,50,15" : "130,170,90";
    l.addColorStop(0, `rgba(${col},${worn ? 0.1 : 0.08})`); l.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = l; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  g.globalAlpha = 0.9;
  g.fillStyle = k.zone;
  g.fillRect(0, 0, W, 10 * yd);
  g.globalAlpha = 0.95;
  g.fillStyle = "#f3efe2";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `${6 * yd}px Graduate, serif`;
  g.save(); g.translate(W / 2, 5.3 * yd); g.scale(1.3, 1); g.fillText("One Kick", 0, 0); g.restore();
  g.fillStyle = k.paint;
  for (let y = 10; y <= 110; y += 5) g.fillRect(0, y * yd - 2, W, y === 10 ? 7 : 4);
  for (let y = 11; y < 110; y++) for (const x of [0.6, 23.58, 29.08, 52.06]) g.fillRect(x * X, y * yd - 1.5, 0.67 * X, 3);
  g.font = `${2.5 * yd}px Graduate, serif`;
  for (let y = 20; y < 110; y += 10) {
    const n = String(y <= 60 ? y - 10 : 110 - y);
    for (const [x, t] of [[11, Math.PI / 2], [42.3, -Math.PI / 2]]) {
      g.save(); g.translate(x * X, y * yd); g.rotate(t);
      g.fillText(n[0], -1.5 * yd, 0); g.fillText(n[1], 1.5 * yd, 0);
      if (n !== "50") { const s = (y < 60 ? -1 : 1) * (t > 0 ? 1 : -1); g.beginPath(); g.moveTo(s * 3.6 * yd, -0.35 * yd); g.lineTo(s * 4.4 * yd, 0); g.lineTo(s * 3.6 * yd, 0.35 * yd); g.fill(); }
      g.restore();
    }
  }
  const t = tex(c);
  t.anisotropy = Math.min(16, aniso);
  return t;
}

/* ---------- the bowl: one profile swept around the field ---------- */
type P = { x: number; z: number; nx: number; nz: number; s: number };
function outline(): P[] {
  const out: P[] = [];
  let s = 0;
  const add = (x: number, z: number, nx: number, nz: number) => { const p = out[out.length - 1]; if (p) s += Math.hypot(x - p.x, z - p.z); out.push({ x, z, nx, nz, s }); };
  // The far end zone gets its own stand and corners, so the bowl wraps all the way around like most NFL stadiums.
  for (let x = 0; x < WIDE - CORNER; x += 2) add(x, FAR, 0, 1);
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * (Math.PI / 2); add(WIDE - CORNER + Math.sin(a) * CORNER, FAR - CORNER + Math.cos(a) * CORNER, Math.sin(a), Math.cos(a)); }
  for (let z = FAR - CORNER - 3; z > BACK + CORNER; z -= 3) add(WIDE, z, 1, 0);
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * (Math.PI / 2); add(WIDE - CORNER + Math.cos(a) * CORNER, BACK + CORNER - Math.sin(a) * CORNER, Math.cos(a), -Math.sin(a)); }
  const half = out.slice().reverse();
  for (let x = WIDE - CORNER - 2; x > -(WIDE - CORNER); x -= 2) add(x, BACK, 0, -1);
  for (const p of half) add(-p.x, p.z, -p.nx, p.nz);
  return out;
}
/** profile: [distance back from the field wall, height] */
function sweep(path: P[], profile: [number, number][], uv: (s: number, seg: number, t: number) => [number, number]) {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (let j = 0; j < profile.length - 1; j++) {
    const base = pos.length / 3;
    path.forEach((p) => { for (const t of [0, 1]) { const [d, y] = profile[j + t]; pos.push(p.x + p.nx * d, y, p.z + p.nz * d); uvs.push(...uv(p.s, j, t)); } });
    for (let i = 0; i < path.length - 1; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const AISLE = 13;
/** One aisle section wide, four rows tall. */
function seatTex(k: Look) {
  const [c, g] = pad(1024, 256), m = 1024 / AISLE;
  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    g.fillStyle = shade(k.concrete, 0.34); g.fillRect(0, y, 1024, 64);
    g.fillStyle = shade(k.concrete, 0.16); g.fillRect(0, y + 50, 1024, 14);
    for (let x = 1.3; x < AISLE; x += 0.53) { g.fillStyle = shade(k.seats, 0.75); g.fillRect(x * m, y + 10, 0.45 * m, 34); g.fillStyle = shade(k.seats, 1.25); g.fillRect(x * m, y + 10, 0.45 * m, 5); }
    g.fillStyle = shade(k.concrete, 0.8); g.fillRect(0, y, 1.15 * m, 64);
    g.fillStyle = shade(k.concrete, 0.35); g.fillRect(0, y + 27, 1.15 * m, 5); g.fillRect(0, y + 58, 1.15 * m, 6);
    g.fillStyle = "#c9a52c"; g.fillRect(0, y, 1.15 * m, 3); g.fillRect(0, y + 32, 1.15 * m, 3);
  }
  return tex(c, true);
}
function suiteTex() {
  const [c, g] = pad(1024, 128), r = rng(31);
  g.fillStyle = "#16181d"; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 16; i++) {
    const x = i * 64, lit = r(), l = g.createLinearGradient(0, 14, 0, 104);
    l.addColorStop(0, lit < 0.8 ? "#ffe2ae" : "#5d6a80"); l.addColorStop(1, lit < 0.8 ? "#8a6236" : "#20262f");
    g.fillStyle = l; g.fillRect(x + 3, 14, 58, 90);
    g.fillStyle = "rgba(20,14,10,.85)";
    for (let n = 0; n < 4; n++) { const px = x + 8 + r() * 44, h = 28 + r() * 12; g.beginPath(); g.arc(px, 104 - h, 5, 0, 7); g.fill(); g.fillRect(px - 7, 104 - h + 5, 14, h); }
    g.fillStyle = "#2a2d34"; g.fillRect(x + 31, 14, 2, 90);
  }
  g.fillStyle = "#b9bcc2"; g.fillRect(0, 104, 1024, 6);
  return tex(c, true);
}
/** Ribbon board that runs around the stadium. */
function ribbonTex(k: Look) {
  const [c, g] = pad(2048, 64);
  g.fillStyle = shade(k.team[0], 0.6); g.fillRect(0, 0, 2048, 64);
  g.font = "800 42px 'Archivo Variable', sans-serif";
  g.textBaseline = "middle";
  ["ONE KICK A DAY", "GET LOUD", "DON'T MISS", "GET LOUD"].forEach((t, i) => { g.fillStyle = i % 2 ? "#ffd23f" : "#fffaf0"; g.fillText(t, 40 + i * 512, 34); g.fillStyle = k.team[1]; g.fillRect(i * 512, 12, 10, 40); });
  g.fillStyle = "rgba(0,0,0,.28)";
  for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 2048, 1);
  return tex(c, true);
}
function wallTex(k: Look) {
  const [c, g] = pad(1024, 96), l = g.createLinearGradient(0, 0, 0, 96);
  l.addColorStop(0, shade(k.zone, 1.05)); l.addColorStop(1, shade(k.zone, 0.5));
  g.fillStyle = l; g.fillRect(0, 0, 1024, 96);
  g.fillStyle = "rgba(0,0,0,.28)";
  for (let x = 0; x < 1024; x += 128) g.fillRect(x, 0, 3, 96);
  g.fillStyle = "#f2eee2"; g.font = "46px Graduate, serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("One Kick", 256, 52); g.fillText("One Kick", 768, 52);
  return tex(c, true);
}

function bannerTex(k: Look) {
  const [c, g] = pad(256, 840), l = g.createLinearGradient(0, 0, 0, 840);
  l.addColorStop(0, shade(k.zone, 1.15)); l.addColorStop(1, shade(k.zone, 0.55));
  g.fillStyle = l; g.fillRect(0, 0, 256, 840);
  g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 5; g.strokeRect(14, 14, 228, 812);
  logo(g, 128, 190, 1.5, "#fffaf0");
  g.save(); g.translate(128, 545); g.rotate(-Math.PI / 2); g.fillStyle = "#fffaf0"; g.font = "112px Graduate, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("One Kick", 0, 6, 490); g.restore();
  return tex(c);
}
/** The One Kick mark: posts with a ball going through. About 100 units square. */
function logo(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.strokeStyle = color; g.lineWidth = 9; g.lineCap = g.lineJoin = "round";
  g.beginPath(); g.moveTo(-42, -50); g.lineTo(-42, 20); g.lineTo(42, 20); g.lineTo(42, -50); g.moveTo(0, 20); g.lineTo(0, 54); g.stroke();
  g.rotate(0.45); g.fillStyle = color; g.beginPath(); g.ellipse(-8, -20, 13, 22, 0, 0, 7); g.fill();
  g.restore();
}

export const NET = { z: -8.6, w: 16, low: 2.6, high: 17 };
/** The kicking net behind the posts, with our mark where a sponsor would go. It bulges where the ball hits. */
function net(v: THREE.Group, zone: string, dark: THREE.Material, hit: THREE.IUniform<THREE.Vector3>, time: { value: number }) {
  const h = NET.high - NET.low, W = NET.w * 100, H = Math.round(h * 100), [c, g] = pad(W, H);
  g.strokeStyle = "rgba(235,238,245,.5)"; g.lineWidth = 1.6;
  for (let x = 0; x <= W; x += 14.5) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 14.5) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.strokeStyle = "rgba(250,250,250,.95)"; g.lineWidth = 12; g.strokeRect(5, 5, W - 10, H - 10);
  const y = H - 215;
  g.fillStyle = zone; g.globalAlpha = 0.86; g.fillRect(W / 2 - 385, y - 125, 770, 250); g.globalAlpha = 1;
  g.strokeStyle = "#fffaf0"; g.lineWidth = 7; g.strokeRect(W / 2 - 372, y - 112, 744, 224);
  logo(g, W / 2 - 255, y, 1.6, "#ffffff");
  g.fillStyle = "#ffffff"; g.font = "104px Graduate, serif"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("One Kick", W / 2 - 138, y + 4, 470);
  // Cut the weave back through the print so it looks painted on the net
  g.globalCompositeOperation = "destination-out"; g.fillStyle = "rgba(0,0,0,.3)";
  for (let a = 7; a < W; a += 14.5) g.fillRect(a, y - 130, 4, 260);
  for (let b = y - 130; b < y + 130; b += 14.5) g.fillRect(W / 2 - 390, b, 780, 4);
  const mat = new THREE.MeshLambertMaterial({ map: tex(c), transparent: true, depthWrite: false, side: THREE.DoubleSide, emissive: "#50545c" });
  mat.emissiveMap = mat.map;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uHit = hit; s.uniforms.uT = time;
    s.vertexShader = "uniform vec3 uHit;uniform float uT;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec2 to = position.xy - uHit.xy; float edge = (1. - pow(abs(uv.x * 2. - 1.), 4.)) * (1. - pow(abs(uv.y * 2. - 1.), 4.));
      transformed.z += edge * (sin(uT * 1.3 + position.x * .5) * .08 - 1.7 * uHit.z * exp(-dot(to, to) / 3.5));`);
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(NET.w, h, 36, 26), mat);
  m.position.set(0, (NET.low + NET.high) / 2, NET.z);
  v.add(m);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, NET.high + 0.4, 10), dark); p.position.set(s * (NET.w / 2 + 0.12), (NET.high + 0.4) / 2, NET.z); v.add(p); }
}

export type Built = { pulse: (amount: number) => void; hit: THREE.IUniform<THREE.Vector3>; root: THREE.Group; board: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture } | null; ribbon: THREE.Texture | null; flashes: THREE.Points; sheets: THREE.WebGLRenderTarget[] };

export function buildStadium(gl: THREE.WebGLRenderer, k: Look, kits: { home: Kit; away: Kit }, glow: THREE.Texture, mood: Mood): Built {
  const v = new THREE.Group(), r = rng(42), o = new THREE.Object3D();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(g, m); b.position.set(x, y, z); v.add(b); return b; };
  const concrete = new THREE.MeshLambertMaterial({ color: shade(k.concrete, 0.62), side: THREE.DoubleSide });
  const dark = new THREE.MeshLambertMaterial({ color: "#23262d" });
  const halos: [THREE.SpriteMaterial, number][] = [];
  const halo = (x: number, y: number, z: number, size: number, op: number) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: k.light, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); halos.push([s.material, op]); v.add(s); };

  /* Sky */
  const col = (c: string) => new THREE.Color(c);
  const sky = add(new THREE.SphereGeometry(600, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: col(k.sky[0]) }, b: { value: col(k.sky[1]) }, c: { value: col(k.sky[2]) }, d: { value: col(k.glow) } },
    vertexShader: "varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 p;uniform vec3 a,b,c,d;
      float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){float h=max(p.y,0.);vec3 k=mix(c,b,smoothstep(0.,.22,h));k=mix(k,a,smoothstep(.14,.6,h));
      vec2 q=p.xz/(h+.16)*1.6;float cl=n(q)*.5+n(q*2.1+3.)*.3+n(q*4.3)*.2;
      k=mix(k,mix(d,c,.35),smoothstep(.5,.85,cl)*smoothstep(.02,.2,h)*(1.-smoothstep(.45,.9,h))*${k.back === "moon" ? "0." : ".5"});
      k+=d*.35*exp(-h*9.);gl_FragColor=vec4(k+(h2(gl_FragCoord.xy)-.5)/255.,1.);
      #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  if (k.stars) {
    const sp = new Float32Array(k.stars * 3);
    for (let i = 0; i < k.stars; i++) { const a = r() * Math.PI * 2, y = 0.2 + r() * 0.78, f = Math.sqrt(1 - y * y) * 560; sp.set([Math.cos(a) * f, y * 560, Math.sin(a) * f], i * 3); }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    v.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: "#dfe6ff", size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false })));
  }
  v.add(new THREE.HemisphereLight(k.light, shade(k.turf[1], 0.8), 1.35 * k.night));
  const fill = new THREE.DirectionalLight(k.light, 1.0 * k.night);
  fill.position.set(30, 34, 50);
  v.add(fill);

  /* Field */
  const flat = (w: number, h: number, m: THREE.Material, x: number, y: number, z: number) => { const f = add(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), m, x, y, z); f.receiveShadow = true; return f; };
  flat(700, 700, onGrass(new THREE.MeshLambertMaterial({ color: shade(k.turf[1], k.back === "moon" ? 1 : 0.86) })), 0, -0.02, 0);
  flat(ACROSS, LONG, onGrass(new THREE.MeshLambertMaterial({ map: turf(k, gl.capabilities.getMaxAnisotropy()) })), 0, 0, LONG / 2);
  const chalk = onGrass(new THREE.MeshLambertMaterial({ color: k.paint }), 0.7);
  flat(ACROSS + 3.6, 1.8, chalk, 0, 0.004, -0.9);
  for (const s of [-1, 1]) flat(1.8, LONG, chalk, s * (ACROSS / 2 + 0.9), 0.004, LONG / 2);
  const pylon = new THREE.MeshLambertMaterial({ color: "#ff6a1a", emissive: "#7a2a00" });
  for (const s of [-1, 1]) for (const z of [0, 9.14]) add(new THREE.BoxGeometry(0.11, 0.46, 0.11), pylon, s * (ACROSS / 2 + 0.06), 0.23, z);

  /* Stands */
  const path = outline(), middle = (p: P) => Math.abs(p.x) <= GAP && p.z <= BACK + 4 + CORNER * 0.5 && p.nz < -0.72;
  const right = path.filter((p) => !middle(p) && p.x >= 0 && !Object.is(p.x, -0)), left = path.filter((p) => !middle(p) && p.x < 0);
  // Close the bowl behind the kicker: the left run ends exactly where the right run begins.
  left.push({ ...right[0], s: left[left.length - 1].s + Math.hypot(right[0].x - left[left.length - 1].x, right[0].z - left[left.length - 1].z) });
  const centre = path.filter(middle);
  centre.unshift(right[right.length - 1]);
  centre.push(left[0]);
  const seats = new THREE.MeshLambertMaterial({ map: seatTex(k), side: THREE.DoubleSide });
  const lit = (map: THREE.Texture, b = 1) => new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, color: new THREE.Color().setScalar(b) });
  const spots: Spot[] = [];
  const fans = (run: P[], rows: number, d0: number, y0: number, rise: number, bright: number) => {
    for (let i = 0; i < rows; i++) {
      const d = d0 + (i + 0.5) * DEEP, y = y0 + i * rise;
      let left_ = 0.3;
      for (let j = 0; j < run.length - 1; j++) {
        const a = run[j], b = run[j + 1], ax = a.x + a.nx * d, az = a.z + a.nz * d, bx = b.x + b.nx * d, bz = b.z + b.nz * d, len = Math.hypot(bx - ax, bz - az);
        for (; left_ < len; left_ += 0.55 + r() * 0.05) {
          const t = left_ / len, s = a.s + (b.s - a.s) * t, in_ = ((s % AISLE) + AISLE) % AISLE;
          if (in_ < 1.35 || r() < 0.035) continue;
          if (hole(s, i, rows)) continue;
          const nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t;
          spots.push({ x: ax + (bx - ax) * t, y: y + 0.02, z: az + (bz - az) * t, turn: Math.atan2(-nx, -nz), light: bright * (1 - 0.3 * (i / rows)) });
        }
        left_ -= len;
      }
    }
  };
  // Tunnels that fans walk in through
  const hole = (s: number, row: number, rows: number) => rows > 18 && row >= 9 && row <= 13 && Math.abs((((s - 6.5 - AISLE) % (AISLE * 2)) + AISLE * 2) % (AISLE * 2) - AISLE * 0) < 1.9;
  const tunnels = (run: P[], rows: number, d0: number, y0: number, rise: number) => {
    if (rows <= 18) return;
    let next = -1;
    for (let j = 0; j < run.length; j++) {
      const p = run[j], n = Math.floor((p.s - 6.5 - AISLE) / (AISLE * 2));
      if (next === -1) { next = n; continue; }
      if (n === next) continue;
      next = n;
      const want = n * AISLE * 2 + 6.5 + AISLE + 0.95, q = run[j - 1], t = (want - q.s) / (p.s - q.s), d = d0 + 11.2 * DEEP;
      const nx = q.nx + (p.nx - q.nx) * t, nz = q.nz + (p.nz - q.nz) * t, g = new THREE.Group();
      g.position.set(q.x + (p.x - q.x) * t + nx * d, y0 + 10 * rise, q.z + (p.z - q.z) * t + nz * d);
      g.rotation.y = Math.atan2(-nx, -nz);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3, 2.6), concrete), mouth = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.3), new THREE.MeshBasicMaterial({ color: "#1a1510" }));
      frame.position.set(0, 0.7, -0.6); mouth.position.set(0, 0.65, 0.72);
      g.add(frame, mouth);
      v.add(g);
    }
  };
  const deck = (run: P[], rows: number, d0: number, y0: number, rise: number, bright: number) => {
    if (!rows || run.length < 2) return;
    v.add(new THREE.Mesh(sweep(run, [[d0, y0], [d0 + rows * DEEP, y0 + rows * rise]], (s, _, t) => [s / AISLE, (t * rows) / 4]), seats));
    v.add(new THREE.Mesh(sweep(run, [[d0 + rows * DEEP, y0 + rows * rise], [d0 + rows * DEEP, y0 + rows * rise + 1.2], [d0 + rows * DEEP + 0.4, y0 + rows * rise + 1.2], [d0 + rows * DEEP + 0.4, 0]], (s, j, t) => [s, j + t]), concrete));
    fans(run, rows, d0, y0, rise, bright);
    tunnels(run, rows, d0, y0, rise);
  };
  const wall = new THREE.MeshLambertMaterial({ map: wallTex(k), side: THREE.DoubleSide });
  v.add(new THREE.Mesh(sweep(path, [[0, 0], [0, 1.25]], (s, _, t) => [-s / 14, t]), wall));
  // LED strips that beat with the crowd: along the field wall and around each deck
  const led = new THREE.MeshBasicMaterial({ color: "#fff", side: THREE.DoubleSide, fog: false }), ledDim = new THREE.Color(k.zone).lerp(new THREE.Color("#ffffff"), 0.12).multiplyScalar(0.3), ledHot = new THREE.Color(k.zone).lerp(new THREE.Color("#fff3d0"), 0.55).multiplyScalar(3.4);
  const strip = (run: P[], d: number, y: number, h: number) => v.add(new THREE.Mesh(sweep(run, [[d - 0.03, y], [d - 0.03, y + h]], (s, _, t) => [s, t]), led));
  strip(path, 0, 1.12, 0.3);
  const y0 = 1.25, topD = k.lower * DEEP, topY = y0 + k.lower * RISE;
  deck(centre, k.end, 0, y0, RISE, 0.95);
  deck(right, k.lower, 0, y0, RISE, 0.9);
  deck(left, k.lower, 0, y0, RISE, 0.9);
  if (k.end) strip(centre, k.end * DEEP, y0 + k.end * RISE + 0.85, 0.35);
  for (const run of [right, left]) strip(run, topD, y0 + k.lower * RISE + 0.85, 0.35);
  let ribbon: THREE.Texture | null = null;
  const upD = topD - 4.2, upY = topY + 5.4;
  if (k.upper) {
    ribbon = ribbonTex(k);
    for (const run of [right, left]) {
      v.add(new THREE.Mesh(sweep(run, [[topD - 0.5, topY + 0.6], [topD - 0.5, topY + 4.2]], (s, _, t) => [s / 34, t]), lit(suiteTex(), 0.85)));
      v.add(new THREE.Mesh(sweep(run, [[topD - 0.5, topY + 4.2], [upD, upY - 1.3]], (s, j, t) => [s, j + t]), concrete));
      v.add(new THREE.Mesh(sweep(run, [[upD, upY - 1.3], [upD, upY]], (s, _, t) => [-s / 46, t]), lit(ribbon, 1.1)));
      deck(run, k.upper, upD + 0.1, upY, UPRISE, 0.66);
    }
    // Concrete towers where the decks stop on either side of the screen
    for (const run of [[...right].reverse(), left]) {
      const p = run[0], h = upY + k.upper * UPRISE + 2, d = upD + k.upper * DEEP;
      const t = add(new THREE.BoxGeometry(2.4, h, d), concrete, p.x + p.nx * d * 0.5, h / 2, p.z + p.nz * d * 0.5);
      t.rotation.y = Math.atan2(p.nx, p.nz);
      // A tall lit banner on the side facing the field
      const inward = new THREE.Vector3(-Math.sign(p.x), 0, 0), face = new THREE.Vector3(p.x - 0.4 * Math.sign(p.x), 0, p.z);
      const ban = add(new THREE.PlaneGeometry(5.2, 17), new THREE.MeshLambertMaterial({ map: bannerTex(k), emissive: "#ffffff", emissiveMap: bannerTex(k), emissiveIntensity: 0.28 }), face.x, upY - 1.5, face.z + 0.35);
      ban.rotation.y = inward.x * 0.35;
    }
  }

  /* Light racks on the rim */
  const rimD = k.upper ? upD + k.upper * DEEP + 0.6 : topD + 1.5, rimY = k.upper ? upY + k.upper * UPRISE : topY;
  const racks: [P, number][] = [];
  for (const run of [right, left]) for (let s = 8; s < run[run.length - 1].s - run[0].s; s += 26) racks.push([run.find((p) => p.s - run[0].s >= s) ?? run[0], 0]);
  const bulbs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.27, 10), new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false }), racks.length * 36);
  racks.forEach(([p], i) => {
    const tall = k.upper ? 5 : 15, y = rimY + tall, g = new THREE.Group();
    g.position.set(p.x + p.nx * rimD, y, p.z + p.nz * rimD);
    g.rotation.y = Math.atan2(-p.nx, -p.nz);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(8.4, 2.4, 0.25), dark);
    for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, y, 8), dark); leg.position.set(s * 2.4, -y / 2, -0.2); g.add(leg); }
    g.add(rack);
    g.updateMatrix();
    for (let n = 0; n < 36; n++) { o.position.set(((n % 12) - 5.5) * 0.68, (Math.floor(n / 12) - 1) * 0.72, 0.16); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); bulbs.setMatrixAt(i * 36 + n, new THREE.Matrix4().multiplyMatrices(g.matrix, o.matrix)); }
    v.add(g);
    halo(g.position.x, y, g.position.z, 26, 0.42);
    halo(g.position.x, y, g.position.z, 9, 0.5);
  });
  bulbs.frustumCulled = false;
  v.add(bulbs);
  if (k.back === "dome") roof(v, rimY + 7, halo);

  /* Screen */
  let board: Built["board"] = null;
  if (k.board) {
    const wide = k.board, h = wide / 4, y = (k.end ? y0 + k.end * RISE + 1.6 : 4) + h / 2, z = BACK - k.end * DEEP - 1.6;
    add(new THREE.BoxGeometry(wide + 1.4, h + 1.4, 1.4), dark, 0, y, z - 0.8);
    add(new THREE.BoxGeometry(wide + 1.8, 0.35, 1.8), concrete, 0, y + h / 2 + 0.85, z - 0.8);
    for (const x of [-0.42, -0.15, 0.15, 0.42]) add(new THREE.BoxGeometry(0.7, y, 0.7), dark, x * wide, y / 2, z - 1);
    const [c, g] = pad(1536, 384), map = tex(c);
    add(new THREE.PlaneGeometry(wide, h), new THREE.MeshBasicMaterial({ map, fog: false, color: new THREE.Color().setScalar(0.92) }), 0, y, z);
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(wide * 1.5, h * 2.2), new THREE.MeshBasicMaterial({ map: glow, color: "#5f7fb8", transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    spill.position.set(0, y, z + 0.2);
    v.add(spill);
    board = { g, map };
  }

  backdrop(v, k, r);
  const hit = { value: new THREE.Vector3(0, 0, 0) };
  net(v, shade(k.zone, 0.7), new THREE.MeshLambertMaterial({ color: "#c9ccd2" }), hit, mood.time);

  /* People */
  const around: Parameters<typeof sideline>[3] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 46; i++) around.push({ x: s * (27.2 + r() * 2.2), y: 0, z: 22 + r() * 46, turn: -s * (0.25 + r() * 0.5), light: 0.95, who: r() < 0.2 ? "staff" : s < 0 ? "home" : "away" });
  for (let i = 0; i < 16; i++) { const x = (i - 7.5) * 3.1 + r() * 1.6; if (Math.abs(x) > 5.5) around.push({ x, y: 0, z: BACK + 1.2 + r() * 1.2, turn: (r() - 0.5) * 0.4, light: 0.85, who: "staff" }); }
  const crowd = seatedCrowd(gl, k.team, spots, mood), bench = sideline(gl, kits.home, kits.away, around);
  v.add(crowd.mesh, bench.mesh);

  /* Phone flashes in the stands */
  const fp = new Float32Array(240 * 3), fa = new Float32Array(240);
  for (let i = 0; i < 240; i++) { const s = spots[Math.floor(r() * spots.length)]; fp.set([s.x, s.y + 1.2, s.z], i * 3); fa[i] = r(); }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  fg.setAttribute("h", new THREE.BufferAttribute(fa, 1));
  const flashes = new THREE.Points(fg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: mood.time, map: { value: glow } },
    vertexShader: "attribute float h;uniform float uT;varying float a;void main(){float c=fract(uT*(.16+h*.1)+h*13.);a=smoothstep(.0,.012,c)*(1.-smoothstep(.012,.05,c));vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=a*900./max(8.,-m.z);}",
    fragmentShader: "uniform sampler2D map;varying float a;void main(){if(a<.01)discard;gl_FragColor=vec4(1.,.98,.94,texture2D(map,gl_PointCoord).a*a);}",
  }));
  flashes.frustumCulled = false;
  v.add(flashes);
  const pulse = (a: number) => {
    led.color.copy(ledDim).lerp(ledHot, a);
    for (const [m, op] of halos) m.opacity = op * (0.8 + a * 1.1);
  };
  pulse(0);
  return { pulse, hit, root: v, board, ribbon, flashes, sheets: [crowd.rt, bench.rt] };
}

/** A painted horizon on a big cylinder, plus the Earth when you kick from the moon. */
function backdrop(v: THREE.Group, k: Look, r: () => number) {
  if (k.back === "none" || k.back === "dome") return;
  const W = 4096, H = 320, [c, g] = pad(W, H);
  const ridge = (base: number, size: number, rough: number, color: string, jag: number) => {
    const pts = Array.from({ length: 65 }, () => r());
    g.fillStyle = color;
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      let y = 0, a = size;
      for (let n = 0, f = 4; n < 5; n++, f *= 2) { const u = (x / W) * f, i = Math.floor(u) % f, t = u - Math.floor(u), e = t * t * (3 - 2 * t); y += (pts[(i * 7 + n * 11) % 64] * (1 - e) + pts[(((i + 1) % f) * 7 + n * 11) % 64] * e) * a; a *= rough; }
      g.lineTo(x, H - base - y - (jag ? r() * jag : 0));
    }
    g.lineTo(W, H); g.fill();
  };
  if (k.back === "mountains") { ridge(40, 150, 0.5, "#8b5a70", 0); ridge(24, 95, 0.52, "#5d4260", 0); ridge(8, 48, 0.55, "#362c47", 2); }
  if (k.back === "trees") { ridge(26, 40, 0.6, "#28263f", 12); ridge(6, 44, 0.65, "#15182a", 20); }
  if (k.back === "moon") { ridge(20, 60, 0.5, "#4a4d58", 0); ridge(4, 34, 0.5, "#2e3039", 0); }
  if (k.back === "city") for (let layer = 0; layer < 3; layer++) for (let x = 0; x < W; ) {
    const w = 34 + r() * 60, h = (60 + r() * r() * 230) * (1 - layer * 0.24);
    g.fillStyle = ["#262542", "#1b1b33", "#111223"][layer];
    g.fillRect(x, H - h, w, h);
    for (let y = H - h + 7; y < H; y += 8) for (let wx = x + 5; wx < x + w - 5; wx += 7) if (r() < 0.36) { g.fillStyle = r() < 0.75 ? "#ffd694" : "#b8d8ff"; g.globalAlpha = 0.35 + r() * 0.6; g.fillRect(wx, y, 3, 4); g.globalAlpha = 1; }
    if (h > 190) { g.fillStyle = "#ff4d3a"; g.fillRect(x + w / 2, H - h - 9, 3, 3); }
    x += w + (r() < 0.2 ? 12 : 0);
  }
  const map = tex(c, true);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(240, 240, k.back === "city" ? 84 : 72, 64, 1, true), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false }));
  ring.position.y = k.back === "city" ? 40 : 34;
  ring.renderOrder = -1;
  v.add(ring);
  if (k.back !== "moon") return;
  const [e, q] = pad(512, 512), l = q.createRadialGradient(190, 170, 30, 256, 256, 250);
  l.addColorStop(0, "#9fd4ff"); l.addColorStop(0.55, "#2c6fce"); l.addColorStop(0.9, "#0a1f52"); l.addColorStop(1, "#030816");
  q.beginPath(); q.arc(256, 256, 248, 0, 7); q.clip();
  q.fillStyle = l; q.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 150; i++) { const land = i < 40; q.fillStyle = land ? (r() < 0.6 ? "#4d7d4a" : "#9a8653") : "#ffffff"; q.globalAlpha = land ? 0.5 : 0.16; q.beginPath(); q.ellipse(r() * 512, r() * 512, (land ? 14 : 24) + r() * 50, 5 + r() * 18, r() * 1.2 - 0.5, 0, 7); q.fill(); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(e), transparent: true, fog: false, depthWrite: false }));
  s.position.set(-58, 120, -330);
  s.scale.setScalar(86);
  v.add(s);
}
export const POST_X = HALF + 0.1;

/* A dome roof: a skirt above the rim, then a shallow steel cap with truss lines and hanging light banks. */
function roof(v: THREE.Group, base: number, halo: (x: number, y: number, z: number, size: number, op: number) => void) {
  const [c, g] = pad(2048, 1024);
  g.fillStyle = "#2c3038"; g.fillRect(0, 0, 2048, 1024);
  g.strokeStyle = "#4a505c"; g.lineWidth = 3;
  for (let x = 0; x <= 2048; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 1024); g.stroke(); }
  g.strokeStyle = "#5a616e"; g.lineWidth = 7;
  for (let y = 0; y <= 1024; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); }
  g.strokeStyle = "#3d434e"; g.lineWidth = 2;
  for (let x = 0; x < 2048; x += 64) for (let y = 0; y < 1024; y += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 64, y + 128); g.moveTo(x + 64, y); g.lineTo(x, y + 128); g.stroke(); }
  const map = tex(c, true); map.repeat.set(3, 2);
  const mat = new THREE.MeshLambertMaterial({ map, side: THREE.BackSide, emissive: "#20242c" });
  const cz = LONG / 2, rx = 118, rz = 112;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 64, 1, true), mat);
  skirt.scale.set(rx, 14, rz); skirt.position.set(0, base + 7, cz); v.add(skirt);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  cap.scale.set(rx, 26, rz); cap.position.set(0, base + 14, cz); v.add(cap);
  // Rings of lights hung from the roof
  const lamp = new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false });
  for (const [f, n] of [[0.42, 10], [0.7, 16]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx * f, z = cz + Math.sin(a) * rz * f, y = base + 14 + 26 * Math.sqrt(1 - f * f) - 3;
    const box = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 2.2), lamp); box.position.set(x, y, z); box.rotation.y = -a; v.add(box);
    halo(x, y - 0.5, z, 22, 0.35);
  }
}
