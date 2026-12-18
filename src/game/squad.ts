import * as THREE from "three";
import { rng } from "@/lib/rules";
import { CATCH, HOLD, RUSH } from "@/lib/physics";
import { ballAt, spot, type Act, type Play } from "./drive";
import { FOOT, SHIN, SPINE, THIGH, UPPER, helmetPaint, numberPatch, numberSheet, parts, type Kit } from "./player";

type Role = "block" | "rush" | "edge" | "hold" | "snap" | "back" | "deep";
/** Joint angles in radians. Limbs: negative swings forward. Knees bend positive, elbows negative. */
type Pose = { lean: number; head: number; legL: number; kneeL: number; legR: number; kneeR: number; wide: number; armL: number; elbowL: number; armR: number; elbowR: number; out: number };
const both = (lean: number, head: number, leg: number, knee: number, wide: number, arm: number, elbow: number, out = 0.15): Pose => ({ lean, head, legL: leg, kneeL: knee, legR: leg, kneeR: knee, wide, armL: arm, elbowL: elbow, armR: arm, elbowR: elbow, out });

const mirror = (p: Pose): Pose => ({ ...p, legL: p.legR, legR: p.legL, kneeL: p.kneeR, kneeR: p.kneeL, armL: p.armR, armR: p.armL, elbowL: p.elbowR, elbowR: p.elbowL });

const READY = both(0.95, -0.75, -1.15, 1.6, 0.22, -0.75, -0.75);
const THREE_POINT: Pose = { ...both(1.2, -0.95, -1.35, 1.95, 0.2, -1.15, -0.05, 0.05), armL: -0.6, elbowL: -1 };
const SNAPPER = both(1.4, -0.7, -1.05, 1.35, 0.38, -1.5, -0.05, 0.02);
const HOLDER: Pose = { lean: 0.5, head: 0.15, legL: 0.12, kneeL: 1.45, legR: -1.5, kneeR: 1.5, wide: 0.1, armL: -0.95, elbowL: -0.35, armR: -0.85, elbowR: -0.45, out: 0.02 };
/** Hands out as a target, about knee high. */
const TARGET: Pose = { ...HOLDER, lean: 0.42, armL: -1.2, elbowL: -0.3, armR: -1.1, elbowR: -0.4 };
/** Arms fired back between the legs, hips driving up. */
const FIRE = both(1.5, -0.2, -0.8, 0.8, 0.38, -0.95, -0.02, 0.02);
const PUSH = both(0.42, -0.3, -0.4, 0.8, 0.16, -1.65, -0.45, 0.08);
const JUMP = both(0.02, -0.25, 0.1, 0.45, 0.1, -3.0, -0.12, 0.12);
const STAND = both(0.06, 0, -0.05, 0.1, 0.1, 0.05, -0.25, 0.16);
const DEJECT = both(0.3, 0.4, -0.08, 0.15, 0.12, -0.95, -1.5, 0.45);
const HANDS_UP = both(-0.06, -0.3, -0.05, 0.12, 0.14, -2.95, -0.1, 0.35);
/** Two-point stance for receivers and backs, and the linebacker's ready crouch. */
const STANCE = both(0.5, -0.45, -0.55, 0.8, 0.14, -0.35, -1.0, 0.12);
const LB_SET = both(0.42, -0.35, -0.5, 0.75, 0.22, -0.55, -1.2, 0.25);
const QB_SET: Pose = { ...STAND, lean: 0.12, armL: -0.7, elbowL: -1.2, armR: -0.7, elbowR: -1.25 };
/** Laid out on the turf: legs trailing, arms reaching forward to break the fall. */
const FALLEN = both(0.15, -0.6, 0.35, 0.5, 0.12, -2.6, -0.3, 0.35);
const DOWN = both(1.35, -0.45, -1.25, 2.05, 0.28, -1.35, -0.4, 0.3);
const runPose = (ph: number, amt: number, lean = 0.3): Pose => {
  const r = Math.sin(ph) * amt;
  return { lean: lean * amt + 0.05, head: -0.25 * amt, legL: -0.3 * amt - r * 0.9, kneeL: 0.2 + 0.5 * amt + Math.max(0, -r) * 1.1, legR: -0.3 * amt + r * 0.9, kneeR: 0.2 + 0.5 * amt + Math.max(0, r) * 1.1, wide: 0.05, armL: r * 0.9 - 0.2, elbowL: -1.45, armR: -r * 0.9 - 0.2, elbowR: -1.45, out: 0.12 };
};

type Man = {
  role: Role; x: number; z: number; lag: number; ph: number; yaw: number; px: number; pz: number; fall: number; slot: number; team: Team; pose: Pose;
  root: THREE.Object3D; hips: THREE.Object3D; torso: THREE.Object3D; head: THREE.Object3D;
  arms: [THREE.Object3D, THREE.Object3D]; elbows: [THREE.Object3D, THREE.Object3D];
  legs: [THREE.Object3D, THREE.Object3D]; knees: [THREE.Object3D, THREE.Object3D];
};
type Team = Record<"hips" | "torso" | "neck" | "sleeve" | "arm" | "hand" | "glove" | "thigh" | "shin" | "shell" | "cage", THREE.InstancedMesh>;

const LOS = -6.4;
const SKIN = ["#e8b48c", "#c58a5c", "#93603c", "#6a4228", "#a8714a"];

/** Both lines, the snapper, the holder and your kicking leg. Every body part is one instanced draw per team. */
export class Squad {
  root = new THREE.Group();
  private men: Man[] = [];
  private shade: THREE.InstancedMesh;
  private leg = new THREE.Group();
  private shin = new THREE.Group();
  private hold = HOLDER;
  private target = TARGET;
  private after = -1;
  private blocked = false;
  private joy = false;
  private t = 0;
  private side = 1;
  /** During a drive the holder stands in as the quarterback, in the shotgun. */
  qb = false;
  /** Moves the whole formation up or down the field, for the drive. */
  shift = 0;
  /** During a drive: the play being run, with step's held as seconds since the snap. */
  drive: Play | null = null;
  /** Where the football is during a drive play, in the scene. */
  ball = new THREE.Vector3();
  ballFlying = false;

  constructor(home: Kit, away: Kit, blob: THREE.Texture) {
    // The 11th man on each side only plays during a drive (running back, deep safety); the field goal unit is ten plus the kicker.
    const ours: [Role, number, number][] = [["snap", 0, LOS - 0.2], ...[-3.9, -2.95, -2, -1.05, 1.05, 2, 2.95, 3.9].map((x): [Role, number, number] => ["block", x, LOS]), ["hold", -0.92, -0.12], ["back", 0, 0]];
    const theirs: [Role, number, number][] = [...[-3.4, -2.45, -1.5, -0.5, 0.5, 1.5, 2.45, 3.4].map((x): [Role, number, number] => ["rush", x, LOS - 1.5]), ["edge", -5.3, LOS - 1.3], ["edge", 5.3, LOS - 1.3], ["deep", 0, 0]];
    this.team(home, ours, [58, 11, 81, 64, 77, 52, 66, 87, 84, 14, 28], true);
    this.team(away, theirs, [24, 92, 98, 54, 50, 99, 51, 21, 31, 33, 94], false);
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, color: "#000", transparent: true, opacity: 0.32, depthWrite: false }), this.men.length);
    this.shade.frustumCulled = false;
    this.root.add(this.shade);

    const p = parts(home), cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    this.shin.add(new THREE.Mesh(p.shin, cloth));
    this.shin.position.y = -THIGH;
    this.leg.add(new THREE.Mesh(p.thigh, cloth), this.shin);
    this.leg.rotation.y = Math.PI;
    this.leg.position.set(0.24, 1.0, 0.75);
    this.leg.scale.setScalar(1.12);
    this.root.add(this.leg);
    this.lineUp();
  }

  private team(kit: Kit, spots: [Role, number, number][], nums: number[], ours: boolean) {
    const p = parts(kit), n = spots.length;
    const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
    const gloss = new THREE.MeshPhysicalMaterial({ map: helmetPaint(kit), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
    const steel = new THREE.MeshStandardMaterial({ color: "#e6e9f0", roughness: 0.3, metalness: 0.35 });
    cloth.userData.env = 0.12; gloss.userData.env = 1.1; steel.userData.env = 0.8;
    const make = (g: THREE.BufferGeometry, m: THREE.Material, each: number) => {
      const i = new THREE.InstancedMesh(g, m, n * each);
      i.frustumCulled = false;
      i.castShadow = i.receiveShadow = true;
      this.root.add(i);
      return i;
    };
    const team: Team = {
      hips: make(p.hips, cloth, 1), torso: make(p.torso, cloth, 1), neck: make(p.neck, cloth, 1), shell: make(p.shell, gloss, 1), cage: make(p.cage, steel, 1),
      sleeve: make(p.sleeve, cloth, 2), arm: make(p.arm, cloth, 2), hand: make(p.hand, cloth, 2), glove: make(p.glove, cloth, 2), thigh: make(p.thigh, cloth, 2), shin: make(p.shin, cloth, 2),
    };
    const sheet = new THREE.MeshLambertMaterial({ map: numberSheet(nums, kit.trim, kit.stripe === kit.trim ? kit.helmet : kit.stripe), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
    const r = rng(ours ? 77 : 41), o = () => new THREE.Object3D();
    spots.forEach(([role, x, z], slot) => {
      const root = o(), hips = o(), torso = o(), head = o();
      const arms: Man["arms"] = [o(), o()], elbows: Man["elbows"] = [o(), o()], legs: Man["legs"] = [o(), o()], knees: Man["knees"] = [o(), o()];
      const light = role === "hold" || role === "edge" || role === "back" || role === "deep" || (ours ? slot === 1 || slot === 2 || slot === 8 : slot === 0 || slot === 7 || slot === 3 || slot === 4 || slot === 6);
      const size = light ? 1 : 1.05 + r() * 0.05, bulk = light ? 1 : 1.1 + r() * 0.08;
      root.scale.set(size * bulk, size, size * bulk);
      root.rotation.y = role === "hold" ? 1.45 : ours ? Math.PI : 0;
      root.add(hips);
      hips.add(torso);
      torso.add(head);
      head.position.set(0, SPINE + 0.2, 0.025);
      ([1, -1] as const).forEach((s, i) => {
        arms[i].position.set(s * 0.285, 0.49, 0);
        elbows[i].position.y = -UPPER;
        arms[i].add(elbows[i]);
        torso.add(arms[i]);
        legs[i].position.set(s * 0.1, -0.04, 0);
        knees[i].position.y = -THIGH;
        legs[i].add(knees[i]);
        hips.add(legs[i]);
      });
      for (const side of [1, -1] as const) torso.add(new THREE.Mesh(numberPatch(slot, Math.ceil(n / 5), side), sheet));
      const tone = new THREE.Color(SKIN[Math.floor(r() * SKIN.length)]), white = new THREE.Color("#fff");
      team.neck.setColorAt(slot, tone);
      for (let i = 0; i < 2; i++) { team.arm.setColorAt(slot * 2 + i, tone); team.hand.setColorAt(slot * 2 + i, tone); team.glove.setColorAt(slot * 2 + i, role === "hold" ? tone : white); }
      this.root.add(root);
      this.men.push({ role, x, z, lag: r(), ph: r() * 6, fall: 0, yaw: root.rotation.y, px: x, pz: z, slot, team, pose: { ...READY }, root, hips, torso, head, arms, elbows, legs, knees });
    });
  }

  /** A right-footed kicker has the holder on the right, and the other way round. */
  setFoot(foot: "right" | "left") {
    const s = foot === "right" ? 1 : -1, h = this.men.find((m) => m.role === "hold")!;
    this.side = s;
    h.x = 0.92 * s;
    h.root.rotation.y = -1.45 * s;
    this.leg.position.x = 0.24 * s;
    this.hold = s === 1 ? mirror(HOLDER) : HOLDER;
    this.target = s === 1 ? mirror(TARGET) : TARGET;
  }

  lineUp() {
    this.after = -1;
    this.blocked = this.joy = false;
    this.leg.visible = false;
    this.step(0, -9);
  }
  kicked(blocked: boolean) { this.after = 0; this.blocked = blocked; }
  celebrate() { this.joy = true; }

  private act(a: Act, m: Man, mine: boolean, amt: number, churn: (p: Pose, size: number) => Pose): Pose {
    const role = m.role, slot = m.slot;
    if (a === "set") {
      if (mine) return role === "snap" ? SNAPPER : role === "hold" ? QB_SET : [3, 4, 5, 6].includes(slot) ? READY : STANCE;
      return [1, 2, 5, 10].includes(slot) ? THREE_POINT : LB_SET;
    }
    if (a === "block") return churn(PUSH, 0.16);
    if (a === "rush") return churn(PUSH, 0.24);
    if (a === "run") return runPose(m.ph, Math.max(0.35, amt));
    if (a === "drop") return { ...runPose(m.ph, Math.max(0.3, amt) * 0.7, -0.4), lean: 0.1 };
    if (a === "carry") return { ...runPose(m.ph, Math.max(0.4, amt)), armR: -0.55, elbowR: -2.0, out: 0.1 };
    if (a === "catch") return { ...runPose(m.ph, Math.max(0.35, amt) * 0.8), armL: -2.5, elbowL: -0.35, armR: -2.4, elbowR: -0.4, head: -0.5 };
    if (a === "throw") return { ...QB_SET, lean: 0.05, armR: -2.75, elbowR: -1.35, armL: -1.2, elbowL: -0.6 };
    if (a === "hand") return { ...QB_SET, armL: -1.35, elbowL: -0.3, armR: -1.3, elbowR: -0.35, lean: 0.3 };
    if (a === "wrap") return { ...runPose(m.ph, Math.max(0.5, amt), 0.6), armL: -1.55, elbowL: -0.5, armR: -1.55, elbowR: -0.5, out: 0.3, head: -0.1 };
    if (a === "down") return m.fall > 0 ? FALLEN : DOWN;
    return STAND;
  }

  /** held: seconds since the hold. Below -HOLD nobody has moved yet. dt 0 jumps straight to the pose. */
  step(dt: number, held: number) {
    this.t += dt;
    if (this.after >= 0) this.after += dt;
    const live = held > -HOLD, since = held + HOLD, kick = this.after;
    const rush = THREE.MathUtils.clamp(since / (HOLD + RUSH), 0, 1);
    const ease = dt === 0 ? 1 : 1 - Math.exp(-dt * 13);
    this.men.forEach((m, n) => {
      const { role, root } = m, theirs = role === "rush" || role === "edge", beat = this.t * 9 + m.lag * 6;
      let x = m.x, z = m.z, y = 0, want: Pose;
      const churn = (p: Pose, size: number): Pose => { const s = Math.sin(beat) * size; return { ...p, legL: p.legL - s, kneeL: p.kneeL + Math.max(0, s) * 0.9, legR: p.legR + s, kneeR: p.kneeR + Math.max(0, -s) * 0.9 }; };
      const d = this.drive;
      if (d) {
        const mine = !theirs && role !== "deep", team = mine ? "o" : "d";
        const at = spot(team, m.slot, held, d), back = spot(team, m.slot, held - 0.05, d);
        x = at.x; z = at.z;
        const vx = (at.x - back.x) / 0.05, vz = (at.z - back.z) / 0.05, speed = Math.hypot(vx, vz);
        m.ph += speed * dt * 2.8;
        const amt = Math.min(1, speed / 6);
        const face = mine ? Math.PI : 0;
        const turn = speed > 0.8 && at.act !== "drop" && at.act !== "block" && at.act !== "rush" ? Math.atan2(vx, vz) : at.act === "stand" || at.act === "down" ? m.yaw : face;
        let dy = turn - m.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        m.yaw += dt === 0 ? dy : dy * Math.min(1, dt * 9);
        root.rotation.y = m.yaw;
        // A tackled runner and his tackler fall forward onto the turf instead of sitting down.
        m.fall = at.fall ?? 0;
        want = this.act(at.act, m, mine, amt, churn);
      } else {
      if (role === "hold" && this.qb && !d) { want = since > 0.35 && since < 1.4 ? { ...STAND, armR: -2.6, elbowR: -1.2, lean: 0.15 } : STAND; x = 0; z = -1.9; root.rotation.y = Math.PI; }
      else if (role === "hold") { want = since < CATCH ? this.target : this.hold; root.rotation.y = -1.45 * this.side; }
      else if (role === "snap") want = live && since > 0.34 ? churn(PUSH, 0.12) : live ? FIRE : SNAPPER;
      else if (role === "block") want = live ? churn(PUSH, 0.16) : READY;
      else want = live ? churn(PUSH, 0.24) : role === "edge" ? { ...THREE_POINT, lean: 1.05 } : THREE_POINT;

      if (role === "block" && live) z += 0.2 + rush * 1.05;
      if (role === "snap" && live) z += rush * 0.7;
      if (role === "rush" && live) { z += 0.45 + rush * 1.15; x += Math.sin(this.t * 3 + m.lag * 9) * 0.07; }
      if (role === "edge" && live) {
        // Around the corner and straight at the ball
        const u = kick >= 0 && !this.blocked ? Math.min(rush, 0.94) : rush, s = Math.sign(m.x), run = Math.sin(this.t * 13 + m.lag * 6);
        x = s * (5.3 + 0.9 * Math.sin(u * Math.PI) - 4.75 * Math.pow(u, 1.7));
        z = m.z + (-m.z - 0.75) * Math.pow(u, 1.25);
        root.rotation.y = -s * 0.75 * u;
        if (kick < 0 || this.blocked) want = { lean: 0.38, head: -0.3, legL: -0.35 - run * 0.85, kneeL: 0.65 + Math.max(0, -run) * 1.1, legR: -0.35 + run * 0.85, kneeR: 0.65 + Math.max(0, run) * 1.1, wide: 0.04, armL: run * 0.9 - 0.2, elbowL: -1.45, armR: -run * 0.9 - 0.2, elbowR: -1.45, out: 0.12 };
        if (u > 0.82) want = { ...want, armL: -2.5, armR: -2.3, elbowL: -0.2, elbowR: -0.2, lean: 0.6 };
      }
      if (theirs && kick >= 0 && kick < 0.8) { y = Math.max(0, Math.sin((kick / 0.75) * Math.PI)) * (0.4 + m.lag * 0.35); want = JUMP; }
      else if (theirs && kick >= 0.8) want = this.blocked ? HANDS_UP : this.joy ? DEJECT : STAND;
      if (!theirs && kick >= 0.8 && role !== "hold") want = this.joy ? HANDS_UP : this.blocked ? DEJECT : STAND;
      if (role === "hold" && this.joy) want = { ...HANDS_UP, lean: 0 };
      if ((theirs ? this.blocked : this.joy) && kick >= 0.8) y = Math.abs(Math.sin(beat * 0.8)) * 0.16;
      if (role === "back" || role === "deep") { want = STAND; y = -40; }
      }

      const p = m.pose;
      for (const k of Object.keys(p) as (keyof Pose)[]) p[k] += (want[k] - p[k]) * (role === "snap" && live && since < 0.34 && dt > 0 ? 1 - Math.exp(-dt * 26) : ease);
      root.position.set(x, y, z + this.shift);
      root.rotation.order = "YXZ";
      root.rotation.x = this.drive ? m.fall * 1.42 : 0;
      m.torso.rotation.x = p.lean;
      m.head.rotation.x = p.head;
      [p.legL, p.legR].forEach((a, i) => { m.legs[i].rotation.set(a, 0, (i ? -1 : 1) * p.wide); m.knees[i].rotation.x = i ? p.kneeR : p.kneeL; });
      [p.armL, p.armR].forEach((a, i) => { m.arms[i].rotation.set(a, 0, (i ? -1 : 1) * p.out); m.elbows[i].rotation.x = i ? p.elbowR : p.elbowL; });
      // Plant the lower foot on the grass. A kneeling knee counts too.
      const reach = (a: number, b: number) => Math.max(THIGH * Math.cos(a) + 0.07, THIGH * Math.cos(a) + SHIN * Math.cos(a + b) + FOOT);
      m.hips.position.y = Math.max(reach(p.legL, p.kneeL), reach(p.legR, p.kneeR)) * Math.cos(p.wide) + 0.04;
      root.updateMatrixWorld(true);
      const T = m.team, i = m.slot;
      T.hips.setMatrixAt(i, m.hips.matrixWorld);
      T.torso.setMatrixAt(i, m.torso.matrixWorld);
      T.neck.setMatrixAt(i, mat.copy(m.torso.matrixWorld).multiply(up));
      T.shell.setMatrixAt(i, m.head.matrixWorld);
      T.cage.setMatrixAt(i, m.head.matrixWorld);
      for (let s = 0; s < 2; s++) {
        const j = i * 2 + s;
        T.sleeve.setMatrixAt(j, m.arms[s].matrixWorld);
        T.arm.setMatrixAt(j, m.arms[s].matrixWorld);
        T.hand.setMatrixAt(j, m.elbows[s].matrixWorld);
        T.glove.setMatrixAt(j, m.elbows[s].matrixWorld);
        T.thigh.setMatrixAt(j, m.legs[s].matrixWorld);
        T.shin.setMatrixAt(j, m.knees[s].matrixWorld);
      }
      this.shade.setMatrixAt(n, mat.makeTranslation(x, 0.03, z + this.shift));
    });
    for (const T of new Set(this.men.map((m) => m.team))) for (const i of Object.values(T)) i.instanceMatrix.needsUpdate = true;
    this.shade.instanceMatrix.needsUpdate = true;

    if (this.drive) { const b = ballAt(held, this.drive); this.ball.set(b.x, b.y, b.z + this.shift); this.ballFlying = b.flying; }
    this.leg.visible = !this.drive && kick >= 0 && kick < 0.36 && !this.blocked;
    if (this.leg.visible) {
      const u = Math.min(1, kick / 0.22);
      this.leg.rotation.x = 0.7 - 2.2 * u;
      this.shin.rotation.x = 1.2 * (1 - u) ** 2;
    }
  }
}
const mat = new THREE.Matrix4(), up = new THREE.Matrix4().makeTranslation(0, SPINE + 0.02, 0.01);
