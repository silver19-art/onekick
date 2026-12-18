import * as THREE from "three";
import { UPPER, loft, parts } from "./player";

export type Signal = "good" | "no" | null;
const BLACK = "#16171d", WHITE = "#f7f8fb";

/** Black and white stripes with hard edges, painted per face. */
function stripe(g: THREE.BufferGeometry, bands: number) {
  const n = g.toNonIndexed(), p = n.attributes.position, c = n.attributes.color as THREE.BufferAttribute, k = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const a = Math.atan2(p.getX(i) + p.getX(i + 1) + p.getX(i + 2), p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2));
    k.set(Math.floor(((a + Math.PI) / (Math.PI * 2)) * bands) % 2 ? BLACK : WHITE);
    for (let j = 0; j < 3; j++) c.setXYZ(i + j, k.r, k.g, k.b);
  }
  return n;
}

/** Two officials under the posts. They wait for the ball, then make the call together. */
export class Refs {
  root = new THREE.Group();
  private men: { body: THREE.Group; arms: THREE.Group[]; elbows: THREE.Group[]; x: number }[] = [];
  private signal: Signal = null;
  private since = 0;

  constructor() {
    // Dressed like NFL officials: striped shirt with a black collar and a number on the back, black cap,
    // black pants with a white side stripe, black belt with a yellow flag tucked in, black shoes.
    const p = parts({ jersey: WHITE, trim: BLACK, pants: BLACK, helmet: BLACK, stripe: WHITE, sock: BLACK });
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
    const shirt = stripe(loft([[0.02, 0.158, 0.12, WHITE], [0.14, 0.162, 0.124, WHITE], [0.28, 0.18, 0.13, WHITE], [0.4, 0.2, 0.132, WHITE], [0.47, 0.205, 0.128, WHITE], [0.52, 0.19, 0.118, WHITE], [0.56, 0.14, 0.1, WHITE], [0.575, 0.085, 0.082, WHITE]], 2.3, 40), 20);
    const collar = loft([[0.555, 0.098, 0.09, BLACK], [0.6, 0.086, 0.082, BLACK]], 2, 18);
    const legs = (side: number) => loft([[0.06, 0.088, 0.094, BLACK], [-0.1, 0.092, 0.1, BLACK, 0, WHITE], [-0.3, 0.075, 0.084, BLACK, 0, WHITE], [-0.46, 0.064, 0.072, BLACK, 0, WHITE], [-0.62, 0.058, 0.064, BLACK, 0, WHITE], [-0.82, 0.05, 0.056, BLACK, 0, WHITE], [-0.86, 0.05, 0.056, BLACK]], 2, 18).translate(side * 0.095, 0, 0);
    const hips = loft([[-0.08, 0.15, 0.115, BLACK], [0.04, 0.162, 0.122, BLACK], [0.05, 0.164, 0.124, "#0b0b0e"], [0.085, 0.164, 0.124, "#0b0b0e"]], 2.2, 24);
    const shoe = loft([[-0.86, 0.046, 0.06, BLACK, 0.01], [-0.9, 0.05, 0.1, BLACK, 0.035], [-0.93, 0.052, 0.13, BLACK, 0.05], [-0.95, 0.05, 0.125, "#2a2b30", 0.05]], 2.3, 14);
    const sleeve = stripe(loft([[0.05, 0.055, 0.065, WHITE], [0, 0.088, 0.09, WHITE], [-0.17, 0.078, 0.08, WHITE]], 2, 18), 8);
    const upper = loft([[-0.15, 0.058, 0.06, WHITE], [-0.31, 0.048, 0.05, WHITE]], 2, 14);
    const fore = loft([[0.02, 0.05, 0.052, WHITE], [-0.12, 0.046, 0.046, WHITE], [-0.23, 0.036, 0.036, WHITE]], 2, 14);
    const cap = loft([[0, 0.108, 0.12, BLACK], [0.045, 0.11, 0.122, BLACK], [0.09, 0.088, 0.1, BLACK], [0.118, 0.04, 0.045, BLACK], [0.125, 0.01, 0.01, BLACK]], 2, 22);
    const brim = loft([[0, 0.085, 0.07, BLACK, 0.13], [0.012, 0.083, 0.068, BLACK, 0.13]], 2, 18);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.15, 0.05), new THREE.MeshStandardMaterial({ color: "#f4d10b", roughness: 0.8 }));
    const num = (n: number) => { const [c, g] = [document.createElement("canvas"), null]; c.width = 128; c.height = 96; const x = c.getContext("2d")!; x.fillStyle = "#111"; x.font = "bold 82px Archivo Variable, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(n), 64, 52); void g; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    [[-3.5, "#c58a5c", 47], [3.5, "#7a4d31", 81]].forEach(([x, tone, n]) => {
      const skin = new THREE.MeshStandardMaterial({ color: tone as string, roughness: 0.75 });
      const body = new THREE.Group(), arms: THREE.Group[] = [], elbows: THREE.Group[] = [];
      const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; to.add(o); return o; };
      mesh(hips, cloth, body);
      mesh(shirt, cloth, body);
      mesh(collar, cloth, body);
      mesh(p.neck, skin, body, 0.55);
      const head = mesh(new THREE.SphereGeometry(0.105, 22, 16).scale(0.9, 1.16, 0.98), skin, body, 0.77);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8).scale(0.8, 1.2, 1), skin); nose.position.set(0, -0.01, 0.1); head.add(nose);
      for (const e of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6).scale(0.5, 1, 0.8), skin); ear.position.set(e * 0.094, 0, 0); head.add(ear); }
      mesh(cap, cloth, body, 0.8);
      mesh(brim, cloth, body, 0.8);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.15), new THREE.MeshBasicMaterial({ map: num(n as number), transparent: true })); back.position.set(0, 0.4, -0.137); back.rotation.y = Math.PI; body.add(back);
      const f = flag.clone(); f.position.set(0.13, 0.0, -0.1); body.add(f);
      for (const s of [1, -1]) {
        const arm = new THREE.Group(), elbow = new THREE.Group();
        arm.rotation.order = "YXZ";
        arm.position.set(s * 0.215, 0.47, 0);
        elbow.position.y = -UPPER;
        mesh(sleeve, cloth, arm);
        mesh(upper, skin, arm);
        mesh(fore, skin, elbow);
        mesh(new THREE.SphereGeometry(0.048, 12, 8).scale(0.78, 1.45, 0.55), skin, elbow, -0.27);
        arm.add(elbow);
        body.add(arm);
        arms.push(arm); elbows.push(elbow);
        const leg = mesh(legs(s), cloth, body, -0.04);
        leg.position.x = 0;
        mesh(shoe.clone().translate(s * 0.095, 0, 0), cloth, body, -0.04);
      }
      body.scale.setScalar(1.12);
      this.root.add(body);
      this.men.push({ body, arms, elbows, x: x as number });
    });
    this.call(null);
    this.step(0);
  }

  call(s: Signal) { this.signal = s; this.since = 0; }

  step(dt: number) {
    this.since += dt;
    const t = this.since, go = Math.min(1, t * 1.6), ease = dt === 0 || !this.signal ? 1 : 1 - Math.exp(-dt * 12);
    this.men.forEach(({ body, arms, elbows, x }, n) => {
      // Two steps in toward the middle of the end zone, then the signal.
      const walk = this.signal ? go : 0;
      body.position.set(x - Math.sign(x) * 1.1 * walk, 0.99 * 1.12 + Math.abs(Math.sin(walk * Math.PI * 2)) * 0.04, 0.5 + walk * 1.3);
      const late = t - 0.12 - n * 0.07;
      arms.forEach((a, i) => {
        const s = i ? -1 : 1;
        let rx = 0.1, ry = 0, rz = s * 0.1, bend = -0.25;
        if (this.signal === "good" && late > 0) { rx = -3.1; rz = s * 0.06; bend = 0; }
        // No good: both arms sweep across each other at the waist, palms down.
        if (this.signal === "no" && late > 0) { rx = -1.12; ry = s * (0.25 + 0.75 * Math.cos(late * 8.5)); rz = 0; bend = -0.08; }
        a.rotation.x += (rx - a.rotation.x) * ease;
        a.rotation.y += (ry - a.rotation.y) * ease;
        a.rotation.z += (rz - a.rotation.z) * ease;
        elbows[i].rotation.x += (bend - elbows[i].rotation.x) * ease;
      });
    });
  }
}
