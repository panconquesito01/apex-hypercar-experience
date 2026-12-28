import * as THREE from 'three';
import { G, LAYER } from '@/rendering/globals';
import { hash2 } from '@/shared/random';
import type { RawGeo } from '../streaming/Geo';
import { propGeometries } from './propGeometry';

export function toGeometry(r: RawGeo): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(r.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(r.uv, 2)); g.setAttribute('aData', new THREE.BufferAttribute(r.data, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(r.tint, 4, true));
  g.setIndex(new THREE.BufferAttribute(r.position.length / 3 < 65536 ? Uint16Array.from(r.index) : r.index, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...r.min), new THREE.Vector3(...r.max)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
export const rawBytes = (r: RawGeo): number => r.position.byteLength + r.normal.byteLength + r.uv.byteLength + r.data.byteLength + r.tint.byteLength + r.index.byteLength;

/** Material de mobiliario y tráfico. aInst: rgb de instancia + estado (freno/sirena). */
export function createPropMaterial(leaves: THREE.Texture | null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: leaves ? THREE.DoubleSide : THREE.FrontSide, alphaTest: leaves ? 0.42 : 0 }); if (leaves) { m.map = leaves; m.alphaToCoverage = true; }
  m.name = leaves ? 'foliage' : 'props'; m.customProgramCacheKey = () => `apex-${m.name}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uNight: G.uNight, uSignalTime: G.uSignalTime, uWind: G.uWind, uWet: G.uWet, uGround: G.uGround, uNoise: G.uNoise, uSunDir: G.uSunDir, uSunCol: G.uSunCol });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData, aTint, aInst; varying vec4 vD, vT, vI; varying vec2 vQ; varying vec3 vLN, vWP, vWNn; uniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvD = aData; vT = aTint; vI = aInst; vQ = uv; vLN = normal; vWP = (instanceMatrix * vec4(position, 1.)).xyz; vWNn = mat3(instanceMatrix) * normal;${leaves ? '\nif (aData.x * 255. < 14.5) { vec3 ip = instanceMatrix[3].xyz; float ph = ip.x * .13 + ip.z * .17; transformed.xz += (sin(uTime * 1.3 + ph + position.y * .4) * .06 + sin(uTime * 4.7 + position.x * 3. + ph) * .025) * uWind * aData.w * vec2(1., .6) * position.y * .3; }' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vD, vT, vI; varying vec2 vQ; varying vec3 vLN, vWP, vWNn; uniform sampler2D uGround, uNoise; uniform vec3 uSunDir, uSunCol; uniform float uTime, uNight, uSignalTime, uWet; float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
      .replace('#include <map_fragment>', leaves ? '#include <map_fragment>\n{ vec2 mt = vMapUv * vec2(textureSize(map, 0)); float mp = log2(max(min(length(dFdx(mt)), length(dFdy(mt))), 1.)); diffuseColor.a *= 1. + mp * .17; } if (vMapUv.x < .5 && vMapUv.y > .5) { vec3 cn = normalize(cross(dFdx(vWP), dFdy(vWP))); diffuseColor.a *= smoothstep(.1, .42, abs(dot(cn, normalize(vWP - cameraPosition)))); } float hv = hh(vI.xy); if (vD.x * 255. < 14.5) diffuseColor.rgb *= vT.rgb * mix(mix(vec3(.82, .98, .8), vec3(1.12, 1.08, .8), hv), vec3(1.75, 1.05, .42), step(.94, fract(hv * 7.)) * .7); else diffuseColor.rgb *= vT.rgb;' : 'diffuseColor.rgb = vT.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vD.y * mix(1., .75, uWet);').replace('#include <metalnessmap_fragment>', leaves ? 'float metalnessFactor = 0.;' : 'float metalnessFactor = vD.z;')
      .replace('#include <normal_fragment_begin>', leaves ? 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>')
      .replace('#include <emissivemap_fragment>', leaves ? 'totalEmissiveRadiance = diffuseColor.rgb * vec3(1., .72, .45) * uNight * .08; if (vD.x * 255. < 14.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, 1.15, .6) * uSunCol * (.03 + .16 * pow(max(dot(normalize(vWP - cameraPosition), uSunDir), 0.), 5.));' : `int md = int(vD.x * 255. + .5); totalEmissiveRadiance = vec3(0.);
if (md == 1) totalEmissiveRadiance = vec3(1., .72, .42) * 13. * uNight;
else if (md >= 2 && md <= 4) { float t = mod(uSignalTime + vI.g * 24. + (vI.r > .5 ? 12. : 0.), 24.); int on = t < 10. ? 4 : t < 12. ? 3 : 2; totalEmissiveRadiance = vT.rgb * (md == on ? 7. : .04); diffuseColor.rgb *= .1; }
else if (md == 5) { vec2 q = vQ / vec2(1.28, 2.1); q.y -= .2; float k = step(.35, hh(floor(q * vec2(5., 11.)) + floor(vI.rg * 40.))); vec3 c = mix(vI.rgb, vec3(1., .96, .9), step(.62, q.y) * k); c *= .55 + .45 * sin(q.y * 5. + vI.r * 9. + q.x * 2.); totalEmissiveRadiance = c * mix(.5, 1.9, uNight); diffuseColor.rgb = vec3(.03); }
else if (md == 6) diffuseColor.rgb *= vI.rgb;
else if (md == 13) { float w = sin((vQ.x) * 22.); diffuseColor.rgb *= vI.rgb * (.86 + .14 * w); }
else if (md == 7) { float x = (vI.r > .5 ? -1. : 1.) * (vQ.x / 1.5 - .5) * sign(vLN.z + .001), a = fract(x * 2.6 + abs(vQ.y - .975) * 1.9); diffuseColor.rgb = mix(vec3(.02), vec3(.85, .58, .04), step(.5, a)); totalEmissiveRadiance = diffuseColor.rgb * uNight * .3; }
else if (md == 8) { vec2 q = vec2(1. - vQ.x / 7.4, (vQ.y - 5.6) / 2.7); float b = step(.965, max(abs(q.x - .5) * 2., abs(q.y - .5) * 2. * .95 + .02)); float r = floor(q.y * 4.); float tx = step(.25, fract(q.y * 4.)) * step(fract(q.y * 4.), .72) * step(.08, q.x) * step(q.x, .3 + .55 * hh(vec2(r, 3.))) * step(.3, hh(vec2(floor(q.x * 46.), r))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75), max(b, tx)); totalEmissiveRadiance = diffuseColor.rgb * uNight * .25; }
else if (md == 9) diffuseColor.rgb = vT.rgb;
else if (md == 16) { vec3 wn = normalize(vWNn), w = pow(abs(wn), vec3(4.)); w /= w.x + w.y + w.z; float g = texture2D(uGround, vWP.zy / 5.).g * w.x + texture2D(uGround, vWP.xz / 5.).g * w.y + texture2D(uGround, vWP.xy / 5.).g * w.z, m = texture2D(uNoise, vWP.xz / 9.).a; diffuseColor.rgb = mix(vec3(.105, .1, .095), vec3(.2, .17, .14), vI.r) * (.35 + 1.25 * g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .1, .03) * (.6 + g), smoothstep(.45, .8, wn.y * .7 + m * .5 - .15) * .7); }
else if (md == 10) totalEmissiveRadiance = vec3(1., .95, .86) * 9. * uNight * step(-.5, vI.a);
else if (md == 11) totalEmissiveRadiance = vec3(1., .03, .015) * (uNight * .9 * step(-.5, vI.a) + 5. * step(.5, vI.a) * step(vI.a, 1.5));
else if (md == 12) { float side = vT.b > vT.r ? 0. : .5, ph = fract(uTime * 1.9 + side); totalEmissiveRadiance = (vT.b > vT.r ? vec3(.08, .2, 1.) : vec3(1., .05, .03)) * 26. * step(1.5, vI.a) * step(ph, .42) * step(.3, fract(ph * 7.)); }`);
  };
  return m;
}
/** Atlas de follaje dibujado por código: hojas, pino, palma y corteza. */
export function createFoliageTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 1024, H = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!, R = (i: number, k: number): number => hash2(i, k, 19);
  const leaf = (px: number, py: number, a: number, l: number, w: number, col: string): void => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, -w, l, 0); x.quadraticCurveTo(l * 0.5, w, 0, 0); x.fill(); x.restore(); };
  const g = (l: number, h = 92, s = 38): string => `hsl(${h},${s}%,${l}%)`;
  for (let i = 0; i < 620; i++) { const a = R(i, 1) * 6.283, r = Math.sqrt(R(i, 2)) * H * 0.42; leaf(H / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, R(i, 3) * 6.283, 26 + R(i, 4) * 22, 7 + R(i, 5) * 5, g(12 + R(i, 6) * 20, 78 + R(i, 7) * 26)); }
  // Rama de abeto: eje vertical, ramillas en ángulo y agujas; deja huecos entre ramillas.
  x.save(); x.beginPath(); x.rect(H, 0, H, H); x.clip(); x.translate(H * 1.5, H); x.strokeStyle = 'hsl(26,24%,17%)'; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -H + 30); x.stroke();
  for (let b = 0; b < 22; b++) for (const sd of [-1, 1]) { const t = (b + R(b, sd + 31) * 0.5) / 22, y = -(8 + t * (H - 34)), l = (H * 0.48 * Math.min(1, 0.55 + t * 2.2) * (1 - t) ** 0.62 + 16) * (0.72 + 0.28 * R(b, sd + 41)), an = 0.72 + 0.16 * R(b, 21) + t * 0.25, ux = Math.cos(an) * sd, uy = -Math.sin(an), n = Math.floor(l / 4.4); x.lineWidth = 3; x.beginPath(); x.moveTo(0, y); x.lineTo(ux * l, y + uy * l * 0.72); x.stroke();
    for (let k = 0; k < n; k++) { const f = k / n, px = ux * l * f, py = y + uy * l * 0.72 * f, q = R(b * 57 + k, sd + 9); for (const e of [-1, 1]) leaf(px, py, Math.atan2(uy * 0.72, ux) + e * (0.62 + q * 0.35), 15 + q * 9, 2.3, g(15 + q * 17 + f * 7, 104 + q * 22, 30)); } } x.restore();
  x.save(); x.beginPath(); x.rect(0, H, H, H); x.clip(); x.strokeStyle = g(34, 62, 34); x.lineWidth = 9; x.beginPath(); x.moveTo(H / 2, S); x.lineTo(H / 2, H + 6); x.stroke(); for (let k = 0; k < 74; k++) { const y = S - 6 - (k / 74) * (H - 24), l = Math.sin((0.12 + (k / 74) * 0.86) * Math.PI) * H * 0.47 + 12; for (const sd of [-1, 1]) leaf(H / 2, y, sd > 0 ? -0.62 : Math.PI + 0.62, l, 6.2, g(17 + R(k, 12) * 15, 78 + R(k, 13) * 16, 38)); } x.restore();
  x.fillStyle = 'hsl(28,18%,24%)'; x.fillRect(H, H, H, H); for (let i = 0; i < 900; i++) { x.fillStyle = `hsla(28,${12 + R(i, 14) * 14}%,${11 + R(i, 15) * 26}%,.5)`; x.fillRect(H + R(i, 16) * H, H + R(i, 17) * H, 2 + R(i, 18) * 6, 18 + R(i, 19) * 70); }
  // Extiende el color bajo el alfa para evitar halos en los mipmaps.
  const im = x.getImageData(0, 0, S, S); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3]! < 8) { const px = (i / 4) % S; im.data[i] = px < H ? 52 : 28; im.data[i + 1] = px < H ? 66 : 42; im.data[i + 2] = 28; } x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t;
}

interface Slot { matrix: Float32Array; inst: Float32Array; count: number }
/** Un InstancedMesh por tipo; compacta solo los sectores visibles. */
export class InstancePool {
  readonly mesh: THREE.InstancedMesh; private readonly slots = new Map<number, Slot>(); private inst: THREE.InstancedBufferAttribute; private capacity: number; dirty = true;
  constructor(readonly name: string, geometry: THREE.BufferGeometry, material: THREE.Material, shadow: boolean, capacity = 256) {
    this.capacity = capacity; this.inst = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4); geometry.setAttribute('aInst', this.inst);
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity); this.mesh.name = `pool:${name}`; this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; if (shadow) this.mesh.layers.enable(LAYER.Shadow); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.inst.setUsage(THREE.DynamicDrawUsage);
  }
  set(key: number, matrix: Float32Array, color: Float32Array | null): void {
    const n = matrix.length / 16, inst = new Float32Array(n * 4); for (let i = 0; i < n; i++) { if (color) { inst[i * 4] = color[i * 3]!; inst[i * 4 + 1] = color[i * 3 + 1]!; inst[i * 4 + 2] = color[i * 3 + 2]!; } else { const h = hash2(Math.floor(matrix[i * 16 + 12]! * 10), Math.floor(matrix[i * 16 + 14]! * 10), 3); if (this.name === 'parked') { const c = CAR_COLORS[Math.floor(h * CAR_COLORS.length)]!; inst.set(c, i * 4); inst[i * 4 + 3] = -1; } else { inst[i * 4] = h; inst[i * 4 + 1] = 1 - h; } } }
    this.slots.set(key, { matrix, inst, count: n }); this.dirty = true;
  }
  remove(key: number): void { if (this.slots.delete(key)) this.dirty = true; }
  slot(key: number): Slot | undefined { return this.slots.get(key); }
  rebuild(visible: (key: number) => boolean): void {
    let n = 0; for (const [k, s] of this.slots) if (visible(k)) n += s.count;
    if (n > this.capacity) { this.capacity = Math.ceil(n * 1.4); this.mesh.dispose(); this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 16), 16); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4); this.inst.setUsage(THREE.DynamicDrawUsage); this.mesh.geometry.setAttribute('aInst', this.inst); }
    let o = 0; const M = this.mesh.instanceMatrix, m = M.array as Float32Array, a = this.inst.array as Float32Array; for (const [k, s] of this.slots) if (visible(k)) { m.set(s.matrix, o * 16); a.set(s.inst, o * 4); o += s.count; }
    this.mesh.count = o; this.mesh.visible = o > 0; if (o) { M.clearUpdateRanges(); M.addUpdateRange(0, o * 16); M.needsUpdate = true; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, o * 4); this.inst.needsUpdate = true; } this.dirty = false;
  }
  get total(): number { let n = 0; for (const s of this.slots.values()) n += s.count; return n; }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); this.slots.clear(); }
}
export const CAR_COLORS: [number, number, number][] = [[0.55, 0.56, 0.57], [0.7, 0.7, 0.68], [0.03, 0.03, 0.035], [0.12, 0.13, 0.15], [0.25, 0.03, 0.03], [0.04, 0.09, 0.2], [0.2, 0.22, 0.2], [0.35, 0.3, 0.22], [0.05, 0.12, 0.1], [0.45, 0.2, 0.05]];

/** Hornea impostores de árboles a una textura: vista lateral a 256×512 por especie. */
export function bakeImpostors(renderer: THREE.WebGLRenderer, geos: { geometry: THREE.BufferGeometry; h: number; w: number }[], material: THREE.Material): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(256 * geos.length, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace }), scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a78, 3.1)); const old = renderer.getRenderTarget(), color = new THREE.Color(); renderer.getClearColor(color); const alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x26331a, 0); renderer.clear(); const auto = renderer.autoClear; renderer.autoClear = false;
  geos.forEach((g, i) => { const m = new THREE.InstancedMesh(g.geometry, material, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.frustumCulled = false; scene.add(m); const cam = new THREE.OrthographicCamera(-g.w / 2, g.w / 2, g.h, 0, 0.1, 60); cam.position.set(0, 0, 30); rt.viewport.set(256 * i, 0, 256, 512); rt.scissor.set(256 * i, 0, 256, 512); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(scene, cam); scene.remove(m); m.dispose(); });
  rt.viewport.set(0, 0, rt.width, 512); rt.scissorTest = false; renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.setClearColor(color, alpha); return rt;
}
export function impostorGeometry(i: number, n: number, w: number, h: number): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); const uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / n); return g; }
export function createImpostorMaterial(tex: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide }); m.name = 'impostor'; m.customProgramCacheKey = () => 'apex-impostor'; m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => { s.uniforms.uNight = G.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInst; varying float vV;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <begin_vertex>', `vec3 ip = instanceMatrix[3].xyz; vec2 to = normalize(cameraPosition.xz - ip.xz); mat3 iM = mat3(instanceMatrix); float sc = length(iM[0]); vec3 wp = vec3(to.y, 0., -to.x) * position.x * sc + vec3(0., position.y * length(iM[1]), 0.); vec3 transformed = vec3(dot(wp, iM[0]), dot(wp, iM[1]), dot(wp, iM[2])) / vec3(dot(iM[0], iM[0]), dot(iM[1], iM[1]), dot(iM[2], iM[2])); vV = aInst.x;`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vV; uniform float uNight;').replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 mt = vMapUv * vec2(textureSize(map, 0)); float mp = log2(max(min(length(dFdx(mt)), length(dFdy(mt))), 1.)); diffuseColor.a *= 1. + mp * .16; } diffuseColor.rgb *= mix(vec3(.8), vec3(1.1, 1., .8), vV);'); };
  return m;
}
export { propGeometries };
