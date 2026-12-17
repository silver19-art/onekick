import * as THREE from "three";

/** When each shell bursts, in seconds after the kick goes through. The sound uses the same list. */
export const BURSTS = [0.1, 0.28, 0.5, 0.72, 0.9, 1.1, 1.28, 1.45, 1.6, 1.72, 1.82, 1.92, 2.0];
const SPARKS = 130, STREAK = 6, TAIL = 16, JET = 260, JETS = [-1.7, 1.7, -9, 9];

/** Shells over the screen and two spark fountains in the end zone. All motion runs on the graphics chip, in one draw. */
export class Fireworks {
  points: THREE.Points;
  private age = { value: -1 };

  constructor(team: [string, string]) {
    const n = BURSTS.length * (SPARKS * STREAK + TAIL + 1) + JETS.length * JET, r = Math.random;
    const at = new Float32Array(n * 3), go = new Float32Array(n * 3), tint = new Float32Array(n * 3), info = new Float32Array(n * 3);
    const palette = [new THREE.Color(team[0]).lerp(new THREE.Color("#ff9a5a"), 0.35), new THREE.Color("#ffd65a"), new THREE.Color("#ffffff"), new THREE.Color("#6fb4ff"), new THREE.Color(team[1])];
    const c = new THREE.Color();
    let i = 0;
    // info: start time, kind (0 spark, 1 rocket tail, 2 fountain, 3 glow; a fraction marks a spark's streak), random
    const put = (p: number[], v: number[], col: THREE.Color, t: number, kind: number, luck = r()) => { at.set(p, i * 3); go.set(v, i * 3); col.toArray(tint, i * 3); info.set([t, kind, luck], i * 3); i++; };
    BURSTS.forEach((t, b) => {
      // Phones see about ten metres either side, so most shells stay inside that.
      const x = b % 3 === 2 ? (b % 2 ? 1 : -1) * (12 + r() * 12) : (b % 2 ? 1 : -1) * (0.8 + r() * 4.6), y = 18.5 + r() * 6.5, z = -17 - r() * 6, main = palette[b % palette.length], alt = palette[(b + 2) % palette.length], power = 11.5 + r() * 4.5, ring = b % 5 === 3;
      put([x, y, z], [0, 0, 0], main, t, 3);
      for (let s = 0; s < SPARKS; s++) {
        const u = r() * 2 - 1, a = r() * Math.PI * 2, f = Math.sqrt(1 - u * u), k = ring ? power * 1.1 : power * (0.55 + 0.45 * Math.cbrt(r()));
        const v = ring ? [Math.cos(a) * k, Math.sin(a) * k * 0.9, Math.sin(a) * 2] : [Math.cos(a) * f * k, u * k, Math.sin(a) * f * k], luck = r();
        // The same spark, drawn again a moment behind itself, makes the streak.
        for (let e = 0; e < STREAK; e++) put([x, y, z], v, c.copy(s % 4 ? main : alt), t + e * 0.028, (e / STREAK) * 0.45, luck);
      }
      for (let s = 0; s < TAIL; s++) put([x, y - (s / TAIL) * 9, z], [0, 0, 0], palette[1], t - 0.04 - (s / TAIL) * 0.3, 1);
    });
    for (const x of JETS) for (let s = 0; s < JET; s++) put([x, 0.1, -4.2], [(r() - 0.5) * 2.4, 8.5 + r() * 4.5, (r() - 0.5) * 2.2], s % 3 ? palette[1] : palette[2], r() * 1.9, 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    g.setAttribute("go", new THREE.BufferAttribute(go, 3));
    g.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
    g.setAttribute("info", new THREE.BufferAttribute(info, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uAge: this.age, uScale: { value: 1 } },
      vertexShader: `attribute vec3 go, tint, info; uniform float uAge, uScale; varying vec3 vC; varying float vA;
        void main() {
          float t = uAge - info.x, life = info.y < .5 ? 1.35 + info.z * .6 : info.y < 1.5 ? .28 : info.y < 2.5 ? .55 + info.z * .4 : .55;
          vec3 p = position; vA = 0.;
          if (t > 0. && t < life) {
            float u = t / life;
            if (info.y < .5) { p += go * (1. - exp(-2.1 * t)) / 2.1 * 1.35; p.y -= 2.1 * t * t; float tw = .55 + .45 * sin(uAge * 38. + info.z * 60.); vA = (1. - u) * (1. - u) * mix(1., tw, smoothstep(.45, .8, u)) * 1.7 * (1. - info.y * 1.9); }
            else if (info.y < 1.5) vA = (1. - u) * .8;
            else if (info.y > 2.5) vA = (1. - u) * (1. - u) * .34;
            else { p += go * t; p.y -= 4.9 * t * t * 1.6; vA = (1. - u) * .9; }
          }
          float flash = info.y < .5 ? .75 + .9 * exp(-t * 16.) : 1.;
          vC = mix(tint, vec3(1., .97, .9), info.y < .5 ? exp(-t * 11.) * .6 : .35) * flash;
          vec4 m = modelViewMatrix * vec4(p, 1.);
          gl_Position = vA > .004 ? projectionMatrix * m : vec4(2., 2., 2., 1.);
          gl_PointSize = uScale * (info.y < .5 ? (300. + 260. * smoothstep(0., .25, t)) * (1. - info.y) : info.y > 2.5 ? 11000. : 300.) / max(6., -m.z);
        }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main() { float d = length(gl_PointCoord - .5) * 2.; float a = exp(-d * d * 7.) + .35 * exp(-d * 2.6) * (1. - smoothstep(.75, 1., d)); gl_FragColor = vec4(vC * a * vA, a * vA); }`,
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
  }
  fire(scale: number) { this.age.value = 0; this.points.visible = true; (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = scale; }
  stop() { this.points.visible = false; }
  step(dt: number) { if (this.points.visible) this.age.value += dt; }
}
