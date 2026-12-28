import * as THREE from 'three';

/** Abolladuras simultáneas por auto. */
export const DENTS = 8;
/** Golpes de un auto en su espacio local: posición + radio y dirección + profundidad (m). */
export class DentSet {
  readonly pos = { value: Array.from({ length: DENTS }, () => new THREE.Vector4(0, -99, 0, 0.01)) }; readonly dir = { value: Array.from({ length: DENTS }, () => new THREE.Vector4()) }; readonly n = { value: 0 };
  /** `dv`: cambio de velocidad del golpe (m/s). Un golpe cercano a otro lo profundiza en vez de sumar uno nuevo. */
  add(x: number, y: number, z: number, dx: number, dy: number, dz: number, dv: number): void {
    const depth = Math.min(0.34, (dv - 1.4) * 0.024); if (depth <= 0.004) return; const r = 0.42 + Math.min(0.75, dv * 0.045); let k = -1, small = 0;
    for (let i = 0; i < this.n.value; i++) { const p = this.pos.value[i]!; if (Math.hypot(p.x - x, p.y - y, p.z - z) < 0.45) { k = i; break; } if (this.dir.value[i]!.w < this.dir.value[small]!.w) small = i; }
    if (k >= 0) { const d = this.dir.value[k]!; d.w = Math.min(0.38, Math.max(d.w, depth) + Math.min(d.w, depth) * 0.35); this.pos.value[k]!.w = Math.max(this.pos.value[k]!.w, r); return; }
    if (this.n.value < DENTS) k = this.n.value++; else { if (this.dir.value[small]!.w > depth) return; k = small; } this.pos.value[k]!.set(x, y, z, r); this.dir.value[k]!.set(dx, dy, dz, depth);
  }
  /** Suma de profundidades: 0 = intacto. */
  get total(): number { let t = 0; for (let i = 0; i < this.n.value; i++) t += this.dir.value[i]!.w; return t; }
  clear(): void { this.n.value = 0; }
}
/** Hunde los vértices de la carrocería y arruga la normal. `local` lleva la malla al espacio del auto (la cuantización lo cambia). */
export function dentShader(m: THREE.MeshStandardMaterial, set: DentSet, local: THREE.Matrix4): void {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), toCar = { value: local.clone() }, back = { value: new THREE.Matrix3().setFromMatrix4(local).invert() };
  m.customProgramCacheKey = () => `${key()}|golpes`;
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r); Object.assign(s.uniforms, { uDP: set.pos, uDD: set.dir, uDN: set.n, uToCar: toCar, uFromCar: back });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec4 uDP[${DENTS}], uDD[${DENTS}]; uniform int uDN; uniform mat4 uToCar; uniform mat3 uFromCar; varying vec4 vDent;
float dh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float dn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(dh(i), dh(i + e.yxx), f.x), mix(dh(i + e.xyx), dh(i + e.yyx), f.x), f.y), mix(mix(dh(i + e.xxy), dh(i + e.yxy), f.x), mix(dh(i + e.xyy), dh(i + e.yyy), f.x), f.y), f.z); }`).replace('#include <begin_vertex>', `#include <begin_vertex>
vDent = vec4(0.); if (uDN > 0) { vec3 cp = (uToCar * vec4(position, 1.)).xyz, mv = vec3(0.); float cr = .45 + .75 * dn3(cp * 6.5 + 40.) + .35 * dn3(cp * 15. + 80.); for (int i = 0; i < uDN; i++) { float w = 1. - smoothstep(.12, 1., length(cp - uDP[i].xyz) / uDP[i].w); mv += uDD[i].xyz * uDD[i].w * w * cr; vDent.w = max(vDent.w, w * min(uDD[i].w * 7., 1.)); } vDent.xyz = cp; transformed += uFromCar * mv; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vDent; vec3 dhv(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2. - 1.; }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (vDent.w > .01) { vec3 dq = vDent.xyz * 7., di = floor(dq), df = fract(dq); df = df * df * (3. - 2. * df); vec3 dn = mix(mix(dhv(di), dhv(di + vec3(1., 0., 0.)), df.x), mix(dhv(di + vec3(0., 1., 0.)), dhv(di + vec3(1., 1., 0.)), df.x), df.y) * .7 + mix(dhv(di.zxy + 7.), dhv(di.zxy + vec3(8., 7., 7.)), df.z) * .3; normal = normalize(normal + dn * .36 * vDent.w); float sc = smoothstep(.5, .95, abs(dhv(floor(vDent.xyz * vec3(16., 90., 16.))).x)) * smoothstep(.25, .8, vDent.w); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09), sc * .35); }`);
  };
}
