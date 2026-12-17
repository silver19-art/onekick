import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "@/lib/rules";
import { RUSH } from "@/lib/physics";

type Man = { root: THREE.Group; arms: THREE.Mesh; x: number; z: number; role: "block" | "rush" | "edge" | "hold" | "snap"; lag: number; crouch: number };
const LOS = -6.4;
const SKIN = ["#f0c29b", "#c98d5e", "#8d5a36", "#5b3823"];

function part(w: number, h: number, d: number, x: number, y: number, z: number, color: string) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), c = new THREE.Color(color), a = new Float32Array(72);
  for (let i = 0; i < 24; i++) c.toArray(a, i * 3);
  return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}

/** Two lines of toy-block players, a snapper, a holder and your kicking leg. Faces +z before turning. */
export class Squad {
  root = new THREE.Group();
  private men: Man[] = [];
  private leg: THREE.Mesh;
  private after = -1;
  private blocked = false;
  private joy = false;
  private t = 0;

  constructor(home: string) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), r = rng(77);
    const add = (role: Man["role"], x: number, z: number, ours: boolean, crouch: number) => {
      const jersey = ours ? "#fff6e6" : "#232a66", helmet = ours ? home : "#0f1440", pants = ours ? home : "#c9cde6";
      const skin = SKIN[Math.floor(r() * SKIN.length)];
      const body = new THREE.Mesh(mergeGeometries([
        part(0.24, 0.72, 0.28, -0.17, 0.36, 0, pants), part(0.24, 0.72, 0.28, 0.17, 0.36, 0, pants),
        part(0.26, 0.12, 0.4, -0.17, 0.06, 0.05, "#1a1a22"), part(0.26, 0.12, 0.4, 0.17, 0.06, 0.05, "#1a1a22"),
        part(0.78, 0.7, 0.42, 0, 1.06, 0, jersey), part(0.79, 0.09, 0.43, 0, 0.86, 0, helmet),
        part(0.46, 0.44, 0.48, 0, 1.64, 0, helmet), part(0.32, 0.2, 0.04, 0, 1.6, 0.245, skin), part(0.36, 0.05, 0.08, 0, 1.53, 0.27, "#dfe3f5"),
      ]), mat);
      const arms = new THREE.Mesh(mergeGeometries([-1, 1].flatMap((s) => [part(0.2, 0.34, 0.24, s * 0.5, -0.14, 0, jersey), part(0.16, 0.36, 0.18, s * 0.5, -0.46, 0, skin)])), mat);
      arms.position.y = 1.34;
      const root = new THREE.Group();
      root.add(body, arms);
      if (ours) root.rotation.y = Math.PI;
      this.root.add(root);
      this.men.push({ root, arms, x, z, role, lag: r(), crouch });
    };
    add("snap", 0, LOS - 0.25, true, 0.66);
    for (const x of [-3.9, -2.95, -2, -1.05, 1.05, 2, 2.95, 3.9]) add("block", x, LOS, true, 0.74);
    for (const x of [-3.4, -2.45, -1.5, -0.5, 0.5, 1.5, 2.45, 3.4]) add("rush", x, LOS - 1.35, false, 0.74);
    add("edge", -5.3, LOS - 1.2, false, 0.8);
    add("edge", 5.3, LOS - 1.2, false, 0.8);
    add("hold", -0.82, -0.15, true, 0.62);
    this.leg = new THREE.Mesh(mergeGeometries([part(0.2, 1.1, 0.22, 0, -0.55, 0, "#fff6e6"), part(0.21, 0.16, 0.23, 0, -0.5, 0, home), part(0.22, 0.17, 0.46, 0, -1.15, -0.12, "#1a1a22")]), mat);
    this.leg.position.set(0.28, 1.35, 1.1);
    this.root.add(this.leg);
    this.lineUp();
  }

  lineUp() {
    this.after = -1;
    this.blocked = this.joy = false;
    this.leg.visible = false;
    this.step(0, -9);
  }
  kicked(blocked: boolean) { this.after = 0; this.blocked = blocked; }
  celebrate() { this.joy = true; }

  /** held: seconds since the hold. Below -0.95 nobody has moved yet. */
  step(dt: number, held: number) {
    this.t += dt;
    if (this.after >= 0) this.after += dt;
    const live = held > -0.95, since = held + 0.95, kick = this.after;
    const rush = THREE.MathUtils.clamp(since / (0.95 + RUSH), 0, 1);
    for (const m of this.men) {
      const { root, arms, role } = m, out = role === "rush" || role === "edge";
      const bob = Math.abs(Math.sin(this.t * 9 + m.lag * 6));
      let x = m.x, z = m.z, y = 0, tall = live ? 1 : m.crouch, lean = live ? 0.22 : 0.5, reach = live ? -1.45 : -0.5;
      if (role === "hold") { tall = m.crouch; lean = 0.15; reach = -0.75; root.rotation.y = 1.75; }
      else if (role === "snap") { lean = since > 0.2 && live ? 0.2 : 0.75; reach = live ? -1.3 : -0.2; }
      if (role === "block" && live) { z += 0.25 + rush * 1.1 + bob * 0.08; }
      if (role === "rush" && live) { z += 0.55 + rush * 1.25 + bob * 0.1; x += Math.sin(this.t * 3 + m.lag * 9) * 0.1; }
      if (role === "edge" && live) {
        // Around the corner and straight at the ball
        const u = kick >= 0 && !this.blocked ? Math.min(rush, 0.94) : rush, s = Math.sign(m.x);
        x = s * (5.3 + 0.9 * Math.sin(u * Math.PI) - 4.75 * Math.pow(u, 1.7));
        z = m.z + (-m.z - 0.75) * Math.pow(u, 1.25);
        root.rotation.y = -s * 0.75 * u;
        y = bob * 0.12; lean = 0.35;
        if (u > 0.85) reach = -2.6;
      }
      if (out && kick >= 0 && kick < 0.75) { y = Math.sin((kick / 0.75) * Math.PI) * (0.5 + m.lag * 0.35); reach = -2.95; lean = 0.05; }
      else if (out && kick >= 0.75) { lean = this.joy ? 0.4 : 0.05; reach = this.blocked ? -2.9 : -0.2; if (this.blocked) y = bob * 0.3; }
      if (!out && this.joy) { reach = -3; lean = 0; tall = 1; y = bob * 0.35; }
      root.position.set(x, y, z);
      root.rotation.x = 0;
      root.children[0].rotation.x = lean * 0.6;
      root.scale.set(1, tall, 1);
      arms.rotation.x = reach;
      arms.position.z = Math.sin(lean * 0.6) * 1.3;
    }
    this.leg.visible = kick >= 0 && kick < 0.34 && !this.blocked;
    if (this.leg.visible) this.leg.rotation.x = -1.25 + 2.7 * Math.min(1, kick / 0.2);
  }
}
