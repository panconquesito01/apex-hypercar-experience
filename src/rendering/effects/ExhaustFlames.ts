import * as THREE from 'three';
import { clamp, damp } from '@/shared/random';
import { EXHAUSTS } from '@/vehicles/config/exhausts';
import { G } from '../globals';

interface Jet { power: number; heat: number; was: boolean; pops: number; popT: number; flash: number; throttle: number; gear: number; seen: number }
/** Lo que hace falta saber de un auto para animar su escape; sirve igual para el jugador, los rivales y los remotos. */
export interface JetInput { nitro: boolean; throttle: number; rpm: number; gear: number }
const MAX = 96;
/** Llamas de escape: chorro con anillos de choque, destello en la boca y luz sobre el piso. Una sola llamada de dibujo para todos los autos. */
export class ExhaustFlames {
  readonly mesh: THREE.Mesh; private readonly geo = new THREE.InstancedBufferGeometry(); private readonly a: THREE.InstancedBufferAttribute; private readonly b: THREE.InstancedBufferAttribute; private readonly c: THREE.InstancedBufferAttribute;
  private readonly jets = new Map<string, Jet>(); private n = 0; private frame = 0; private readonly p = new THREE.Vector3(); private readonly d = new THREE.Vector3(); calm = false;
  constructor() {
    const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    for (const [k, q] of [['iA', this.a], ['iB', this.b], ['iC', this.c]] as const) { q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); }
    // iA: boca y ancho · iB: dirección y largo · iC: potencia, calor (0 nitro azul, 1 petardeo naranja), semilla, tipo (0 chorro, 1 destello, 2 luz en el piso)
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uTime: G.uTime, uNoise: G.uNoise },
      vertexShader: `attribute vec4 iA, iB, iC; varying vec2 vU; varying vec4 vC; varying float vL;
void main(){ vC = iC; vL = iB.w; vec3 p = iA.xyz, axis = iB.xyz, w;
  if (iC.w < .5) { vec3 v = normalize(cameraPosition - p), s = cross(axis, v); float l = length(s); s = l > .02 ? s / l : vec3(axis.z, 0., -axis.x); vU = position.xy; w = p + axis * iB.w * position.x + s * position.y * iA.w; }
  else if (iC.w < 1.5) { vU = vec2(position.x * 2. - 1., position.y); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); w = p + (r * vU.x + u * vU.y) * iA.w + normalize(cameraPosition - p) * .06; }
  else { vU = vec2(position.x * 2. - 1., position.y); w = p + axis * vU.x * iB.w + vec3(axis.z, 0., -axis.x) * vU.y * iA.w; }
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vL; uniform float uTime; uniform sampler2D uNoise;
void main(){ float P = vC.x, heat = vC.y, seed = vC.z; vec3 col;
  if (vC.w < .5) {
    float u = vU.x, n = texture2D(uNoise, vec2(u * .55 * max(vL, .3) - uTime * 2.6 + seed, vU.y * .22 + seed * 3.)).r, n2 = texture2D(uNoise, vec2(u * 1.7 - uTime * 4.1, vU.y * .5 + seed)).g;
    float v = abs(vU.y + (n - .5) * .8 * u), wide = mix(.42, .85, smoothstep(0., .16, u)) * pow(max(1. - u, 0.), .62), body = smoothstep(wide, wide * .25, v) * smoothstep(1., .55, u + (n2 - .5) * .55), core = smoothstep(wide * .5, 0., v) * exp(-u * 3.4);
    float ring = pow(.5 + .5 * cos(u * vL * 34. - .6), 6.) * exp(-u * 2.6) * smoothstep(wide * .55, 0., v); // discos de Mach
    vec3 cold = mix(vec3(.5, .13, 1.), vec3(.09, .3, 1.), smoothstep(.85, .2, u)) * body * 3.4 + vec3(.5, .8, 1.) * core * 11. + vec3(.7, .9, 1.) * ring * 7.;
    vec3 hot = mix(vec3(1., .16, .02), vec3(1., .5, .1), smoothstep(.7, .1, u)) * body * 5. * (.6 + .8 * n) + vec3(1., .85, .5) * core * 12.;
    col = mix(cold, hot, heat);
  } else { float r = length(vU); if (r > 1.) discard; float f = 1. - r;
    if (vC.w < 1.5) { float rays = .75 + .5 * texture2D(uNoise, vec2(atan(vU.y, vU.x) * .16 + seed, uTime * 1.3)).r; col = mix(vec3(.1, .32, 1.), vec3(1., .36, .06), heat) * f * f * f * 3.2 * rays + mix(vec3(.6, .85, 1.), vec3(1., .8, .45), heat) * smoothstep(.32, 0., r) * 8.; }
    else col = mix(vec3(.05, .16, .62), vec3(.6, .2, .04), heat) * f * f * .24; }
  gl_FragColor = vec4(col * P, 0.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; this.mesh.name = 'llamas';
  }
  begin(): void { this.n = 0; this.frame++; }
  private put(x: number, y: number, z: number, w: number, dx: number, dy: number, dz: number, l: number, p: number, heat: number, seed: number, kind: number): void { if (this.n >= MAX) return; const o = this.n++ * 4; (this.a.array as Float32Array).set([x, y, z, w], o); (this.b.array as Float32Array).set([dx, dy, dz, l], o); (this.c.array as Float32Array).set([p, heat, seed, kind], o); }
  /** Actualiza y dibuja el escape de un auto. Devuelve 'start' al abrir el nitro y 'pop' en cada petardeo. */
  car(key: string, id: string, pos: THREE.Vector3, quat: THREE.Quaternion, i: JetInput, groundY: number, night: number, dt: number): 'start' | 'pop' | null {
    const E = EXHAUSTS[id]; if (!E) return null; let j = this.jets.get(key); if (!j) this.jets.set(key, (j = { power: 0, heat: 0, was: false, pops: 0, popT: 0, flash: 0, throttle: i.throttle, gear: i.gear, seen: 0 })); j.seen = this.frame; let ev: 'start' | 'pop' | null = null;
    if (dt > 0) {
      if (i.nitro && !j.was) { j.flash = 1; ev = 'start'; }
      // Petardeo: al soltar el acelerador arriba de vueltas o al subir de marcha a fondo, y al cerrar el nitro.
      if ((j.throttle > 0.7 && i.throttle < 0.15 && i.rpm > 0.62) || (i.gear > j.gear && i.gear > 1 && i.rpm > 0.6 && i.throttle > 0.7) || (!i.nitro && j.was)) { j.pops = i.gear > j.gear ? 1 : 2 + Math.floor(Math.random() * 3); j.popT = 0.03; }
      j.throttle = i.throttle < 0.15 ? 0 : i.throttle > 0.7 ? 1 : j.throttle; j.gear = i.gear; j.was = i.nitro; j.power = damp(j.power, i.nitro ? 1 : 0, i.nitro ? 16 : 11, dt); j.flash = Math.max(0, j.flash - dt * 3.6); j.heat = Math.max(0, j.heat - dt * 9);
      if (j.pops > 0 && !i.nitro && (j.popT -= dt) < 0) { j.pops--; j.popT = 0.05 + Math.random() * 0.13; j.heat = 0.65 + Math.random() * 0.35; ev = 'pop'; }
    }
    const blue = j.power > 0.02, hot = j.heat > 0.05; if (!blue && !hot) return ev; const one = 1 / Math.sqrt(Math.max(1, E.length / 2)), D = this.d.set(0, 0.02, -1).applyQuaternion(quat);
    let gx = 0, gz = 0; for (const [k, e] of E.entries()) {
      const p = this.p.set(e[0], e[1], e[2] + 0.02).applyQuaternion(quat).add(pos), seed = k * 0.37 + key.length * 0.11, flick = this.calm ? 1 : 0.86 + Math.random() * 0.28; gx += p.x / E.length; gz += p.z / E.length;
      if (blue) { const s = j.power * flick, l = (0.8 + j.flash * 0.75) * (0.8 + e[3] * 3) * s, w = (e[3] * 1.15 + 0.035) * (1 + j.flash * 0.7); this.put(p.x, p.y, p.z, w, D.x, D.y, D.z, l, s * one * (1 + j.flash * 0.8), 0, seed, 0); this.put(p.x, p.y, p.z, (e[3] * 2.1 + 0.1) * (0.85 + 0.15 * flick + j.flash), D.x, D.y, D.z, 1, s * one * (this.calm ? 0.5 : 0.8 + j.flash), 0, seed, 1); }
      if (hot && (k + Math.round(j.popT * 90)) % Math.min(2, E.length) === 0) { const s = j.heat * flick; this.put(p.x, p.y, p.z, e[3] * 1.5 + 0.06, D.x, D.y + 0.05, D.z, 0.22 + 0.4 * s, s, 1, seed, 0); this.put(p.x, p.y, p.z, e[3] * 2 + 0.16 * s, D.x, D.y, D.z, 1, s * (this.calm ? 0.4 : 0.8), 1, seed, 1); }
    }
    const lit = clamp(Math.max(j.power * (1 + j.flash), j.heat * 0.7), 0, 1.6) * (0.3 + 0.7 * night), l = Math.hypot(D.x, D.z) || 1; this.put(gx + (D.x / l) * 0.7, groundY + 0.035, gz + (D.z / l) * 0.7, 1.35, D.x / l, 0, D.z / l, 1.9, lit, blue ? 0 : 1, 0, 2); return ev;
  }
  /** Potencia actual del nitro de un auto (0..1), para cámara y posproceso. */
  level(key: string): number { return this.jets.get(key)?.power ?? 0; }
  burst(key: string): number { return this.jets.get(key)?.flash ?? 0; }
  end(): void { for (const [k, j] of this.jets) if (this.frame - j.seen > 30) this.jets.delete(k); this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const q of [this.a, this.b, this.c]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * 4); q.needsUpdate = true; } }
  dispose(): void { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
