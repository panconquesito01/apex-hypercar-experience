import * as THREE from 'three';
import { G } from '@/rendering/globals';
import { hash2 } from '@/shared/random';
import type { RoadNetwork } from '../roads/RoadNetwork';
import type { WorldStreamer } from '../streaming/WorldStreamer';
import { ROW } from '../generation/vineyards';
import { CHUNK } from '../types';

const TILE = 16, PER_TILE = 1000, GRID = CHUNK / 4 + 1, BLADES = 7;
/** Mata de briznas: triángulos finos, sin textura ni transparencia. position.y va de 0 (raíz) a 1 (punta). */
function tuft(): THREE.InstancedBufferGeometry {
  const pos: number[] = []; for (let i = 0; i < BLADES; i++) { const a = i * 2.39996, r = 0.02 + 0.13 * hash2(i, 1, 7), x = Math.cos(a) * r, z = Math.sin(a) * r, b = hash2(i, 2, 7) * 6.283, w = 0.011 + 0.009 * hash2(i, 3, 7), h = 0.6 + 0.4 * hash2(i, 4, 7), l = 0.05 + 0.16 * hash2(i, 5, 7); pos.push(x + Math.cos(b) * w, 0, z + Math.sin(b) * w, x - Math.cos(b) * w, 0, z - Math.sin(b) * w, x + Math.cos(a) * l, h, z + Math.sin(a) * l); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g;
}
/** Pasto alrededor de la cámara en casillas de 16 m con ranuras fijas: solo se sube a la GPU la casilla que cambia. */
export class GrassField {
  readonly mesh: THREE.Mesh; private readonly geo = tuft(); private attr!: THREE.InstancedBufferAttribute; private slots = 0; private readonly free: number[] = []; private readonly tiles = new Map<number, number>(); private readonly mat: THREE.MeshStandardMaterial; private readonly uRange = { value: 60 }; private radius = 0; private cx = 1e9; private cz = 1e9; private pending = true;
  constructor(private readonly net: RoadNetwork, private readonly streamer: WorldStreamer) {
    const m = (this.mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide })); m.name = 'pasto'; m.customProgramCacheKey = () => 'apex-grass';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: G.uTime, uWind: G.uWind, uWet: G.uWet, uNoise: G.uNoise, uRange: this.uRange, uSunDir: G.uSunDir, uSunCol: G.uSunCol });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPos; uniform float uTime, uWind, uRange; varying vec3 vG; varying vec3 vP;')
        .replace('#include <begin_vertex>', `float rnd = floor(aPos.w) / 255., dry = fract(aPos.w); float dist = length(cameraPosition.xz - aPos.xz), keep = 1. - smoothstep(uRange * (.35 + .5 * rnd), uRange * (.5 + .5 * rnd), dist); float an = rnd * 61.7, ca = cos(an), sa = sin(an); float hgt = (.13 + .24 * fract(rnd * 7.3)) * (1. + .5 * dry) * keep;
vec3 transformed = vec3(position.x * ca - position.z * sa, position.y * hgt, position.x * sa + position.z * ca); transformed.xz *= 1. + dist * .02;
float gust = sin(uTime * 1.7 + aPos.x * .21 + aPos.z * .17) * .5 + sin(uTime * 3.9 + aPos.x * .9 + rnd * 9.) * .22; transformed.xz += vec2(1., .55) * gust * position.y * hgt * (.25 + uWind); transformed += aPos.xyz; transformed.y -= .03; vG = vec3(position.y, dry, rnd); vP = aPos.xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying vec3 vP; uniform sampler2D uNoise; uniform float uWet; uniform vec3 uSunDir, uSunCol;')
        .replace('#include <color_fragment>', `vec4 nz = texture2D(uNoise, vP.xz / 67.); float d = clamp(vG.y * .8 + (nz.r - .5) * .9, 0., 1.); vec3 g = mix(mix(vec3(.05, .1, .018), vec3(.1, .135, .03), smoothstep(0., .5, d)), vec3(.27, .215, .085), smoothstep(.45, 1., d)); g *= .75 + .5 * fract(vG.z * 13.); diffuseColor.rgb = g * mix(.45, 1.45, vG.x) * mix(1., .7, uWet); if (fract(vG.z * 31.) > .93 && d < .6) diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.75, .6, .08), vec3(.7, .7, .68), step(.5, fract(vG.z * 57.))), smoothstep(.72, .85, vG.x));`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(normalize(vec3((fract(vG.z * 17.) - .5) * .7, 1., (fract(vG.z * 29.) - .5) * .7)), 0.)).xyz); vec3 nonPerturbedNormal = normal;')
        .replace('#include <emissivemap_fragment>', 'vec3 vv = normalize(vP - cameraPosition); totalEmissiveRadiance = diffuseColor.rgb * uSunCol * pow(max(dot(vv, uSunDir), 0.), 4.) * .14 * vG.x;');
    };
    this.mesh = new THREE.Mesh(this.geo, m); this.mesh.name = 'pasto'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 2; this.mesh.visible = false; this.configure(0);
  }
  /** vegetation 0..1: alcance de 28 a 56 m; por debajo de 0.3 se apaga. */
  configure(vegetation: number): void {
    const r = vegetation < 0.3 ? 0 : 16 + 40 * vegetation; if (r === this.radius && this.attr) return; this.radius = r; this.uRange.value = Math.max(r, 1); this.slots = Math.ceil((Math.PI * (r + TILE) ** 2) / TILE ** 2) + 4; if (!r) this.slots = 1;
    this.geo.dispose(); this.attr = new THREE.InstancedBufferAttribute(new Float32Array(this.slots * PER_TILE * 4).fill(-9999), 4); this.attr.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aPos', this.attr); this.geo.instanceCount = this.slots * PER_TILE; this.clear();
  }
  private clear(): void { this.tiles.clear(); this.free.length = 0; for (let i = this.slots - 1; i >= 0; i--) this.free.push(i); this.cx = 1e9; this.pending = true; (this.attr.array as Float32Array).fill(-9999); this.attr.clearUpdateRanges(); this.attr.needsUpdate = true; }
  private key(i: number, j: number): number { return (i + 4096) * 8192 + j + 4096; }
  update(x: number, z: number): void {
    if (!this.radius) { this.mesh.visible = false; return; } this.mesh.visible = true; const i0 = Math.floor(x / TILE), j0 = Math.floor(z / TILE); if (i0 === this.cx && j0 === this.cz && !this.pending) return; this.cx = i0; this.cz = j0; const R = this.radius, n = Math.ceil(R / TILE);
    const far = (i: number, j: number): number => Math.hypot(Math.max(0, Math.abs((i + 0.5) * TILE - x) - TILE / 2), Math.max(0, Math.abs((j + 0.5) * TILE - z) - TILE / 2));
    for (const [k, slot] of this.tiles) { const i = Math.floor(k / 8192) - 4096, j = (k % 8192) - 4096; if (far(i, j) > R + 4) { this.tiles.delete(k); if (slot >= 0) { this.wipe(slot); this.free.push(slot); } } }
    const want: [number, number, number][] = []; for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const d = far(i, j); if (d < R && !this.tiles.has(this.key(i, j))) want.push([d, i, j]); }
    want.sort((a, b) => a[0] - b[0]); let budget = 6; this.pending = false; for (const [, i, j] of want) { if (!budget) { this.pending = true; break; } const r = this.fill(i, j); if (r === null) this.pending = true; else { this.tiles.set(this.key(i, j), r); budget--; } }
  }
  private wipe(slot: number): void { const o = slot * PER_TILE * 4; (this.attr.array as Float32Array).fill(-9999, o, o + PER_TILE * 4); this.attr.addUpdateRange(o, PER_TILE * 4); this.attr.needsUpdate = true; }
  /** null: el sector aún no llega; -1: casilla sin pasto. Usa las máscaras ya horneadas en los vértices del terreno. */
  private fill(i: number, j: number): number | null {
    const x0 = i * TILE, z0 = j * TILE, s = this.streamer.sectorAt(x0 + 8, z0 + 8); if (!s) return -1; if (!s.terrain) return null;
    const g = s.terrain.geometry, D = (g.getAttribute('aData') as THREE.BufferAttribute).array, T = (g.getAttribute('aTint') as THREE.BufferAttribute).array, U = (g.getAttribute('uv') as THREE.BufferAttribute).array, sx = s.x - CHUNK / 2, sz = s.z - CHUNK / 2; let slot = -1, n = 0; const A = this.attr.array as Float32Array;
    for (let q = 0; q < PER_TILE; q++) {
      const x = x0 + hash2(q, i, 201 + (j & 1023)) * TILE, z = z0 + hash2(q, j, 733 + (i & 1023)) * TILE, u = Math.min((x - sx) / 4, GRID - 1.001), v = Math.min((z - sz) / 4, GRID - 1.001); if (u < 0 || v < 0) continue; const a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b, k = (b * GRID + a) * 4;
      const at = (M: ArrayLike<number>, c: number): number => (M[k + c]! * (1 - fu) + M[k + 4 + c]! * fu) * (1 - fv) + (M[k + GRID * 4 + c]! * (1 - fu) + M[k + GRID * 4 + 4 + c]! * fu) * fv;
      if (at(T, 3) < 36 + 34 * hash2(q, i + j, 5) || at(T, 0) > 60 || at(D, 1) > 90 || at(D, 3) > 60 || this.net.slabAt(x, z, 0.3) > -1e8) continue; if (at(T, 1) > 90) { const q0 = (b * GRID + a) * 2, r = (U[q0]! * (1 - fu) + U[q0 + 2]! * fu) * (1 - fv) + (U[q0 + GRID * 2]! * (1 - fu) + U[q0 + GRID * 2 + 2]! * fu) * fv; if (Math.abs(r - Math.round(r / ROW) * ROW) < 0.62) continue; } if (slot < 0) { const f = this.free.pop(); if (f === undefined) return null; slot = f; }
      const o = (slot * PER_TILE + n++) * 4; A[o] = x; A[o + 1] = this.net.terrainHeight(x, z); A[o + 2] = z; A[o + 3] = Math.floor(hash2(q, i * 7 + j, 9) * 255) + Math.min(0.99, at(D, 0) / 255);
    }
    if (slot >= 0) { this.attr.addUpdateRange(slot * PER_TILE * 4, PER_TILE * 4); this.attr.needsUpdate = true; } return slot;
  }
  dispose(): void { this.geo.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
