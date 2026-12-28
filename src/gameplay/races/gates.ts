import * as THREE from 'three';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import { G } from '@/rendering/globals';
import { armsOf } from '@/world/roads/junctions';
import type { Path } from '@/world/roads/RoadGraph';
import { inPoly, newHit, newPoint, type RoadNetwork } from '@/world/roads/RoadNetwork';
import { ROADS } from '@/world/types';

/** Paso de la ruta por un cruce: índice en la trazada, bocas que usa y hacia dónde sale. */
interface Visit { at: number; used: Set<number>; ox: number; oz: number }
/** Barrera en la boca de una calle ajena a la ruta. `l0..l1`: tramo lateral que cubre (m, + = derecha del sentido a→b). */
export interface Gate { node: number; edge: number; x: number; y: number; z: number; a: number; l0: number; l1: number; rx: number; rz: number; /** Por cada paso por el cruce: 0 = abierta; ±1 = cerrada, flechas hacia ±derecha. */ visits: { at: number; dir: number }[] }
const mouth = (edge: number, atA: boolean): number => edge * 2 + (atA ? 0 : 1);

/** Calcula qué bocas cerrar en cada cruce de la ruta. Función pura: se prueba sin motor gráfico. */
export function planGates(net: RoadNetwork, path: Path): { gates: Gate[]; skipped: number } {
  const L = path.legs, by = new Map<number, Visit[]>(), end = (i: number): number => (L[i]!.dir > 0 ? net.edges[L[i]!.edge]!.b : net.edges[L[i]!.edge]!.a), start = (i: number): number => (L[i]!.dir > 0 ? net.edges[L[i]!.edge]!.a : net.edges[L[i]!.edge]!.b); let from = 0, skipped = 0;
  const add = (node: number, at: number, used: number[], out: number): void => { const arm = armsOf(net, node, null).find((a) => mouth(a.edge, a.atA) === out); (by.get(node) ?? by.set(node, []).get(node)!).push({ at, used: new Set(used), ox: arm?.ux ?? 0, oz: arm?.uz ?? 0 }); };
  if (!path.closed) { const o = mouth(L[0]!.edge, L[0]!.dir > 0); add(start(0), 0, [o], o); }
  for (let i = 0; i < L.length - (path.closed ? 0 : 1); i++) {
    const node = end(i), n = net.nodes[node]!, next = L[(i + 1) % L.length]!, out = mouth(next.edge, next.dir > 0); let best = 1e9, at = from;
    for (let k = from; k < path.n; k++) { const d = Math.hypot(path.x[k]! - n.x, path.z[k]! - n.z); if (d < best) { best = d; at = k; } else if (best < 45 && d > best + 40) break; }
    if (path.closed && i === L.length - 1) { const d = Math.hypot(path.x[0]! - n.x, path.z[0]! - n.z); if (d < best) at = path.n - 1; }
    from = at; add(node, at, [mouth(L[i]!.edge, L[i]!.dir < 0), out], out);
  }
  const gates: Gate[] = [], p = newPoint(), near = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 };
  for (const [node, visits] of by) {
    const route = new Set(visits.flatMap((v) => [...v.used]));
    for (const arm of armsOf(net, node, null)) {
      const id = mouth(arm.edge, arm.atA); if (visits.every((v) => v.used.has(id))) continue;
      const e = net.edges[arm.edge]!, R = ROADS[e.cls], w = R.half + (e.elevated ? 0.3 : R.walk), trim = arm.atA ? e.trimA : e.trimB, max = Math.min(e.length * 0.5, trim + 95), N = 24, edges = new Set([...route].filter((q) => q !== id).map((q) => q >> 1)); edges.delete(arm.edge); let done = false;
      for (let s = Math.min(trim + 3, max); s <= max && !done; s += 2) {
        net.pointAt(arm.edge, arm.atA ? s : e.length - s, p); const h = Math.hypot(p.tx, p.tz), rx = -p.tz / h, rz = p.tx / h; let a = -1, b = -2, run = -1; // tramo libre más largo
        for (let k = 0; k <= N + 1; k++) { const l = -w + (2 * w * k) / N, x = p.x + rx * l, z = p.z + rz * l, free = k <= N && !inPoly(net.nodes[node]!.poly, x, z) && !(net.nearest(x, z, p.y, 34, near, (q) => edges.has(q.id)) && near.dist < ROADS[net.edges[near.edge]!.cls].half + 0.6); if (free) { if (run < 0) run = k; } else if (run >= 0) { if (k - 1 - run > b - a) { a = run; b = k - 1; } run = -1; } }
        if ((b - a) / N < 0.55) continue; done = true;
        gates.push({ node, edge: arm.edge, x: p.x, y: p.y, z: p.z, a: Math.atan2(p.tx, p.tz), l0: -w + (2 * w * a) / N, l1: -w + (2 * w * b) / N, rx, rz, visits: visits.map((v) => ({ at: v.at, dir: v.used.has(id) ? 0 : v.ox * rx + v.oz * rz >= 0 ? 1 : -1 })) });
      }
      if (!done) skipped++;
    }
  }
  return { gates, skipped };
}
/** Pasos de trazada (7 m) que se espera tras cruzar antes de preparar el cruce para la siguiente pasada. */
const HOLD = 7;
/** Estado de la barrera según el próximo paso del jugador por ese cruce. */
export function gateState(g: Gate, index: number, n: number, closed: boolean): number { const last = g.visits.at(-1)!; if (closed && index + n - last.at < HOLD) return last.dir; const v = g.visits.find((q) => q.at > index - HOLD) ?? (closed ? g.visits[0]! : g.visits.at(-1)!); return v.dir; }

const HEIGHT = 2.7;
/** Barreras visibles y sólidas para el jugador; rivales, policía y tráfico las atraviesan. */
export class RaceGates {
  readonly group = new THREE.Group(); readonly plan: Gate[]; private readonly items: { gate: Gate; mesh: THREE.Mesh; dir: { value: number }; body: ReturnType<PhysicsWorld['createGate']>; on: boolean }[] = [];
  constructor(net: RoadNetwork, private readonly path: Path, private readonly physics: PhysicsWorld) {
    this.plan = planGates(net, path).gates; this.group.name = 'barreras-guía'; const hit = newHit();
    for (const g of this.plan) {
      const n = Math.max(2, Math.ceil((g.l1 - g.l0) / 1.5)), pos: number[] = [], uv: number[] = [], ix: number[] = []; let lo = 1e9, hi = -1e9;
      for (let k = 0; k <= n; k++) { const l = g.l0 + ((g.l1 - g.l0) * k) / n, x = g.x + g.rx * l, z = g.z + g.rz * l, y = net.ground(x, z, g.y, hit).y; lo = Math.min(lo, y); hi = Math.max(hi, y); pos.push(x, y + 0.05, z, x, y + HEIGHT, z); uv.push(l - g.l0, 0, l - g.l0, 1); if (k) { const q = k * 2; ix.push(q - 2, q, q - 1, q - 1, q, q + 1); } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); const dir = { value: 1 }, mesh = new THREE.Mesh(geo, material(dir, g.l1 - g.l0)); mesh.visible = false; mesh.renderOrder = 6; this.group.add(mesh);
      const m = (g.l0 + g.l1) / 2, body = physics.createGate(g.x + g.rx * m, (lo + hi) / 2 + 2, g.z + g.rz * m, (g.l1 - g.l0) / 2, 3 + (hi - lo) / 2, 0.15, g.a); this.items.push({ gate: g, mesh, dir, body, on: false });
    }
  }
  update(index: number, x: number, z: number): void { for (const q of this.items) { const d = gateState(q.gate, index, this.path.n, this.path.closed), on = d !== 0; if (on !== q.on) { q.on = on; q.body.setEnabled(on); } if (on) q.dir.value = d; q.mesh.visible = on && Math.hypot(q.gate.x - x, q.gate.z - z) < 520; } }
  open(): void { for (const q of this.items) { q.on = false; q.body.setEnabled(false); q.mesh.visible = false; } }
  get closed(): number { return this.items.filter((q) => q.on).length; }
  dispose(): void { for (const q of this.items) { this.physics.remove(q.body); q.mesh.geometry.dispose(); (q.mesh.material as THREE.Material).dispose(); } this.items.length = 0; this.group.removeFromParent(); }
}
function material(dir: { value: number }, width: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // el alfa del destino es una máscara: no se toca
    uniforms: { uTime: G.uTime, uNight: G.uNight, uDir: dir, uW: { value: width } }, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vD = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime, uNight, uDir, uW;
void main(){
  float y = (vU.y - .5) * 2., aa = max(fwidth(vU.x), .01), q = fract((vU.x * uDir - uTime * 2.2) / 2.4 + abs(y) * .36), w = aa / 2.4;
  float arrow = smoothstep(0., w * 2., q) * (1. - smoothstep(.42, .42 + w * 2., q)) * (1. - smoothstep(.62, .68, abs(y)));
  float rail = smoothstep(.86, .9, abs(y)) + (1. - smoothstep(.06, .06 + aa, min(vU.x, uW - vU.x)));
  float glow = min(1., arrow + rail), pulse = .85 + .15 * sin(uTime * 5.), fade = smoothstep(520., 380., vD);
  vec3 c = mix(vec3(1., .13, .02), vec3(1., .5, .06), arrow) * mix(3.2, 1.9, uNight) * pulse;
  float a = mix(.3, .92, glow) * fade; gl_FragColor = vec4(mix(vec3(.16, .018, .004), c, glow) * a, a);
}`,
  });
}
