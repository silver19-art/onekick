import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Original football player, built from smooth lofted shapes. Metres, facing +z. */
export type Kit = { jersey: string; trim: string; pants: string; helmet: string; stripe: string; sock: string };
export const THIGH = 0.46, SHIN = 0.45, FOOT = 0.09, SPINE = 0.56, UPPER = 0.31;

type Ring = [y: number, rx: number, rz: number, color: string, z?: number, side?: string];
/** Stack ovals into one smooth skin. A higher `square` makes the ovals boxier, for pads. `side` paints a stripe down both sides. */
export function loft(rings: Ring[], square = 2, seg = 20) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
  const cap = (r: Ring): Ring => [r[0], 0.0005, 0.0005, r[3], r[4], r[5]];
  const all = [cap(rings[0]), ...rings, cap(rings[rings.length - 1])];
  for (const [y, rx, rz, color, z = 0, side] of all) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, s = Math.sin(a), k = Math.cos(a), p = 2 / square;
      pos.push(Math.sign(s) * Math.abs(s) ** p * rx, y, Math.sign(k) * Math.abs(k) ** p * rz + z);
      c.set(side && Math.abs(s) > 0.94 ? side : color);
      col.push(c.r, c.g, c.b);
    }
  }
  const up = rings[rings.length - 1][0] > rings[0][0];
  for (let j = 0; j < all.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + ((i + 1) % seg), d = a + seg, e = b + seg;
    if (up) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const blob = (rx: number, ry: number, rz: number, color: string, x: number, y: number, z: number) => {
  const g = new THREE.SphereGeometry(1, 18, 12).scale(rx, ry, rz).translate(x, y, z), c = new THREE.Color(color), n = g.attributes.position.count;
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  g.deleteAttribute("uv");
  return g;
};
const plain = (g: THREE.BufferGeometry) => { g.deleteAttribute("uv"); return g; };

export type Parts = Record<"hips" | "torso" | "neck" | "sleeve" | "arm" | "hand" | "glove" | "thigh" | "shin", THREE.BufferGeometry> & { cage: THREE.BufferGeometry; shell: THREE.BufferGeometry };

/** Built to read like a real lineman: squared shoulder pads over a tapered torso, muscled arms, striped sleeves and pants. */
export function parts(k: Kit): Parts {
  const { jersey: J, trim: T, pants: P, sock: S, stripe: X } = k, W = "#ffffff", G = "#f4f6fb", shoe = "#17181f";
  const band = X === J ? T : X;
  return {
    hips: loft([[-0.13, 0.11, 0.1, P, -0.004], [-0.06, 0.152, 0.118, P, -0.004, band], [0.03, 0.155, 0.12, P, 0, band], [0.085, 0.152, 0.118, P], [0.085, 0.155, 0.121, T], [0.115, 0.152, 0.119, T]], 2.4),
    torso: mergeGeometries([
      loft([[0.06, 0.158, 0.125, J], [0.16, 0.166, 0.13, J], [0.27, 0.2, 0.15, J], [0.36, 0.24, 0.172, J], [0.42, 0.29, 0.19, J], [0.47, 0.335, 0.198, J], [0.53, 0.338, 0.19, J], [0.565, 0.3, 0.16, J], [0.585, 0.2, 0.125, J], [0.598, 0.118, 0.1, J], [0.598, 0.114, 0.098, T], [0.62, 0.1, 0.09, T]], 3.1, 28),
      // Shoulder pad caps under the jersey
      blob(0.13, 0.085, 0.165, J, 0.255, 0.53, 0), blob(0.13, 0.085, 0.165, J, -0.255, 0.53, 0),
    ]),
    // White parts take the player's own skin tone.
    neck: loft([[0, 0.082, 0.084, W], [0.15, 0.076, 0.078, W]]),
    sleeve: loft([[0.06, 0.07, 0.08, J], [0.03, 0.125, 0.13, J], [-0.03, 0.128, 0.128, J], [-0.075, 0.112, 0.11, J], [-0.075, 0.112, 0.11, band], [-0.095, 0.11, 0.108, band], [-0.095, 0.11, 0.108, J], [-0.11, 0.108, 0.106, J], [-0.11, 0.108, 0.106, band], [-0.13, 0.104, 0.102, band], [-0.135, 0.1, 0.098, J]], 2.2, 22),
    arm: loft([[-0.09, 0.078, 0.08, W], [-0.15, 0.084, 0.09, W, 0.008], [-0.21, 0.075, 0.078, W, 0.006], [-0.27, 0.058, 0.06, W], [-0.33, 0.052, 0.054, W]], 2, 18),
    hand: loft([[0.03, 0.054, 0.056, W], [-0.05, 0.064, 0.062, W, 0.004], [-0.12, 0.054, 0.05, W], [-0.19, 0.04, 0.036, W]], 2, 18),
    glove: mergeGeometries([
      loft([[-0.18, 0.042, 0.038, G], [-0.205, 0.044, 0.034, G], [-0.24, 0.05, 0.03, G], [-0.29, 0.05, 0.028, G], [-0.33, 0.046, 0.024, G], [-0.36, 0.034, 0.018, G]], 2.6, 16),
      loft([[-0.225, 0.016, 0.017, G], [-0.27, 0.015, 0.015, G], [-0.3, 0.012, 0.012, G]], 2, 8).translate(0.012, 0, 0.034),
      plain(new THREE.BoxGeometry(0.084, 0.022, 0.05).translate(0, -0.2, 0)),
    ].map((g) => { if (!g.getAttribute("color")) { const c = new THREE.Color(G), n = g.attributes.position.count; g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); } if (g.index) g = g.toNonIndexed(); return g; })),
    thigh: loft([[0.06, 0.085, 0.09, P], [0, 0.106, 0.11, P, 0, band], [-0.1, 0.108, 0.118, P, 0.012, band], [-0.22, 0.094, 0.106, P, 0.01, band], [-0.34, 0.082, 0.09, P, 0.004, band], [-0.42, 0.074, 0.082, P, 0, band], [-0.47, 0.076, 0.086, P, 0.008], [-0.5, 0.064, 0.07, P]], 2, 20),
    shin: mergeGeometries([
      loft([[0.04, 0.068, 0.074, P], [-0.03, 0.072, 0.08, P, 0.01], [-0.09, 0.066, 0.072, P], [-0.09, 0.063, 0.068, S], [-0.15, 0.07, 0.082, S, -0.016], [-0.22, 0.062, 0.07, S, -0.01], [-0.3, 0.048, 0.052, S], [-0.36, 0.043, 0.047, S], [-0.36, 0.046, 0.051, G], [-0.41, 0.045, 0.053, G]], 2, 18),
      loft([[-0.395, 0.04, 0.05, shoe, -0.01], [-0.44, 0.05, 0.085, shoe, 0.02], [-0.49, 0.054, 0.135, shoe, 0.06], [-0.515, 0.055, 0.15, shoe, 0.066], [-0.515, 0.053, 0.148, W, 0.066], [-0.535, 0.05, 0.14, W, 0.066]], 2.4, 18),
    ]),
    shell: new THREE.SphereGeometry(0.152, 32, 24).scale(0.93, 1.0, 1.13),
    cage: cage(),
  };
}

function cage() {
  const bar = (pts: number[][], r = 0.0085) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number])))), 14, r, 6);
  const hoop = (y: number, w: number, z: number) => bar([[-w, y + 0.012, 0.07], [-w * 0.86, y, z * 0.74], [-w * 0.42, y, z], [w * 0.42, y, z], [w * 0.86, y, z * 0.74], [w, y + 0.012, 0.07]], 0.0095);
  return mergeGeometries([
    hoop(-0.035, 0.142, 0.208), hoop(-0.075, 0.14, 0.214), hoop(-0.115, 0.125, 0.205), hoop(-0.15, 0.095, 0.18),
    bar([[-0.042, -0.03, 0.208], [-0.044, -0.075, 0.216], [-0.04, -0.15, 0.185]]),
    bar([[0.042, -0.03, 0.208], [0.044, -0.075, 0.216], [0.04, -0.15, 0.185]]),
    bar([[-0.135, 0.02, 0.06], [-0.142, -0.035, 0.12], [-0.13, -0.1, 0.13]], 0.011), bar([[0.135, 0.02, 0.06], [0.142, -0.035, 0.12], [0.13, -0.1, 0.13]], 0.011),
  ]);
}

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!] as const;
};
const texture = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

/** Helmet paint: centre stripe, ear holes, and a dark visor in the face opening. */
export function helmetPaint(k: Kit) {
  const [c, g] = canvas(1024, 512);
  // On the sphere, u = 0.25 looks toward +z (the face) and 0.75 toward the back.
  const F = 256, B = 768;
  g.fillStyle = k.helmet;
  g.fillRect(0, 0, 1024, 512);
  g.fillStyle = k.stripe;
  for (const x of [F, B]) { g.beginPath(); g.moveTo(x - 90, 0); g.lineTo(x + 90, 0); g.lineTo(x + 24, 105); g.lineTo(x + 18, x === B ? 400 : 240); g.lineTo(x - 18, x === B ? 400 : 240); g.lineTo(x - 24, 105); g.fill(); }
  g.fillStyle = "#12131a";
  for (const s of [-1, 1]) { g.beginPath(); g.arc(F + s * 236, 300, 15, 0, 7); g.fill(); }
  g.beginPath(); g.roundRect(F - 152, 208, 304, 330, 46); g.fill();
  const v = g.createLinearGradient(F - 130, 215, F + 130, 320);
  v.addColorStop(0, "#1d2436"); v.addColorStop(0.42, "#5f7396"); v.addColorStop(0.52, "#252d44"); v.addColorStop(1, "#141827");
  g.fillStyle = v;
  g.beginPath(); g.roundRect(F - 138, 218, 276, 96, 34); g.fill();
  g.fillStyle = "#3a2a22";
  g.fillRect(F - 110, 324, 220, 120);
  return texture(c);
}

/** Two-digit jersey numbers on one sheet, 5 across. */
export function numberSheet(list: number[], color: string, edge: string) {
  const [c, g] = canvas(640, 128 * Math.ceil(list.length / 5));
  g.font = "112px Graduate, serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 9; g.lineJoin = "round"; g.strokeStyle = edge; g.fillStyle = color;
  list.forEach((n, i) => { const x = (i % 5) * 128 + 64, y = Math.floor(i / 5) * 128 + 68; g.strokeText(String(n), x, y, 116); g.fillText(String(n), x, y, 116); });
  return texture(c);
}
/** A patch that hugs the back (side -1) or chest (side 1). */
export function numberPatch(i: number, rows: number, side: 1 | -1) {
  const g = new THREE.PlaneGeometry(0.31, 0.27, 8, 4), p = g.attributes.position, u = g.attributes.uv;
  for (let n = 0; n < p.count; n++) {
    const x = p.getX(n), y = p.getY(n) + 0.365, t = Math.min(1, Math.max(0, (y - 0.28) / 0.175));
    const rx = 0.205 + 0.09 * t, rz = 0.155 + 0.037 * t;
    const z = rz * (1 - Math.min(0.98, Math.abs(x) / rx) ** 2.5) ** (1 / 2.5) + 0.006;
    p.setXYZ(n, x * side, y, z * side);
    u.setXY(n, ((i % 5) + u.getX(n)) / 5, 1 - (Math.floor(i / 5) + 1 - u.getY(n)) / rows);
  }
  g.computeVertexNormals();
  return g;
}
