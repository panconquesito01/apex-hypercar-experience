import { KEEP_MASK } from '@/rendering/effects/mask';
import * as THREE from 'three';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import { G } from '@/rendering/globals';
import { armsOf, type Arm } from '@/world/roads/junctions';
import type { Path } from '@/world/roads/RoadGraph';
import { newHit, newPoint, type RoadNetwork } from '@/world/roads/RoadNetwork';
import { ROADS } from '@/world/types';

/** Muro continuo que acompaña a la ruta por un lado del cruce. `pts`: x,y,z en el sentido de la marcha. */
export interface Wall { node: number; at: number; /** Pasos de la ruta por ese mismo cruce, en orden. */ visits: number[]; side: -1 | 0 | 1; pts: number[]; x: number; z: number }
/** Pasos de trazada (7 m) que se espera tras cruzar antes de preparar el cruce para la siguiente pasada. */
const HOLD = 9, HEIGHT = 3.5;
export const SOLID = new Set(['tower', 'midrise', 'shop', 'warehouse', 'house', 'hotel', 'tank', 'garage']);
type P3 = [number, number, number];

/** Traza los muros que cierran todos los desvíos de la ruta. Función pura: se prueba sin motor gráfico. */
export function planWalls(net: RoadNetwork, path: Path): Wall[] {
  const L = path.legs, walls: Wall[] = [], hit = newHit(), p = newPoint(), near = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 };
  const end = (i: number): number => { const e = net.edges[L[i]!.edge]!; return L[i]!.dir > 0 ? e.b : e.a; };
  /** Borde de la calle a `s` metros del cruce; `side` y `out` según la marcha. */
  const border = (a: Arm, s: number, side: number, leaving: boolean, extra = 0): P3 => {
    const e = net.edges[a.edge]!, R = ROADS[e.cls]; net.pointAt(a.edge, a.atA ? s : e.length - s, p); const h = Math.hypot(p.tx, p.tz) || 1, fwd = a.atA === leaving ? 1 : -1, lat = side * fwd * (R.half + (R.walk ? 0.4 : 0.12) + extra);
    const x = p.x - (p.tz / h) * lat, z = p.z + (p.tx / h) * lat; return [x, extra > 1 && !e.elevated ? net.ground(x, z, p.y, hit).y : p.y + p.bank * lat, z];
  };
  let from = 0; const seen = new Map<number, number[]>(), plan: { node: number; at: number; a: Arm; b: Arm; arms: Arm[] }[] = [];
  for (let i = 0; i < L.length - (path.closed ? 0 : 1); i++) {
    const node = end(i), n = net.nodes[node]!, next = L[(i + 1) % L.length]!, arms = armsOf(net, node, null), a = arms.find((q) => q.edge === L[i]!.edge && q.atA === L[i]!.dir < 0), b = arms.find((q) => q.edge === next.edge && q.atA === next.dir > 0); let best = 1e9, at = from;
    for (let k = from; k < path.n; k++) { const d = Math.hypot(path.x[k]! - n.x, path.z[k]! - n.z); if (d < best) { best = d; at = k; } else if (best < 45 && d > best + 40) break; }
    if (path.closed && i === L.length - 1 && Math.hypot(path.x[0]! - n.x, path.z[0]! - n.z) < best) at = path.n - 1;
    from = at; if (!a || !b) continue; (seen.get(node) ?? seen.set(node, []).get(node)!).push(at); plan.push({ node, at, a, b, arms });
  }
  for (const { node, at, a, b, arms } of plan) {
    const n = net.nodes[node]!, lots = net.world.lots.filter((l) => SOLID.has(l.kind) && Math.hypot(l.x - n.x, l.z - n.z) < 130), turn = (q: Arm): number => (Math.atan2(q.uz, q.ux) - Math.atan2(a.uz, a.ux) + Math.PI * 4) % (Math.PI * 2), tb = turn(b), rest = arms.filter((q) => q !== a && q !== b);
    /** Metros hasta la fachada más cercana saliendo de la calle en perpendicular; Infinity si no hay. */
    const facade = (o: P3, dx: number, dz: number): number => { for (let d = 0; d < 24; d += 0.5) { const x = o[0] + dx * d, z = o[2] + dz * d; for (const l of lots) { const u = x - l.x, v = z - l.z, c = Math.cos(l.a), s = Math.sin(l.a), k = l.kind === 'tank' ? 0.4 : 0.49; if (Math.abs(u * c - v * s) < l.w * k && Math.abs(u * s + v * c) < l.d * k) return d; } } return Infinity; };
    for (const side of [-1, 1] as const) {
      const off = rest.filter((q) => (turn(q) > tb ? 1 : -1) === side); if (!off.length) continue; // de este lado no hay por dónde salirse
      /** Tramo a lo largo de una calle de la ruta, del cruce hacia afuera, y remate hasta la fachada. */
      const along = (arm: Arm, leaving: boolean): P3[] => {
        const e = net.edges[arm.edge]!, R = ROADS[e.cls], trim = arm.atA ? e.trimA : e.trimB, max = Math.min(e.length * 0.8, trim + 150), out: P3[] = []; let s = trim; const free = (q: P3): boolean => off.every((o) => !net.nearest(q[0], q[2], NaN, 40, near, (x) => x.id === o.edge) || near.dist > ROADS[net.edges[o.edge]!.cls].half + ROADS[net.edges[o.edge]!.cls].walk + 1);
        let stop = Math.min(trim + (R.walk ? 8 : 18), max); /* sin acera, se monta sobre el riel */ while (stop < max && !free(border(arm, stop, side, leaving))) stop += 3;
        const open = !e.elevated && R.walk > 0; let wing = 0;
        if (open) { let bs = stop, bd = Infinity; for (let q = stop; q <= Math.min(max, stop + 36); q += 3) { const o = border(arm, q, side, leaving), f = border(arm, q, side, leaving, 1), d = facade(o, (f[0] - o[0]), (f[2] - o[2])); if (d + (q - stop) * 0.35 < bd) { bd = d + (q - stop) * 0.35; bs = q; wing = d; } } stop = bs; if (!Number.isFinite(wing) || !wing) wing = 14; }
        for (; s < stop; s += 3) out.push(border(arm, s, side, leaving)); out.push(border(arm, stop, side, leaving)); for (let d = 2; d < wing; d += 2) out.push(border(arm, stop, side, leaving, d)); if (wing) out.push(border(arm, stop, side, leaving, wing + 0.6)); return out;
      };
      const A = along(a, false), B = along(b, true), p0 = A[0]!, p3 = B[0]!, det = a.ux * -b.uz + b.ux * a.uz, gap = Math.hypot(p3[0] - p0[0], p3[2] - p0[2]); let h0 = gap / 3, h3 = gap / 3;
      if (Math.abs(det) > 0.2) { const dx = p3[0] - p0[0], dz = p3[2] - p0[2], t = (dx * -b.uz + b.ux * dz) / det, u = (a.ux * dz - a.uz * dx) / det; if (t < 0 && u < 0 && -t < 70 && -u < 70) { h0 = -t * 0.72; h3 = -u * 0.72; } }
      const curve: P3[] = [], k = Math.max(3, Math.ceil(gap / 2)); for (let i = 1; i < k; i++) { const t = i / k, w = 1 - t, c = [w * w * w, 3 * w * w * t, 3 * w * t * t, t * t * t] as const, x = c[0] * p0[0] + c[1] * (p0[0] - a.ux * h0) + c[2] * (p3[0] - b.ux * h3) + c[3] * p3[0], z = c[0] * p0[2] + c[1] * (p0[2] - a.uz * h0) + c[2] * (p3[2] - b.uz * h3) + c[3] * p3[2]; curve.push([x, p0[1] + (p3[1] - p0[1]) * t, z]); }
      walls.push(finish([...A.reverse(), ...curve, ...B], node, at, seen.get(node)!, side));
    }
  }
  if (!path.closed) { // detrás de la parrilla
    const l = L[0]!, e = net.edges[l.edge]!, R = ROADS[e.cls]; net.nearest(path.x[0]!, path.z[0]!, path.y[0]!, 30, near, (q) => q.id === l.edge); const s = Math.max(1, Math.min(e.length - 1, near.s - l.dir * 3)); net.pointAt(l.edge, s, p); const h = Math.hypot(p.tx, p.tz) || 1, w = R.half + (e.elevated ? 0.2 : R.walk + 5), pts: P3[] = []; for (let q = -w; q <= w + 0.01; q += w / 8) { const x = p.x - (p.tz / h) * q, z = p.z + (p.tx / h) * q; pts.push([x, Math.abs(q) <= R.half ? p.y + p.bank * q : e.elevated ? p.y : net.ground(x, z, p.y, hit).y, z]); } walls.push(finish(pts, -1, 0, [0], 0));
  }
  return walls;
}
/** Suaviza las esquinas (Chaikin) y descarta puntos repetidos. */
function finish(q: P3[], node: number, at: number, visits: number[], side: Wall['side']): Wall {
  let v = q.filter((c, i) => !i || Math.hypot(c[0] - q[i - 1]![0], c[2] - q[i - 1]![2]) > 0.05);
  for (let r = 0; r < 2; r++) { const o: P3[] = [v[0]!]; for (let i = 0; i + 1 < v.length; i++) { const a = v[i]!, b = v[i + 1]!, m = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; o.push(m(0.25), m(0.75)); } o.push(v.at(-1)!); v = o; }
  const c = v[Math.floor(v.length / 2)]!; return { node, at, visits, side, pts: v.flat(), x: c[0], z: c[2] };
}
/** ¿Está puesto este muro cuando el jugador va por el punto `index`? Solo cuenta su próximo paso por el cruce. */
export function wallOn(w: Wall, index: number, n: number, closed: boolean): boolean { const last = w.visits.at(-1)!; if (closed && index + n - last < HOLD) return w.at === last; return w.at === (w.visits.find((q) => q > index - HOLD) ?? (closed ? w.visits[0]! : last)); }

/** Muros visibles y sólidos para el jugador; rivales, policía y tráfico los atraviesan. */
export class RaceGates {
  readonly group = new THREE.Group(); readonly plan: Wall[]; private readonly items: { wall: Wall; mesh: THREE.Mesh; body: ReturnType<PhysicsWorld['createGate']>; solid: boolean; reach: number }[] = [];
  constructor(net: RoadNetwork, private readonly path: Path, private readonly physics: PhysicsWorld) {
    this.plan = planWalls(net, path); this.group.name = 'barreras-guía';
    for (const w of this.plan) {
      const q = w.pts, m = q.length / 3, pos: number[] = [], uv: number[] = [], ix: number[] = []; let len = 0, reach = 0;
      for (let k = 0; k < m; k++) { const x = q[k * 3]!, y = q[k * 3 + 1]!, z = q[k * 3 + 2]!; if (k) { len += Math.hypot(x - q[k * 3 - 3]!, z - q[k * 3 - 1]!); const i = k * 2; ix.push(i - 2, i, i - 1, i - 1, i, i + 1); } reach = Math.max(reach, Math.hypot(x - w.x, z - w.z)); pos.push(x, y + 0.05, z, x, y + HEIGHT, z); uv.push(len, 0, len, 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); const mesh = new THREE.Mesh(geo, material(len)); mesh.visible = false; mesh.renderOrder = 6; this.group.add(mesh);
      this.items.push({ wall: w, mesh, body: physics.createGate(straight(q)), solid: false, reach });
    }
  }
  update(index: number, x: number, z: number): void { for (const q of this.items) { const d = Math.hypot(q.wall.x - x, q.wall.z - z) - q.reach, on = wallOn(q.wall, index, this.path.n, this.path.closed), solid = on && d < 160; if (solid !== q.solid) { q.solid = solid; q.body.setEnabled(solid); } q.mesh.visible = on && d < 480; } }
  /** Muros puestos ahora mismo cerca del jugador. */
  get closed(): number { return this.items.reduce((n, q) => n + (q.solid ? 1 : 0), 0); }
  open(): void { for (const q of this.items) { q.solid = false; q.body.setEnabled(false); q.mesh.visible = false; } }
  dispose(): void { for (const q of this.items) { this.physics.remove(q.body); q.mesh.geometry.dispose(); (q.mesh.material as THREE.Material).dispose(); } this.items.length = 0; this.group.removeFromParent(); }
}
/** Une los tramos casi rectos: menos colisiones y sin perder la curva (5 cm). */
export function straight(q: number[]): number[] {
  const out = [q[0]!, q[1]!, q[2]!], m = q.length / 3; let a = 0;
  while (a < m - 1) { let b = a + 1; grow: for (let c = a + 2; c < m; c++) { const dx = q[c * 3]! - q[a * 3]!, dy = q[c * 3 + 1]! - q[a * 3 + 1]!, dz = q[c * 3 + 2]! - q[a * 3 + 2]!, l = Math.hypot(dx, dz) || 1; if (l > 30) break; for (let i = a + 1; i < c; i++) { const ox = q[i * 3]! - q[a * 3]!, oz = q[i * 3 + 2]! - q[a * 3 + 2]!, t = (ox * dx + oz * dz) / (l * l); if (Math.abs(ox * dz - oz * dx) / l > 0.05 || Math.abs(q[i * 3 + 1]! - q[a * 3 + 1]! - dy * t) > 0.4) break grow; } b = c; } out.push(q[b * 3]!, q[b * 3 + 1]!, q[b * 3 + 2]!); a = b; }
  return out;
}
function material(len: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...KEEP_MASK, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // el alfa del destino es una máscara: no se toca
    uniforms: { uTime: G.uTime, uNight: G.uNight, uLen: { value: len } }, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vD = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime, uNight, uLen;
const float H = ${HEIGHT.toFixed(2)};
void main(){
  float a = abs(vU.y - .5) * 2., s = vU.x + a * H * .36, px = max(fwidth(vU.x), .004), far = smoothstep(.5, 1.6, px);
  // Franjas oscuras en forma de flecha, pegadas una tras otra.
  float f = fract(s / 2.1), e = px / 2.1 + .015, dark = mix(smoothstep(0., e, f) * (1. - smoothstep(.5, .5 + e, f)), .5, far);
  // Flechas de neón: solo el contorno, y corren en el sentido de la marcha.
  float q = mod(s - uTime * 5.5, 6.3), d = max(max(-q, q - 1.5), 0.); d = max(max(-q, q - 1.5) * .81, (a - .9) * H * .5); if (q > 3.9) d = max((6.3 - q) * .81, (a - .9) * H * .5);
  float w = max(.055, px * .7), line = 1. - smoothstep(w, w + px + .03, abs(d)), halo = exp(-abs(d) * 5.5) * .34, fill = (1. - smoothstep(-.02, .02, d)) * .16;
  vec3 hot = mix(vec3(1., .62, .12), vec3(1., .2, .035), smoothstep(.1, .95, vU.y));
  float power = mix(5.2, 2.6, uNight), edge = smoothstep(0., 2.5, vU.x) * smoothstep(0., 2.5, uLen - vU.x) * smoothstep(480., 330., vD), foot = smoothstep(0., .04, vU.y) * smoothstep(1., .95, vU.y);
  float cover = (dark * .58 + .05) * foot; vec3 c = vec3(.012, .01, .008) * cover + hot * power * (halo + fill * .5) + mix(hot, vec3(1., .9, .66), .55) * power * 1.25 * line;
  gl_FragColor = vec4(c * edge, clamp(cover + line * .8 + fill * .3, 0., 1.) * edge);
}`,
  });
}
