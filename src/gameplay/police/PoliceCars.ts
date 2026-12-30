import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { G, LAYER } from '@/rendering/globals';
import type { VehicleShape } from '@/physics/VehicleBody';

export type PoliceKind = 'sedan' | 'suv';
/** Medidas de los modelos (m), tomadas de `public/assets/police/manifest.json`. `hood` y `deck` ubican el brillo de las luces. */
export const POLICE_CARS = {
  sedan: { l: 5.38, w: 1.92, h: 1.5, hood: 0.92, deck: 1.02, wheel: 0.318, axF: 1.566, axR: -1.317, track: 0.76 },
  suv: { l: 5.05, w: 2.02, h: 1.7, hood: 1.12, deck: 1.3, wheel: 0.386, axF: 1.559, axR: -1.346, track: 0.81 },
} as const;
export const policeShape = (k: PoliceKind): VehicleShape => { const c = POLICE_CARS[k]; return { wheels: [[c.track, c.axF], [-c.track, c.axF], [c.track, c.axR], [-c.track, c.axR]].map(([x, z]) => ({ x: x!, y: c.wheel, z: z!, radius: c.wheel })), half: { x: c.w / 2, y: c.h / 2, z: c.l / 2 }, centerZ: 0, wheelbase: c.axF - c.axR, track: c.track * 2 }; };

/** Un solo material por auto: atlas, luces y ruedas que giran en el vértice. aInst: giro, dirección, estado (1 freno, 2 sirena) y fase; la parte entera de la fase es el daño (0..100) y, de 100 a 200, cuánto se ha desvanecido. */
function material(kind: PoliceKind, map: THREE.Texture): THREE.MeshStandardMaterial {
  const c = POLICE_CARS[kind], m = new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0, side: THREE.DoubleSide }); m.name = `policía:${kind}`; m.customProgramCacheKey = () => 'apex-policia-3';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uNight: G.uNight, uWet: G.uWet, uAxle: { value: new THREE.Vector4(c.axF, c.axR, c.wheel, c.track) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _tint, _part, aInst; varying vec4 vT, vP, vI; uniform vec4 uAxle;\nvoid rueda(inout vec3 v, float punto){ if (_part.w < .1) return; bool f = _part.w < .7; vec3 c = vec3(0., uAxle.z, f ? uAxle.x : uAxle.y) * punto; v -= c; float a = aInst.x, k = cos(a), n = sin(a); v.yz = vec2(v.y * k - v.z * n, v.y * n + v.z * k); if (f) { float e = sign(position.x) * uAxle.w * punto; v.x -= e; float p = cos(aInst.y), q = sin(aInst.y); v.xz = vec2(v.x * p + v.z * q, v.z * p - v.x * q); v.x += e; } v += c; }\nvec3 golpe(vec3 p){ float s = fract(aInst.w) * 40., k = min(1., floor(aInst.w) * .01); vec3 q = p * 2.4 + s; vec3 o = vec3(sin(q.y * 1.7 + q.z * 1.3), sin(q.z * 1.9 + q.x), sin(q.x * 1.5 + q.y * 2.1)); o *= vec3(.12, .08, .13) * smoothstep(.0, .5, p.y); o.z -= sign(p.z) * smoothstep(1.3, 2.6, abs(p.z)) * (.2 + .16 * sin(p.x * 2.6 + s)); o.y -= smoothstep(.95, 1.45, p.y) * .13 * step(.99, k); return o * k; }')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nrueda(objectNormal, 0.); if (_part.w < .1) objectNormal = normalize(objectNormal + golpe(position + objectNormal * .3) * 3.);').replace('#include <begin_vertex>', '#include <begin_vertex>\nrueda(transformed, 1.); if (_part.w < .1) transformed += golpe(position); vT = _tint; vP = _part; vI = aInst;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT, vP, vI; uniform float uTime, uNight, uWet;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vT.rgb * mix(vec3(1.), texture2D(map, vMapUv).rgb, step(.5, vT.a)); float dano = floor(vI.w + .01) * .01; if (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) < dano - 1.) discard; float quem = dano > .99 ? .86 : dano * .4; quem *= .8 + .2 * sin(vMapUv.x * 31. + sin(vMapUv.y * 23.) * 2.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .016, .015), quem);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vP.y * mix(1., .75, uWet);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vP.z;')
      .replace('#include <emissivemap_fragment>', `int lu = int(vP.x * 5. + .5); totalEmissiveRadiance = vec3(0.);
if (lu == 1 || lu == 2) { float ph = fract(uTime * 1.9 + vI.w + (lu == 2 ? 0. : .5)), on = step(1.5, vI.z) * step(ph, .42) * step(.3, fract(ph * 7.)); totalEmissiveRadiance = (lu == 2 ? vec3(.08, .2, 1.) : vec3(1., .05, .03)) * 24. * on; }
else if (lu == 3) totalEmissiveRadiance = vec3(1., .03, .015) * (uNight * .9 + 5. * step(.5, vI.z) * step(vI.z, 1.5));
else if (lu == 4) totalEmissiveRadiance = vec3(1., .95, .86) * 9. * uNight * (dano > .5 ? step(.35, fract(sin(floor(uTime * 14.) + vI.w) * 91.7)) : 1.);
if (dano > .99) totalEmissiveRadiance = vec3(0.);`);
  };
  return m;
}
interface Batch { mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; n: number }
const NEAR = [32, 95], CAP = [10, 16, 40], M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
/** Patrullas y camionetas con tres niveles de detalle, dibujadas por instancias. */
export class PoliceCars {
  readonly group = new THREE.Group(); private readonly sets = new Map<PoliceKind, Batch[]>();
  static async load(base: string, anisotropy: number): Promise<PoliceCars> {
    const res = await fetch(`${base}assets/police/manifest.json`); if (!res.ok) throw new Error(`Faltan las patrullas (HTTP ${res.status})`); const man = (await res.json()) as Record<PoliceKind, { hash: string }>, L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), out = new PoliceCars();
    await Promise.all((['sedan', 'suv'] as const).map(async (k) => { const g = await L.loadAsync(`${base}assets/police/${k}.glb?v=${man[k].hash}`); g.scene.updateMatrixWorld(true); out.add(k, g.scene, anisotropy); })); return out;
  }
  private add(kind: PoliceKind, scene: THREE.Object3D, anisotropy: number): void {
    const found: THREE.Mesh[] = []; scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh); }); let mat: THREE.MeshStandardMaterial | null = null;
    this.sets.set(kind, [0, 1, 2].map((i) => {
      const src = found.find((o) => o.name.startsWith(`lod${i}`) || o.parent?.name.startsWith(`lod${i}`)); if (!src) throw new Error(`${kind}: falta lod${i}`); const map = (src.material as THREE.MeshStandardMaterial).map!; map.anisotropy = anisotropy; mat ??= material(kind, map);
      // La malla viene cuantizada con su matriz de nodo; por instancias hace falta en metros.
      const g = src.geometry, q = g.getAttribute('position'), p = new Float32Array(q.count * 3), v = new THREE.Vector3(); for (let j = 0; j < q.count; j++) v.fromBufferAttribute(q, j).applyMatrix4(src.matrixWorld).toArray(p, j * 3); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.computeBoundingSphere();
      const cap = CAP[i]!, inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aInst', inst); const mesh = new THREE.InstancedMesh(g, mat, cap); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.layers.enable(LAYER.Shadow); mesh.count = 0; mesh.name = `policía:${kind}:${i}`; this.group.add(mesh); return { mesh, inst, n: 0 };
    }));
  }
  begin(): void { for (const s of this.sets.values()) for (const b of s) b.n = 0; }
  put(kind: PoliceKind, p: THREE.Vector3, q: THREE.Quaternion, spin: number, steer: number, state: number, phase: number, cam: THREE.Vector3, damage = 0): void {
    const d = p.distanceTo(cam), s = this.sets.get(kind)!; for (let i = d < NEAR[0]! ? 0 : d < NEAR[1]! ? 1 : 2; i < 3; i++) { const b = s[i]!; if (b.n >= CAP[i]!) continue; b.mesh.setMatrixAt(b.n, M.compose(p, q, ONE)); b.inst.setXYZW(b.n++, spin, steer, state, Math.round(damage * 100) + (phase - Math.floor(phase)) * 0.98); return; }
  }
  end(): void { for (const s of this.sets.values()) for (const b of s) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; if (b.n) { b.mesh.instanceMatrix.needsUpdate = true; b.inst.needsUpdate = true; } } }
  dispose(): void { for (const s of this.sets.values()) for (const b of s) { b.mesh.geometry.dispose(); b.mesh.dispose(); const m = b.mesh.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }
}
