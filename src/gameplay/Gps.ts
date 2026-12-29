import { KEEP_MASK } from '@/rendering/effects/mask';
import * as THREE from 'three';
import { G } from '@/rendering/globals';
import type { GpsHud, GpsTurn } from '@/shared/contracts';
import { clamp } from '@/shared/random';
import { newPoint } from '@/world/roads/RoadNetwork';
import { advance, type Leg, type Path, type RoadGraph } from '@/world/roads/RoadGraph';

const GLOW = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...KEEP_MASK, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const MARKS = 26, GAP = 8, /** Un cruce cuenta como maniobra desde este ángulo (rad). */ BEND = 0.42;
/** Maniobra según el giro (positivo = derecha). */
export function turnKind(a: number): GpsTurn { const s = a > 0 ? 'right' : 'left', m = Math.abs(a); return m < BEND ? 'straight' : m < 0.9 ? `slight-${s}` : m > 2.2 ? `sharp-${s}` : s; }
export interface Step { at: number; turn: GpsTurn; street: string }
/** Maniobras de una ruta: los cruces donde hay que elegir, con los metros desde la salida. */
export function maneuvers(graph: RoadGraph, legs: Leg[], first: number): Step[] {
  const out: Step[] = []; let at = first; for (let i = 0; i + 1 < legs.length; i++) { const a = legs[i]!, b = legs[i + 1]!, turn = turnKind(graph.turn(a, b)); if (turn !== 'straight' && graph.exits(a).length > 1) out.push({ at, turn, street: graph.net.edges[b.edge]!.name }); at += graph.net.edges[b.edge]!.length; } return out;
}

/** GPS: calcula la ruta al destino, da la próxima maniobra y pinta la guía sobre la calle. */
export class Gps {
  readonly group = new THREE.Group(); readonly hud: GpsHud = { turn: 'straight', dist: 0, street: '', total: 0 }; target: { x: number; y: number; z: number } | null = null; route: Float32Array | null = null;
  private path: Path | null = null; private steps: Step[] = []; private length = 0; private index = 0; private wait = 0; private readonly marks: THREE.InstancedMesh; private readonly beacon: THREE.Mesh; private readonly fade = new THREE.InstancedBufferAttribute(new Float32Array(MARKS), 1);
  constructor(private readonly graph: RoadGraph) {
    const s = new THREE.Shape(); s.moveTo(-1.5, -1.7); s.lineTo(0, 0.5); s.lineTo(1.5, -1.7); s.lineTo(1.5, -0.1); s.lineTo(0, 2.1); s.lineTo(-1.5, -0.1); s.closePath(); const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2); g.setAttribute('aFade', this.fade);
    this.marks = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ ...GLOW, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uNight: G.uNight }, vertexShader: 'attribute float aFade; varying float vF; void main(){ vF = aFade; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vF; uniform float uNight; void main(){ gl_FragColor = vec4(vec3(.12, .62, 1.) * vF * mix(4.4, 2.2, uNight), vF * .95); }' }), MARKS); this.marks.frustumCulled = false; this.marks.renderOrder = 6;
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 60, 28, 1, true).translate(0, 30, 0), new THREE.ShaderMaterial({ ...GLOW, uniforms: { uTime: G.uTime }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; uniform float uTime; void main(){ float a = pow(1. - vU.y, 3.5) * (.35 + .35 * smoothstep(.6, 1., fract(vU.y * 10. - uTime * .8))) + smoothstep(.012, 0., vU.y); gl_FragColor = vec4(vec3(.16, .66, 1.) * a * 1.5, a * .3); }' })); this.beacon.renderOrder = 6; this.group.add(this.marks, this.beacon); this.group.visible = false;
  }
  /** Fija el destino; si hay una calle cerca, lo lleva a ella. */
  set(x: number, z: number): { x: number; z: number } { const q = this.graph.nearestLeg(x, z, null) ?? this.closest(x, z), p = q && this.graph.net.pointAt(q.edge, q.s, newPoint()); this.target = p ? { x: p.x, y: p.y, z: p.z } : { x, y: 0, z }; this.beacon.position.set(this.target.x, this.target.y, this.target.z); this.wait = 0; this.path = this.route = null; return this.target; }
  /** Calle más cercana a cualquier distancia, para clics en el campo o en el agua. */
  private closest(x: number, z: number): { edge: number; s: number } | null { let b = Infinity, o: { edge: number; s: number } | null = null; for (const e of this.graph.net.edges) { const p = this.graph.net.points(e.id); for (let k = 0; k < p.length; k += 12) { const d = (p[k]! - x) ** 2 + (p[k + 2]! - z) ** 2; if (d < b) { b = d; o = { edge: e.id, s: (k / 4) * e.step }; } } } return o; }
  clear(): void { this.target = this.path = this.route = null; this.steps = []; this.group.visible = false; }
  private plan(p: { x: number; y: number; z: number }, heading: number): void {
    const t = this.target!, a = this.graph.nearestLeg(p.x, p.z, heading, undefined, p.y), b = this.graph.nearestLeg(t.x, t.z, null, undefined, t.y); let legs = a && b && this.graph.route({ edge: a.edge, dir: a.dir }, b.edge); if (!a || !b) return;
    if (legs?.length === 1 && (b.s - a.s) * a.dir < 0) legs = null; // el destino quedó atrás en la misma calle
    if (!legs) { this.path = this.route = null; this.steps = []; return; }
    const e = this.graph.net.edges[a.edge]!, q = (this.path = this.graph.buildPath(legs, false, { race: false, step: 6, s0: a.s, s1: b.s })), o = (this.route = new Float32Array(q.n * 2)); for (let i = 0; i < q.n; i++) { o[i * 2] = q.x[i]!; o[i * 2 + 1] = q.z[i]!; } this.length = q.length; this.index = 0; this.steps = maneuvers(this.graph, legs, a.dir > 0 ? e.length - a.s : a.s);
  }
  /** Sigue sobre la ruta y en su sentido: no se recalcula (en los cruces, la calle más cercana es ambigua). */
  private follows(p: { x: number; z: number }, heading: number): boolean { const P = this.path; if (!P) return false; const i = Math.min(P.n - 1, Math.round((this.index = advance(P, p.x, p.z, this.index, 4, 14)))); return Math.hypot(P.x[i]! - p.x, P.z[i]! - p.z) < 17 && Math.sin(heading) * P.tx[i]! + Math.cos(heading) * P.tz[i]! > -0.35; }
  /** Devuelve true al llegar. */
  update(dt: number, p: { x: number; y: number; z: number }, heading: number): boolean {
    const t = this.target; if (!t) return false; const far = Math.hypot(t.x - p.x, t.z - p.z); if (far < 24) return true;
    if ((this.wait -= dt) < 0) { this.wait = 0.5; if (!this.follows(p, heading)) this.plan(p, heading); }
    const P = this.path, h = this.hud; this.group.visible = true; this.marks.visible = !!P; if (!P) { h.turn = 'back'; h.dist = h.total = far; h.street = ''; return false; }
    this.index = advance(P, p.x, p.z, this.index, 4, 14); const done = this.index * P.step, next = this.steps.find((s) => s.at > done + 6); h.total = Math.max(far, this.length - done); h.turn = next?.turn ?? (h.total < 160 ? 'arrive' : 'straight'); h.dist = next ? next.at - done : h.total; h.street = next?.street ?? '';
    const M = this.marks.instanceMatrix.array as Float32Array, start = Math.ceil((done + 9) / GAP) * GAP;
    for (let k = 0; k < MARKS; k++) {
      const d = start + k * GAP, f = d / P.step, i = Math.min(P.n - 2, Math.floor(f)), u = clamp(f - i, 0, 1), x = P.x[i]! + (P.x[i + 1]! - P.x[i]!) * u, y = P.y[i]! + (P.y[i + 1]! - P.y[i]!) * u, z = P.z[i]! + (P.z[i + 1]! - P.z[i]!) * u, dx = P.x[i + 1]! - P.x[i]!, dy = P.y[i + 1]! - P.y[i]!, dz = P.z[i + 1]! - P.z[i]!, l = Math.hypot(dx, dy, dz) || 1, w = Math.hypot(dx, dz) || 1, o = k * 16;
      // Base: derecha, arriba y avance de la calle; así acompaña las pendientes.
      M[o] = -dz / w; M[o + 1] = 0; M[o + 2] = dx / w; M[o + 4] = (-dx * dy) / (w * l); M[o + 5] = w / l; M[o + 6] = (-dz * dy) / (w * l); M[o + 8] = dx / l; M[o + 9] = dy / l; M[o + 10] = dz / l; M[o + 12] = x; M[o + 13] = y + 0.09; M[o + 14] = z; M[o + 15] = 1;
      const ahead = d - done; this.fade.array[k] = d > this.length - 4 ? 0 : clamp((ahead - 7) / 10, 0, 1) * clamp((MARKS * GAP - ahead) / 90, 0, 1);
    }
    this.marks.instanceMatrix.needsUpdate = this.fade.needsUpdate = true; return false;
  }
  hide(): void { this.group.visible = false; }
}
