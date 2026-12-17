import * as THREE from "three";
import { rng } from "@/lib/rules";
import { THIGH, UPPER, helmetPaint, loft, numberPatch, numberSheet, parts, type Kit } from "./player";

/**
 * People are modelled in 3D, photographed once into a sheet when the stadium loads,
 * then shown as thousands of flat cut-outs. That buys a full, lifelike crowd a phone can draw.
 */
export const FAN = { w: 0.95, h: 1.65, low: 0.62 };
const COLS = 16;
const SKINS = ["#f0c6a4", "#dba780", "#c08a5f", "#94633f", "#6b452c", "#4b2f1f"];
const HAIR = ["#17120e", "#2b1c12", "#4d321d", "#7a5430", "#b08a52", "#8d8a86"];
const PLAIN = ["#2a2d33", "#4b5058", "#7b818a", "#e6e4de", "#24324a", "#5a3d2e", "#1b1c20", "#39463a"];

function tube(r0: number, r1: number, len: number, color: string) {
  return loft([[0.02, r0 * 0.9, r0 * 0.9, color], [0, r0, r0, color], [-len * 0.5, (r0 + r1) / 2, (r0 + r1) / 2, color], [-len, r1, r1, color]], 2, 10);
}

/** One fan, seen from the thighs up. `loud` is the cheering pose. */
function fan(seed: number, loud: boolean, team: string[], cloth: THREE.Material, sheet: THREE.Material) {
  const r = rng(seed * 101 + 7);
  r();
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const root = new THREE.Group(), k = r();
  const top = k < 0.5 ? team[0] : k < 0.66 ? team[1] : pick(PLAIN), skin = pick(SKINS), hair = pick(HAIR), pants = pick(["#222c3f", "#31415c", "#1d1e22", "#5b5647"]);
  const bulk = 0.92 + r() * 0.28, tall = 0.93 + r() * 0.12, female = r() < 0.42, sleeves = r() < 0.6;
  const put = (g: THREE.BufferGeometry, y: number, to: THREE.Object3D = root, x = 0, z = 0, m = cloth) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); to.add(o); return o; };
  const sh = female ? 0.19 : 0.225;
  put(loft([[-0.5, 0.15, 0.1, pants], [0, 0.165 * bulk, 0.12 * bulk, pants], [0.06, 0.16 * bulk, 0.12, pants]]), 0.92);
  put(loft([[0, 0.172 * bulk, 0.132 * bulk, top], [0.12, 0.165 * bulk, 0.135 * bulk, top], [0.3, sh * 0.96 * bulk, 0.135, top], [0.42, sh * bulk, 0.12, top], [0.48, sh * 0.8, 0.1, top], [0.53, 0.075, 0.075, top]], 2.3, 16), 0.93);
  if (k < 0.4) { const n = new THREE.Mesh(numberPatch(seed % 10, 2, 1), sheet); n.scale.set(0.82, 0.82, 0.78); n.position.set(0, 1.0, 0.004); root.add(n); }
  put(tube(0.052, 0.05, 0.12, skin), 1.55);
  const head = new THREE.Group();
  head.position.y = 1.64;
  head.rotation.set(-0.05 + r() * 0.12, (r() - 0.5) * 0.5, (r() - 0.5) * 0.12);
  root.add(head);
  put(new THREE.SphereGeometry(0.1, 18, 14).scale(0.86, 1.16, 0.98), 0, head, 0, 0, tint(skin));
  put(new THREE.SphereGeometry(0.018, 8, 6).scale(0.9, 1.3, 1), -0.01, head, 0, 0.1, tint(skin));
  for (const s of [-1, 1]) {
    put(new THREE.SphereGeometry(0.011, 6, 5), 0.022, head, s * 0.034, 0.089, tint("#15100d"));
    put(new THREE.BoxGeometry(0.03, 0.006, 0.01), 0.045, head, s * 0.034, 0.091, tint(hair));
    put(new THREE.SphereGeometry(0.02, 6, 6).scale(0.5, 1.3, 1), 0, head, s * 0.087, 0, tint(skin));
  }
  put(new THREE.SphereGeometry(0.026, 10, 6).scale(1, loud ? 0.85 : 0.2, 0.4), -0.052, head, 0, 0.085, tint(loud ? "#3d1512" : "#8a4a3e"));
  const lid = r(), hat = pick([team[0], team[1], "#1a1b1f", team[0]]);
  if (lid < 0.36) {
    put(new THREE.SphereGeometry(0.108, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.9, 0.95, 1.02), 0.03, head, 0, 0, tint(hat));
    put(new THREE.CylinderGeometry(0.075, 0.075, 0.01, 14).scale(1, 1, 0.9), 0.035, head, 0, 0.11, tint(hat));
  } else if (lid < 0.56) {
    put(new THREE.SphereGeometry(0.112, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.8).scale(0.92, 1.12, 1.02), 0.015, head, 0, 0, tint(hat));
    put(new THREE.SphereGeometry(0.03, 8, 8), 0.145, head, 0, 0, tint(team[1]));
  } else if (lid < 0.95) {
    put(new THREE.SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI / 1.75).scale(0.9, 1.1, 1), 0.018, head, 0, -0.016, tint(hair));
    if (female) put(loft([[0.03, 0.1, 0.06, hair], [-0.1, 0.115, 0.06, hair], [-0.24, 0.09, 0.045, hair]]), 0, head, 0, -0.055);
  }
  if (!female && r() < 0.35) put(new THREE.SphereGeometry(0.075, 12, 8).scale(0.9, 0.62, 0.8), -0.07, head, 0, 0.035, tint(hair));
  const mode = Math.floor(r() * 5);
  for (const s of [1, -1]) {
    const arm = new THREE.Group(), elbow = new THREE.Group();
    arm.position.set(s * sh * bulk * 0.95, 1.37, 0);
    elbow.position.y = -0.27;
    put(tube(0.06, 0.047, 0.27, top), 0, arm);
    put(tube(0.045, 0.034, 0.23, sleeves ? top : skin), 0, elbow);
    put(new THREE.SphereGeometry(0.043, 8, 8).scale(0.8, 1.35, 0.6), -0.27, elbow, 0, 0, tint(skin));
    arm.add(elbow);
    root.add(arm);
    if (loud) {
      const up = mode === 1 && s < 0 ? 0.35 : 1;
      arm.rotation.set(-2.85 * up, 0, s * (mode === 2 ? 0.32 : 0.12));
      elbow.rotation.x = mode === 3 ? -0.85 : up < 1 ? -1.6 : -0.2;
    } else if (mode === 0) { arm.rotation.set(-0.75, s * -0.35, s * 0.08); elbow.rotation.x = -1.5; }
    else if (mode === 1 && s > 0) { arm.rotation.set(-1.25, -0.3, 0); elbow.rotation.x = -1.35; put(new THREE.BoxGeometry(0.075, 0.14, 0.012), -0.33, elbow, 0, 0, tint("#0d0f14")); }
    else if (mode === 2) { arm.rotation.set(-2.2, 0, s * 0.75); elbow.rotation.set(-0.4, 0, s * -2.05); }
    else { arm.rotation.set(0.05, 0, s * 0.13); elbow.rotation.x = -0.35; }
  }
  root.scale.set(1, tall, 1);
  return root;
}
const tints = new Map<string, THREE.MeshStandardMaterial>();
function tint(c: string) {
  let m = tints.get(c);
  if (!m) tints.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })));
  return m;
}

/** A standing player or staff member for the sideline. */
function bystander(i: number, kit: Kit | null, cloth: THREE.Material) {
  const root = new THREE.Group(), r = rng(i * 37 + 5), skin = SKINS[Math.floor(r() * SKINS.length)];
  const polo = i % 2 ? "#e9e7e0" : "#23262d";
  const p = parts(kit ?? { jersey: polo, trim: polo, pants: "#2b2e36", helmet: "#000", stripe: "#000", sock: "#2b2e36" });
  const put = (g: THREE.BufferGeometry, m: THREE.Material, y: number, to: THREE.Object3D = root, x = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, 0); to.add(o); return o; };
  const hip = 1.0;
  put(p.hips, cloth, hip);
  if (kit) put(p.torso, cloth, hip);
  else put(loft([[0.06, 0.165, 0.13, polo], [0.3, 0.205, 0.14, polo], [0.46, 0.21, 0.125, polo], [0.56, 0.08, 0.08, polo]], 2.3), cloth, hip);
  put(p.neck, tint(skin), hip + 0.56);
  if (kit && i % 3) put(p.shell, new THREE.MeshPhongMaterial({ map: helmetPaint(kit), shininess: 80 }), hip + 0.76);
  else { put(new THREE.SphereGeometry(0.105, 14, 12).scale(0.9, 1.16, 1), tint(skin), hip + 0.76); put(new THREE.SphereGeometry(0.11, 14, 8, 0, 7, 0, 1.5), tint(kit ? "#1d140e" : polo), hip + 0.8); }
  const fold = r() < 0.5;
  for (const s of [1, -1]) {
    const a = new THREE.Group(), e = new THREE.Group();
    a.position.set(s * (kit ? 0.275 : 0.23), hip + 0.47, 0);
    e.position.y = -UPPER;
    if (kit) put(p.sleeve, cloth, 0, a); else put(tube(0.07, 0.055, 0.2, polo), cloth, 0.03, a);
    put(p.arm, tint(skin), 0, a);
    put(p.hand, tint(skin), 0, e);
    a.rotation.set(fold ? -0.35 : 0.05, 0, s * (fold ? 0.35 : 0.14));
    e.rotation.set(fold ? -1.2 : -0.2, 0, fold ? s * -0.8 : 0);
    a.add(e); root.add(a);
    put(p.thigh, cloth, hip - 0.04, root, s * 0.12);
    put(p.shin, cloth, hip - 0.04 - THIGH, root, s * 0.12);
  }
  root.rotation.y = (r() - 0.5) * 1.1;
  return root;
}

/** Photograph each figure into its own cell. */
function shoot(gl: THREE.WebGLRenderer, rows: number, cw: number, ch: number, view: { w: number; h: number; low: number }, make: (i: number) => THREE.Object3D) {
  const rt = new THREE.WebGLRenderTarget(COLS * cw, rows * ch, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.anisotropy = 2;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-view.w / 2, view.w / 2, view.low + view.h, view.low, 0.1, 10);
  cam.position.z = 4;
  scene.add(new THREE.HemisphereLight("#dfe9ff", "#4a4f5c", 1.5));
  const key = new THREE.DirectionalLight("#fff4e2", 2.5);
  key.position.set(-1.6, 3.4, 3);
  scene.add(key);
  const clear = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha(), auto = gl.autoClear, shadows = gl.shadowMap.enabled;
  gl.shadowMap.enabled = false;
  gl.setClearColor("#141414", 0);
  gl.setRenderTarget(rt);
  gl.clear();
  gl.autoClear = false;
  rt.scissorTest = true;
  for (let i = 0; i < rows * COLS; i++) {
    const x = (i % COLS) * cw, y = Math.floor(i / COLS) * ch, o = make(i);
    rt.viewport.set(x, y, cw, ch);
    rt.scissor.set(x, y, cw, ch);
    gl.setRenderTarget(rt);
    scene.add(o);
    gl.render(scene, cam);
    scene.remove(o);
    o.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
  }
  gl.setRenderTarget(null);
  gl.autoClear = auto;
  gl.shadowMap.enabled = shadows;
  gl.setClearColor(clear, alpha);
  return rt;
}

export type Spot = { x: number; y: number; z: number; turn: number; light: number };
export type Mood = { hype: { value: number }; jump: { value: number }; time: { value: number }; wave: { value: THREE.Vector2 } };

function cutouts(rt: THREE.WebGLRenderTarget, rows: number, view: { w: number; h: number; low: number }, spots: Spot[], cell: (i: number) => number, mood: Mood | null) {
  const g = new THREE.PlaneGeometry(view.w, view.h).translate(0, view.h / 2, 0);
  const mat = new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.4, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(g, mat, spots.length), o = new THREE.Object3D(), c = new THREE.Color(), r = rng(19);
  const cells = new Float32Array(spots.length * 3);
  spots.forEach((s, i) => {
    o.position.set(s.x, s.y, s.z);
    o.rotation.y = s.turn;
    const size = 0.95 + r() * 0.1;
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    const l = s.light * (0.78 + r() * 0.34);
    mesh.setColorAt(i, c.setRGB(l * (0.97 + r() * 0.06), l, l * (0.97 + r() * 0.08)));
    const n = cell(i);
    cells.set([n % COLS, Math.floor(n / COLS), r()], i * 3);
  });
  g.setAttribute("cell", new THREE.InstancedBufferAttribute(cells, 3));
  // Two sheets share this code with different numbers baked in, so they need separate shaders.
  mat.customProgramCacheKey = () => `people-${rows}-${!!mood}`;
  mat.onBeforeCompile = (s) => {
    if (mood) { s.uniforms.uHype = mood.hype; s.uniforms.uJump = mood.jump; s.uniforms.uT = mood.time; s.uniforms.uWave = mood.wave; }
    s.vertexShader = `attribute vec3 cell;${mood ? "uniform float uHype,uJump,uT;uniform vec2 uWave;varying float vGlow,vDim;" : ""}\n` + s.vertexShader
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        float row = cell.y;
        ${mood ? "float turn = fract(cell.z * 17.3 + floor(uT * (0.5 + cell.z * 0.5) + cell.z * 9.0) * 0.618); if (turn < uHype) row += 2.0;" : ""}
        vMapUv = (uv + vec2(cell.x, row)) / vec2(${COLS}.0, ${rows}.0);`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        ${mood ? `float beat = uT * (5.0 + cell.z * 4.0) + cell.z * 40.0;
        transformed.y += abs(sin(beat)) * (0.015 + uJump * 0.3) * step(cell.z, 0.35 + uJump);
        transformed.x += sin(beat * 0.31) * 0.02 * uv.y;
        // A wave of light and people rolls up the stands on every beat
        float gap = (instanceMatrix[3].y - uWave.x) / 2.6;
        vGlow = uWave.y * exp(-gap * gap);
        vDim = 1. - 0.42 * uWave.y;
        transformed.y += vGlow * 0.34 * (0.5 + cell.z);` : ""}`);
    if (mood) s.fragmentShader = "varying float vGlow,vDim;\n" + s.fragmentShader.replace("#include <alphatest_fragment>", "#include <alphatest_fragment>\ndiffuseColor.rgb = diffuseColor.rgb * (vDim + vGlow * 3.4) + vec3(.34,.24,.1) * vGlow;");
  };
  mesh.frustumCulled = false;
  return mesh;
}

/** 32 different fans, each with a calm and a cheering photo. */
export function seatedCrowd(gl: THREE.WebGLRenderer, team: string[], spots: Spot[], mood: Mood) {
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const sheet = new THREE.MeshLambertMaterial({ map: numberSheet([12, 87, 4, 33, 21, 56, 8, 99, 15, 40], team[1], team[0]), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
  const rt = shoot(gl, 4, 112, 196, FAN, (i) => fan(i % 32, i >= 32, team, cloth, sheet));
  const r = rng(88);
  return { mesh: cutouts(rt, 4, FAN, spots, () => Math.floor(r() * 32), mood), rt };
}

/** Both benches and the staff around the field. Cells 0-5 home, 6-11 away, 12-15 staff. */
export function sideline(gl: THREE.WebGLRenderer, home: Kit, away: Kit, spots: (Spot & { who: "home" | "away" | "staff" })[]) {
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), view = { w: 1.1, h: 2.05, low: 0 };
  const rt = shoot(gl, 1, 128, 238, view, (i) => bystander(i, i < 6 ? home : i < 12 ? away : null, cloth));
  const r = rng(63), from = { home: [0, 6], away: [6, 6], staff: [12, 4] };
  return { mesh: cutouts(rt, 1, view, spots, (i) => { const [a, n] = from[spots[i].who]; return a + Math.floor(r() * n); }, null), rt };
}
