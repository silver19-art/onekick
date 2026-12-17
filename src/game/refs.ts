import * as THREE from "three";
import { SHIN, THIGH, UPPER, loft, parts } from "./player";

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
    const p = parts({ jersey: WHITE, trim: BLACK, pants: BLACK, helmet: BLACK, stripe: WHITE, sock: BLACK });
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
    const shirt = stripe(loft([[0.04, 0.165, 0.125, WHITE], [0.2, 0.172, 0.132, WHITE], [0.36, 0.205, 0.14, WHITE], [0.46, 0.215, 0.13, WHITE], [0.53, 0.17, 0.11, WHITE], [0.57, 0.08, 0.08, WHITE]], 2.3, 32), 16);
    const sleeve = stripe(loft([[0.05, 0.05, 0.06, WHITE], [0, 0.088, 0.09, WHITE], [-0.16, 0.074, 0.076, WHITE], [-0.3, 0.06, 0.062, WHITE]], 2, 16), 8);
    const fore = stripe(loft([[0.03, 0.06, 0.062, WHITE], [-0.12, 0.052, 0.052, WHITE], [-0.23, 0.042, 0.042, WHITE]], 2, 16), 8);
    const cap = loft([[0, 0.112, 0.125, WHITE], [0.05, 0.113, 0.125, WHITE], [0.1, 0.085, 0.095, WHITE], [0.125, 0.03, 0.035, WHITE]]);
    const brim = loft([[0, 0.08, 0.075, WHITE, 0.14], [0.014, 0.08, 0.075, WHITE, 0.14]]);
    for (const [x, tone] of [[-3.5, "#c58a5c"], [3.5, "#7a4d31"]] as const) {
      const skin = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.8 });
      const body = new THREE.Group(), arms: THREE.Group[] = [], elbows: THREE.Group[] = [];
      const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y; to.add(o); return o; };
      mesh(p.hips, cloth, body);
      mesh(shirt, cloth, body);
      mesh(p.neck, skin, body, 0.55);
      mesh(new THREE.SphereGeometry(0.108, 18, 14).scale(0.92, 1.18, 1), skin, body, 0.76);
      mesh(cap, cloth, body, 0.79);
      mesh(brim, cloth, body, 0.79);
      for (const s of [1, -1]) {
        const arm = new THREE.Group(), elbow = new THREE.Group();
        arm.rotation.order = "YXZ";
        arm.position.set(s * 0.225, 0.46, 0);
        elbow.position.y = -UPPER;
        mesh(sleeve, cloth, arm);
        mesh(fore, cloth, elbow);
        mesh(new THREE.SphereGeometry(0.052, 10, 8).scale(0.8, 1.5, 0.55), skin, elbow, -0.29);
        arm.add(elbow);
        body.add(arm);
        arms.push(arm); elbows.push(elbow);
        mesh(p.thigh, cloth, body, -0.04).position.x = s * 0.1;
        mesh(p.shin, cloth, body, -0.04 - THIGH).position.x = s * 0.1;
      }
      body.scale.setScalar(1.2);
      this.root.add(body);
      this.men.push({ body, arms, elbows, x });
    }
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
      body.position.set(x - Math.sign(x) * 1.1 * walk, (THIGH + SHIN + 0.13) * 1.2 + Math.abs(Math.sin(walk * Math.PI * 2)) * 0.04, 0.5 + walk * 1.3);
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
