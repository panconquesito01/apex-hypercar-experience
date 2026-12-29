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
    Object.assign(s.uniforms, { uTime: G.uTime, uNight: G.uNight, uSignalTime: G.uSignalTime, uWind: G.uWind, uWet: G.uWet, uGround: G.uGround, uNoise: G.uNoise, uStreet: G.uStreet, uSunDir: G.uSunDir, uSunCol: G.uSunCol });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData, aTint, aInst; varying vec4 vD, vT, vI; varying vec2 vQ; varying vec3 vLN, vWP, vWNn, vLP; uniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvD = aData; vT = aTint; vI = aInst; vQ = uv; vLN = normal; vLP = position; vWP = (instanceMatrix * vec4(position, 1.)).xyz; vWNn = mat3(instanceMatrix) * normal;${leaves ? '\nif (aData.x * 255. < 14.5) { vec3 ip = instanceMatrix[3].xyz; float ph = ip.x * .13 + ip.z * .17; transformed.xz += (sin(uTime * 1.3 + ph + position.y * .4) * .06 + sin(uTime * 4.7 + position.x * 3. + ph) * .025) * uWind * aData.w * vec2(1., .6) * position.y * .3; }' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vD, vT, vI; varying vec2 vQ; varying vec3 vLN, vWP, vWNn, vLP; uniform sampler2D uGround, uNoise, uStreet; uniform vec3 uSunDir, uSunCol; uniform float uTime, uNight, uSignalTime, uWet; float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nvec4 signTex(float i, vec2 q){ q = clamp(q, .008, .992); return texture2D(uStreet, vec2((mod(i, 8.) + q.x) / 8., 1. - (floor(i / 8.) + 1. - q.y) / 8.)); }')
      .replace('#include <map_fragment>', leaves ? '#include <map_fragment>\n{ vec2 mt = vMapUv * vec2(textureSize(map, 0)); float mp = log2(max(min(length(dFdx(mt)), length(dFdy(mt))) * .5, 1.)); diffuseColor.a *= 1. + mp * .17; } if (vD.x * 255. < 14.5 && vMapUv.x < .5 && vMapUv.y > .5) { vec3 cn = normalize(cross(dFdx(vWP), dFdy(vWP))); diffuseColor.a *= smoothstep(.1, .42, abs(dot(cn, normalize(vWP - cameraPosition)))); } float hv = hh(vI.xy); int fm = int(vD.x * 255. + .5); if (fm == 14) diffuseColor.rgb *= vT.rgb * mix(mix(vec3(.82, 1., .78), vec3(1.16, 1.1, .78), hv), vec3(1.9, 1.02, .38), step(.955, fract(hv * 7.)) * .75) * mix(vec3(1.), hv < .34 ? vec3(3.1, .62, .22) : hv < .7 ? vec3(3.3, 1.05, .22) : hv < .93 ? vec3(3., 1.6, .25) : vec3(1.3, 1., .6), smoothstep(-2700., -3500., vWP.z) * .92); else if (fm == 11 || fm == 12) { float lm = dot(diffuseColor.rgb, vec3(.35, .55, .1)) * 3.6 + .06; vec3 bl = fm == 12 ? vec3(1.) : hv < .28 ? vec3(1., .82, .2) : hv < .52 ? vec3(1., .32, .42) : hv < .76 ? vec3(.95, .92, .9) : vec3(.66, .4, 1.); diffuseColor.rgb = vT.rgb * bl * lm; } else if (fm == 13) { float lm = dot(diffuseColor.rgb, vec3(.35, .55, .1)) * 4.4 + .05; diffuseColor.rgb = vT.rgb * vI.rgb * lm; } else if (fm == 20) { vec3 cn = texture2D(uNoise, vWP.xz * .7 + vWP.y * .9).rga; diffuseColor = vec4(vT.rgb * (.62 + .5 * cn.x + .25 * (cn.y - .5)) * mix(.6, 1., smoothstep(0., .25, vLP.y)), 1.); } else diffuseColor.rgb *= vT.rgb;' : 'diffuseColor.rgb = vT.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vD.y * mix(1., .75, uWet);').replace('#include <metalnessmap_fragment>', leaves ? 'float metalnessFactor = 0.;' : 'float metalnessFactor = vD.z;')
      .replace('#include <normal_fragment_begin>', leaves ? 'vec3 normal = normalize(vNormal); { vec3 ve = normalize(vViewPosition); normal = normalize(normal + ve * max(0., .3 - dot(normal, ve))); } vec3 nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${leaves ? '\nmaterial.specularColor *= .45; material.specularF90 = .22;' : ''}`) // una hoja mate no brilla de canto
      .replace('#include <emissivemap_fragment>', leaves ? 'totalEmissiveRadiance = diffuseColor.rgb * vec3(1., .72, .45) * uNight * .08; if (vD.x * 255. < 14.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, 1.15, .6) * uSunCol * (.03 + .16 * pow(max(dot(normalize(vWP - cameraPosition), uSunDir), 0.), 5.));' : `int md = int(vD.x * 255. + .5); totalEmissiveRadiance = vec3(0.);
if (md == 1) totalEmissiveRadiance = vec3(1., .72, .42) * 13. * uNight;
else if (md >= 2 && md <= 4) { float t = mod(uSignalTime + vI.g * 24. + (vI.r > .5 ? 12. : 0.), 24.); int on = t < 10. ? 4 : t < 12. ? 3 : 2; totalEmissiveRadiance = vT.rgb * (md == on ? 7. : .04); diffuseColor.rgb *= .1; }
else if (md == 5) { vec2 q = clamp(vQ, .004, .996); vec3 c = texture2D(uStreet, vec2((floor(hh(floor(vI.rg * 97.)) * 3.999) + q.x) / 4., q.y * .5)).rgb; diffuseColor.rgb = c * .55; totalEmissiveRadiance = c * mix(.12, 1.5, uNight); }
else if (md == 6) { vec4 n = texture2D(uNoise, vWP.xz * .55 + vWP.y * vec2(.31, .83)); diffuseColor.rgb *= vI.rgb * (.8 + .3 * n.a); }
else if (md == 13) { float w = sin((vQ.x) * 22.); diffuseColor.rgb *= vI.rgb * (.86 + .14 * w); }
else if (md == 7) { float x = (vI.r > .5 ? -1. : 1.) * (vQ.x / 1.5 - .5) * sign(vLN.z + .001), a = fract(x * 2.6 + abs(vQ.y - .975) * 1.9); diffuseColor.rgb = mix(vec3(.02), vec3(.85, .58, .04), step(.5, a)); totalEmissiveRadiance = diffuseColor.rgb * uNight * .3; }
else if (md == 8) { vec2 q = clamp(vQ, .004, .996); vec3 c = texture2D(uStreet, vec2((floor(hh(floor(vI.rg * 97.)) * 2.999) + q.x) / 3., .5 + q.y / 8.)).rgb; diffuseColor.rgb = c * .8; totalEmissiveRadiance = c * uNight * .3; }
else if (md == 17) { vec4 c = signTex(floor(vI.r + .5), vQ); if (c.a < .5) discard; bool bk = vD.w > .002; diffuseColor.rgb = bk ? vec3(.33, .34, .35) * (.8 + .3 * texture2D(uNoise, vWP.xy * .8).r) : c.rgb * .82; metalnessFactor = bk ? .6 : 0.; totalEmissiveRadiance = bk ? vec3(0.) : c.rgb * uNight * .22; }
else if (md == 22) { vec4 c = signTex(floor(vD.w * 255. + .5), vQ); if (c.a < .5) discard; diffuseColor.rgb = c.rgb * .8; totalEmissiveRadiance = c.rgb * uNight * .1; }
else if (md == 18) { float k = floor((vLP.x + vLP.y) * 10.3), v = texture2D(uNoise, vec2(vLP.z * .22 + k * .37, (vLP.x + vLP.y) * 5.)).r, f = texture2D(uNoise, vec2(vLP.z * .9 + k * .21, (vLP.x + vLP.y) * 23.)).g; diffuseColor.rgb = vT.rgb * (.5 + .75 * v + .35 * (f - .5)) * (.82 + .36 * hh(vec2(k, 3.))); roughnessFactor = .55 + .3 * v; }
else if (md == 19) { vec4 n = texture2D(uNoise, vWP.xz * .55 + vWP.y * vec2(.31, .83)), m = texture2D(uNoise, vWP.xz * 2.7 + vWP.y * vec2(1.7, 2.3)); float dirt = exp(-max(vLP.y, 0.) * 5.) * .4, rust = smoothstep(.8, .93, n.r * .62 + m.a * .3 + m.g * .12 + dirt * .5); diffuseColor.rgb = vT.rgb * (.78 + .3 * n.a + .22 * (m.g - .5)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .115, .1), dirt); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .075, .04) * (.6 + m.g), rust * .7); roughnessFactor = mix(roughnessFactor * (.85 + .3 * m.g), .92, max(rust, dirt)); metalnessFactor *= 1. - rust; }
else if (md == 20) { vec4 n = texture2D(uNoise, vWP.xz * .7 + vWP.y * .9), m = texture2D(uNoise, vWP.xz * 3.1 + vWP.y * 2.7); diffuseColor.rgb = vT.rgb * (.62 + .5 * n.r + .3 * (m.g - .5)); }
else if (md == 21) { vec4 n = texture2D(uNoise, vWP.xz * 2.1), m = texture2D(uGround, vWP.xz * .9); diffuseColor.rgb = vT.rgb * (.5 + n.g + m.b * .9); }
else if (md == 9) diffuseColor.rgb = vT.rgb;
else if (md == 16) { vec3 wn = normalize(vWNn), w = pow(abs(wn), vec3(4.)); w /= w.x + w.y + w.z; float g = texture2D(uGround, vWP.zy / 5.).g * w.x + texture2D(uGround, vWP.xz / 5.).g * w.y + texture2D(uGround, vWP.xy / 5.).g * w.z, m = texture2D(uNoise, vWP.xz / 9.).a; diffuseColor.rgb = mix(vec3(.105, .1, .095), vec3(.2, .17, .14), vI.r) * (.35 + 1.25 * g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .1, .03) * (.6 + g), smoothstep(.45, .8, wn.y * .7 + m * .5 - .15) * .7); }
else if (md == 10) totalEmissiveRadiance = vec3(1., .95, .86) * 9. * uNight * step(-.5, vI.a);
else if (md == 11) totalEmissiveRadiance = vec3(1., .03, .015) * (uNight * .9 * step(-.5, vI.a) + 5. * step(.5, vI.a) * step(vI.a, 1.5));
else if (md == 12) { float side = vT.b > vT.r ? 0. : .5, ph = fract(uTime * 1.9 + side); totalEmissiveRadiance = (vT.b > vT.r ? vec3(.08, .2, 1.) : vec3(1., .05, .03)) * 26. * step(1.5, vI.a) * step(ph, .42) * step(.3, fract(ph * 7.)); }`);
  };
  return m;
}
/** Atlas de follaje dibujado por código: hojas, pino, palma y corteza. Se diseña a 1024 y se pinta a 2048. */
export function createFoliageTexture(anisotropy: number): THREE.CanvasTexture {
  const D = 1024, H = D / 2, S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!, R = (i: number, k: number): number => hash2(i, k, 19); x.scale(S / D, S / D);
  const leaf = (px: number, py: number, a: number, l: number, w: number, col: string): void => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, -w, l, 0); x.quadraticCurveTo(l * 0.5, w, 0, 0); x.fill(); x.restore(); };
  const g = (l: number, h = 92, s = 38): string => `hsl(${h},${s}%,${l}%)`;
  /** Hoja con dos caras de distinta luz, nervio central y borde aserrado suave. */
  const blade = (px: number, py: number, a: number, l: number, w: number, li: number, hue: number, sat: number): void => { x.save(); x.translate(px, py); x.rotate(a); for (const [e, dl] of [[-1, 4], [1, -3]] as const) { x.fillStyle = g(li + dl, hue, sat); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l * 0.22, e * w * 1.15, l * 0.62, e * w * 0.95, l, 0); x.closePath(); x.fill(); } x.strokeStyle = g(li + 13, hue - 6, sat - 8); x.lineWidth = 0.9; x.beginPath(); x.moveTo(-l * 0.12, 0); x.lineTo(l * 0.93, 0); x.stroke(); x.lineWidth = 0.4; for (let k = 1; k < 5; k++) for (const e of [-1, 1]) { x.beginPath(); x.moveTo((l * k) / 6, 0); x.lineTo((l * k) / 6 + l * 0.16, e * w * 0.55); x.stroke(); } x.restore(); };
  // Ramillas en abanico con hojas de tres profundidades: oscuras detrás, claras delante.
  x.lineCap = 'round'; for (let k = 0; k < 26; k++) { const a = (k / 26) * 6.283 + R(k, 51) * 0.3, r = H * (0.28 + 0.12 * R(k, 52)); x.strokeStyle = 'hsl(30,22%,19%)'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(H / 2, H / 2); x.quadraticCurveTo(H / 2 + Math.cos(a + 0.25) * r * 0.5, H / 2 + Math.sin(a + 0.25) * r * 0.5, H / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); x.stroke(); }
  for (let L = 0; L < 3; L++) for (let i = 0; i < [250, 210, 150][L]!; i++) { const q = i + L * 400, a = R(q, 1) * 6.283, edge = 0.86 + 0.14 * Math.sin(a * 5 + 1) * Math.sin(a * 3), r = Math.sqrt(R(q, 2)) * H * 0.425 * edge; blade(H / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, a + (R(q, 3) - 0.5) * 2.4, 25 + R(q, 4) * 17, 6.5 + R(q, 5) * 4.5, 11 + L * 7 + R(q, 6) * 9, 80 + R(q, 7) * 24, 30 + R(q, 8) * 10); }
  // Rama de abeto: eje vertical, ramillas en ángulo y agujas; deja huecos entre ramillas.
  x.save(); x.beginPath(); x.rect(H, 0, H, H); x.clip(); x.translate(H * 1.5, H); x.strokeStyle = 'hsl(26,24%,17%)'; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -H + 30); x.stroke();
  for (let b = 0; b < 15; b++) for (const sd of [-1, 1]) { const t = (b + R(b, sd + 31) * 0.5) / 15, y = -(8 + t * (H - 34)), l = (H * 0.48 * Math.min(1, 0.55 + t * 2.2) * (1 - t) ** 0.62 + 16) * (0.72 + 0.28 * R(b, sd + 41)), an = 0.72 + 0.16 * R(b, 21) + t * 0.25, ux = Math.cos(an) * sd, uy = -Math.sin(an), n = Math.floor(l / 4.4); x.lineWidth = 3; x.beginPath(); x.moveTo(0, y); x.lineTo(ux * l, y + uy * l * 0.72); x.stroke();
    for (let k = 0; k < n; k++) { const f = k / n, px = ux * l * f, py = y + uy * l * 0.72 * f, q = R(b * 57 + k, sd + 9); for (const e of [-1, 1]) leaf(px, py, Math.atan2(uy * 0.72, ux) + e * (0.62 + q * 0.35), 13 + q * 8, 1.9, g(14 + q * 16 + f * 9, 88 + q * 22, 28)); } } x.restore();
  x.save(); x.beginPath(); x.rect(0, H, H, H); x.clip(); x.strokeStyle = g(34, 62, 34); x.lineWidth = 9; x.beginPath(); x.moveTo(H / 2, D); x.lineTo(H / 2, H + 6); x.stroke(); for (let k = 0; k < 74; k++) { const y = D - 6 - (k / 74) * (H - 24), l = Math.sin((0.12 + (k / 74) * 0.86) * Math.PI) * H * 0.47 + 12; for (const sd of [-1, 1]) leaf(H / 2, y, sd > 0 ? -0.62 : Math.PI + 0.62, l, 6.2, g(17 + R(k, 12) * 15, 78 + R(k, 13) * 16, 38)); } x.restore();
  // Corteza: placas verticales separadas por fisuras, con canto iluminado y líquenes.
  x.save(); x.beginPath(); x.rect(H, H, H, H); x.clip(); x.fillStyle = 'hsl(30,13%,33%)'; x.fillRect(H, H, H, H); for (let i = 0; i < 1500; i++) { x.fillStyle = `hsla(${24 + R(i, 13) * 14},${8 + R(i, 14) * 14}%,${20 + R(i, 15) * 30}%,.35)`; x.fillRect(H + R(i, 16) * H, H + R(i, 17) * H - 20, 1.5 + R(i, 18) * 7, 10 + R(i, 19) * 46); }
  for (let i = 0; i < 46; i++) { const px = H + (i / 46) * H + R(i, 61) * 8; let y = H - 10; while (y < D + 10) { const l = 26 + R(i * 31 + Math.floor(y), 62) * 78, b = (R(i * 17 + Math.floor(y), 63) - 0.5) * 16, w = 2 + R(i + Math.floor(y), 64) * 3.4; for (const [dx, col, lw] of [[2.2, 'hsla(32,14%,50%,.4)', 1.3], [0, 'hsla(24,20%,11%,.62)', w * 0.8]] as const) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(px + dx, y); x.quadraticCurveTo(px + dx + b, y + l * 0.5, px + dx + b * 0.3, y + l); x.stroke(); } y += l + 4 + R(i, 65) * 10; } } for (let i = 0; i < 60; i++) { x.fillStyle = `hsla(82,20%,46%,${0.08 + R(i, 71) * 0.14})`; x.beginPath(); x.ellipse(H + R(i, 72) * H, H + R(i, 73) * H, 5 + R(i, 74) * 13, 4 + R(i, 75) * 9, 0, 0, 7); x.fill(); } x.restore();
  // Extiende el color bajo el alfa para evitar halos en los mipmaps.
  const im = x.getImageData(0, 0, S, S); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3]! < 8) { const px = (i / 4) % S; im.data[i] = px < S / 2 ? 46 : 28; im.data[i + 1] = px < S / 2 ? 62 : 42; im.data[i + 2] = 28; } x.putImageData(im, 0, 0);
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
/** `green`: a partir de esta fracción del atlas las especies no se tiñen en otoño. */
export function createImpostorMaterial(tex: THREE.Texture, green: number): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide }); m.name = 'impostor'; m.customProgramCacheKey = () => `apex-impostor-${green}`; m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => { s.uniforms.uNight = G.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInst; varying float vV, vA;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <begin_vertex>', `vec3 ip = instanceMatrix[3].xyz; vec2 to = normalize(cameraPosition.xz - ip.xz); mat3 iM = mat3(instanceMatrix); float sc = length(iM[0]); vec3 wp = vec3(to.y, 0., -to.x) * position.x * sc + vec3(0., position.y * length(iM[1]), 0.); vec3 transformed = vec3(dot(wp, iM[0]), dot(wp, iM[1]), dot(wp, iM[2])) / vec3(dot(iM[0], iM[0]), dot(iM[1], iM[1]), dot(iM[2], iM[2])); vV = aInst.x; vA = smoothstep(-2700., -3500., ip.z);`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vV, vA; uniform float uNight;').replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 mt = vMapUv * vec2(textureSize(map, 0)); float mp = log2(max(min(length(dFdx(mt)), length(dFdy(mt))), 1.)); diffuseColor.a *= 1. + mp * .16; } diffuseColor.rgb *= mix(vec3(.8), vec3(1.1, 1., .8), vV); { float gr = diffuseColor.g, hv = fract(vV * 7.31); float leaf = smoothstep(.0, .035, gr - diffuseColor.b) * step(diffuseColor.r, gr * 1.02) * vA; vec3 au = hv < .34 ? vec3(3., .6, .22) : hv < .7 ? vec3(3.1, 1., .22) : hv < .93 ? vec3(2.8, 1.5, .25) : vec3(1.3, 1., .6); diffuseColor.rgb *= mix(vec3(1.), au, leaf * .9 * step(vMapUv.x, ' + green.toFixed(4) + ')); }'); };
  return m;
}
export { propGeometries };
