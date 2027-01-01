import * as THREE from 'three';
import { LAYER } from '@/rendering/globals';
import { CAR_COLORS, toGeometry } from '@/world/props/PropLibrary';
import { CARS, carGeometry } from '@/world/props/propGeometry';
import { Rng, angleDelta, clamp, damp } from '@/shared/random';
import type { DriveSpec } from '@/vehicles/config/specs';
import { PLAIN_FEEL, PLAIN_VOICE } from '@/vehicles/config/character';
import { NO_BOOST, PLAIN_MECH } from '@/vehicles/config/mechanics';
import { VehicleBody, type VehicleShape } from '@/physics/VehicleBody';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import { ROADS, laneOffset } from '@/world/types';
import { newPoint, type RoadNetwork } from '@/world/roads/RoadNetwork';
import { armsOf } from '@/world/roads/junctions';
import type { Leg, RoadGraph } from '@/world/roads/RoadGraph';
import type { RawGeo } from '@/world/streaming/Geo';
import { BREAKER_LIST, PARTS, breakerGeometry, heliGeometry, rotorGeometry, scrapGeometry } from '@/gameplay/police/models';
import { POLICE_CARS, policeShape, type PoliceCars, type PoliceKind } from '@/gameplay/police/PoliceCars';
import type { CarDecals } from '@/rendering/effects/Effects';
import { SCRAPS, SCRAP_CAP } from '@/rendering/effects/Debris';

export type Kind = keyof typeof CARS;
export const civilSpec = (mass: number, power = 110, top = 190): DriveSpec => ({ ...PLAIN_FEEL, mass, power: power * 745.7, idle: 800, maxRpm: 6000, gears: [14, 24, 36, top / 3.6], topSpeed: top / 3.6, grip: 1.1, downforce: 0.2, brake: 1, turn: 1, rough: 1, frontDrive: 0.8, steer: 0.55, spring: 1, damping: 1, travel: 0.17, comHeight: 0.5, nitro: 0, induction: NO_BOOST, mech: PLAIN_MECH, shiftTime: 0.2, torquePeak: 0.6, audio: { ...PLAIN_VOICE, cylinders: 4, bank: '0', idleRpm: 800, maxRpm: 6000, brightness: 0.4 } });
export const civilShape = (k: Kind): VehicleShape => { const c = CARS[k], x = c.w / 2 - 0.12; return { wheels: [[x, c.axF], [-x, c.axF], [x, c.axR], [-x, c.axR]].map(([a, z]) => ({ x: a!, y: c.wheel, z: z!, radius: c.wheel })), half: { x: c.w / 2, y: c.h / 2, z: c.l / 2 }, centerZ: 0, wheelbase: c.axF - c.axR, track: x * 2 }; };
const MASS: Record<Kind, number> = { sedan: 1450, suv: 2000, hatch: 1150, van: 2200, pickup: 2100, truck: 6500 };
/** Auto de tráfico tal como lo manda quien lo simula. */
export interface AgentState { id: number; kind: Kind; color: number; patrol: boolean; hit: boolean; brake: boolean; x: number; y: number; z: number; h: number; v: number }
export interface Agent { id: number; kind: Kind; color: [number, number, number]; leg: Leg; next: Leg; s: number; lane: number; v: number; want: number; braking: number; turn: { p: Float32Array; len: number; t: number } | null; x: number; y: number; z: number; heading: number; pitch: number; body: VehicleBody | null; hit: boolean; hitTime: number; patrol: boolean; honk: number; quat: THREE.Quaternion; pos: THREE.Vector3; prev: THREE.Vector3; prevH: number; /** Lo simula otro jugador: aquí solo se sigue su posición. */ net: AgentState | null }
export const KIND_LIST: readonly Kind[] = ['sedan', 'suv', 'hatch', 'van', 'pickup', 'truck'];
const KINDS: [Kind, number][] = [['sedan', 0.34], ['suv', 0.24], ['hatch', 0.22], ['van', 0.08], ['pickup', 0.08], ['truck', 0.04]];
/** Fase del semáforo: misma fórmula que el shader de señales. */
export const signalGreen = (t: number, node: number, group: number): 'green' | 'yellow' | 'red' => { const k = (((t + ((node * 3.7) % 24) + (group ? 12 : 0)) % 24) + 24) % 24; return k < 10 ? 'green' : k < 12 ? 'yellow' : 'red'; };

/** Grupo semafórico por llegada (arista*2 + 1 si llega por su extremo b): mismo criterio que el mobiliario. */
export function signalGroups(net: RoadNetwork): Map<number, number> { const m = new Map<number, number>(); for (const n of net.nodes) if (n.signal) { const arms = armsOf(net, n.id, null), a0 = arms[0]!.angle; for (const a of arms) m.set(a.edge * 2 + (a.atA ? 0 : 1), Math.round((a.angle - a0) / (Math.PI / 2)) & 1); } return m; }

/** Tráfico con carriles, IDM, semáforos y giros; pasa a dinámica completa al ser golpeado. */
export class TrafficSystem {
  readonly agents: Agent[] = []; private readonly groups: Map<number, number>; readonly group = new THREE.Group(); private readonly meshes = new Map<string, { mesh: THREE.InstancedMesh; inst: THREE.InstancedBufferAttribute; n: number }>(); private readonly rng = new Rng(4471); private nextId = 1000; density = 0.7; enabled = true; private spawnTimer = 0; private readonly byEdge = new Map<number, Agent[]>(); private readonly pt = newPoint(); onHit: ((a: { x: number; z: number; speed: number; patrol: boolean }) => void) | null = null; onHonk: ((x: number, y: number, z: number) => void) | null = null; private readonly m = new THREE.Matrix4(); private readonly one = new THREE.Vector3(1, 1, 1); patrolMax = 2;
  /** Otro jugador cercano lleva el tráfico: no nace nada nuevo aquí. */ follow = false; /** Un auto ajeno fue golpeado (con su velocidad) o retirado. */ onShare: ((id: number, vel: { x: number; z: number } | null) => void) | null = null; private readonly gone = new Map<number, number>();
  constructor(private readonly net: RoadNetwork, private readonly graph: RoadGraph, private readonly physics: PhysicsWorld, material: THREE.Material, /** Modelos de policía; sin ellos se usan los generados. */ private readonly fleet: PoliceCars | null = null) {
    if (fleet) this.group.add(fleet.group);
    this.groups = signalGroups(net);
    const add = (n: string, raw: RawGeo, cap: number): void => { const g = toGeometry(raw), inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('aInst', inst); const mesh = new THREE.InstancedMesh(g, material, cap); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.layers.enable(LAYER.Shadow); mesh.count = 0; mesh.name = `tráfico:${n}`; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); inst.setUsage(THREE.DynamicDrawUsage); this.meshes.set(n, { mesh, inst, n: 0 }); this.group.add(mesh); }; for (const [k] of KINDS) add(k, carGeometry(k, true, false), 70); add('police', carGeometry('sedan', true, true), 70); add('ariete', carGeometry('suv', true, true), 12); add('heli', heliGeometry(), 1); add('rotor', rotorGeometry(), 1); for (const k of BREAKER_LIST) for (const i of PARTS) add(`${k}:${i}`, breakerGeometry(k, i), 6); for (const k of SCRAPS) add(k, scrapGeometry(k), SCRAP_CAP);
  }
  private laneXZ(l: Leg, s: number, lane: number, o: { x: number; y: number; z: number; h: number; p: number }): void { const e = this.net.edges[l.edge]!, off = laneOffset(e.cls, lane), q = this.net.pointAt(l.edge, l.dir > 0 ? s : e.length - s, this.pt), d = l.dir; o.x = q.x - q.tz * d * off; o.z = q.z + q.tx * d * off; o.y = q.y + q.bank * off * d; o.h = Math.atan2(q.tx * d, q.tz * d); o.p = Math.asin(q.ty * d); }
  private range(l: Leg): [number, number] { const e = this.net.edges[l.edge]!; return l.dir > 0 ? [e.trimA, e.length - e.trimB] : [e.trimB, e.length - e.trimA]; }
  private pick(l: Leg): Leg | null { const ex = this.graph.exits(l).filter((x) => Math.abs(this.graph.turn(l, x)) < 2.2 && this.net.edges[x.edge]!.cls !== 'alley'); if (!ex.length) return null; const w = ex.map((x) => (Math.abs(this.graph.turn(l, x)) < 0.4 ? 3 : 1)); let r = this.rng.next() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < ex.length; i++) if ((r -= w[i]!) < 0) return ex[i]!; return ex[0]!; }
  private spawn(px: number, pz: number, visible: (x: number, y: number, z: number) => boolean, min: number, max: number): boolean {
    const a = this.rng.next() * 6.283, d = min + this.rng.next() * (max - min), x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d, near = this.graph.nearestLeg(x, z, this.rng.next() * 6.283, (e) => e.cls !== 'ramp' && e.cls !== 'alley'); if (!near || near.dist > 60) return false; const leg: Leg = { edge: near.edge, dir: near.dir }, e = this.net.edges[leg.edge]!, [s0, s1] = this.range(leg), s = clamp(leg.dir > 0 ? near.s : e.length - near.s, s0 + 6, s1 - 14); if (s1 - s0 < 30) return false; const lane = this.rng.int(0, ROADS[e.cls].lanes - 1), o = { x: 0, y: 0, z: 0, h: 0, p: 0 }; this.laneXZ(leg, s, lane, o); const dd = Math.hypot(o.x - px, o.z - pz); if (dd < min * 0.8 || dd > max * 1.25 || (dd < 190 && visible(o.x, o.y + 1, o.z))) return false; for (const b of this.agents) if (Math.hypot(b.x - o.x, b.z - o.z) < 13) return false; const next = this.pick(leg); if (!next) return false;
    const patrol = this.agents.filter((q) => q.patrol).length < this.patrolMax && this.rng.next() < 0.07; let kind: Kind = 'sedan'; if (!patrol) { let r = this.rng.next(); for (const [k, w] of KINDS) if ((r -= w) < 0) { kind = k; break; } } const lim = ROADS[e.cls].limit; this.agents.push({ id: this.nextId++, kind, color: this.rng.pick(CAR_COLORS), leg, next, s, lane, v: lim * 0.7, want: 0.82 + this.rng.next() * 0.26, braking: 0, turn: null, x: o.x, y: o.y, z: o.z, heading: o.h, pitch: o.p, body: null, hit: false, hitTime: 0, patrol, honk: 0, quat: new THREE.Quaternion(), pos: new THREE.Vector3(o.x, o.y, o.z), prev: new THREE.Vector3(o.x, o.y, o.z), prevH: o.h, net: null }); return true;
  }
  private remove(i: number): void { const a = this.agents[i]!; a.body?.dispose(); this.agents.splice(i, 1); }
  /** Retira la patrulla de tráfico para que la unidad de persecución ocupe su lugar. */
  takePatrol(x: number, z: number, r: number): { x: number; y: number; z: number; heading: number; v: number } | null { let bi = -1, bd = r; this.agents.forEach((a, i) => { if (a.patrol && !a.hit) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; bi = i; } } }); if (bi < 0) return null; const a = this.agents[bi]!, o = { x: a.x, y: a.y, z: a.z, heading: a.heading, v: a.v }; this.take(bi); return o; }
  /** Retira un auto a propósito; si lo lleva otro jugador, se le avisa. */
  private take(i: number): void { const n = this.agents[i]!.net; if (n) { this.gone.set(n.id, performance.now()); this.onShare?.(n.id, null); } this.remove(i); }
  clear(): void { while (this.agents.length) this.remove(this.agents.length - 1); }
  clearAround(x: number, z: number, r: number): void { for (let i = this.agents.length - 1; i >= 0; i--) if (Math.hypot(this.agents[i]!.x - x, this.agents[i]!.z - z) < r) this.take(i); }
  get target(): number { return this.enabled ? Math.round(this.density * 46) : 0; }
  /** Paso fijo de IA (se llama a la frecuencia de física; coste O(n)). */
  step(dt: number, t: number, px: number, pz: number, others: readonly { x: number; z: number; r: number; v: number }[]): void {
    this.byEdge.clear(); for (const a of this.agents) if (!a.hit && !a.turn && !a.net) { const k = a.leg.edge * 2 + (a.leg.dir > 0 ? 0 : 1), l = this.byEdge.get(k); if (l) l.push(a); else this.byEdge.set(k, [a]); }
    const o = { x: 0, y: 0, z: 0, h: 0, p: 0 };
    for (const a of this.agents) {
      a.prev.copy(a.pos); a.prevH = a.heading; const dp = Math.hypot(a.x - px, a.z - pz);
      if (a.hit) { const b = a.body!; a.hitTime += dt; b.input.throttle = 0; b.input.brake = a.hitTime < 0.6 ? 0.25 : 0.8; b.input.steer = 0; b.gear = 1; b.update(dt); a.x = b.pos.x; a.y = b.pos.y; a.z = b.pos.z; a.heading = b.heading; a.v = b.speed; a.braking = 1; continue; }
      if (a.net) { this.shadow(a, a.net, dt); this.embody(a, dp, dt); continue; }
      const e = this.net.edges[a.leg.edge]!, [, s1] = this.range(a.leg), lim = ROADS[e.cls].limit * a.want; let gap = 1e3, dv = 0;
      const lead = (g: number, v: number): void => { if (g < gap) { gap = g; dv = a.v - v; } }; if (!a.turn) { for (const b of this.byEdge.get(a.leg.edge * 2 + (a.leg.dir > 0 ? 0 : 1)) ?? []) if (b !== a && b.lane === a.lane && b.s > a.s) lead(b.s - a.s - 5.2, b.v); if (s1 - a.s < 30) for (const b of this.byEdge.get(a.next.edge * 2 + (a.next.dir > 0 ? 0 : 1)) ?? []) if (b.s < 26) lead(s1 - a.s + b.s + 6, b.v); }
      const fx = Math.sin(a.heading), fz = Math.cos(a.heading); for (const q of others) { const dx = q.x - a.x, dz = q.z - a.z, f = dx * fx + dz * fz, l = dx * fz - dz * fx; if (f > 1 && f < 26 && Math.abs(l) < 1.5 + q.r) { lead(f - 4.6, q.v * 0.8); if (f < 9 && a.v < 2) { a.honk += dt; if (a.honk > 2.2) { a.honk = -5; this.onHonk?.(a.x, a.y + 1, a.z); } } } }
      if (!a.turn) { const nd = this.net.nodes[this.graph.endNode(a.leg)]!; if (nd.signal && nd.kind === 'junction') { const g = this.groups.get(a.leg.edge * 2 + (a.leg.dir > 0 ? 1 : 0)) ?? 0, st = signalGreen(t, nd.id, g), rem = s1 - 5.8 - a.s; if (rem > -1 && (st === 'red' || (st === 'yellow' && rem > a.v * 1.4))) lead(Math.max(0.1, rem), 0); } }
      const turnA = a.turn ? 0 : Math.abs(this.turnCache(a)), vt = a.turn ? Math.min(lim, 8.5 + 6 * Math.max(0, 1 - this.turnCache(a))) : Math.min(lim, Math.sqrt((turnA > 0.35 ? 7 : 14) ** 2 + 2 * 2.2 * Math.max(0, s1 - a.s))); const s0 = 2.2 + Math.max(0, a.v * 1.15 + (a.v * dv) / (2 * Math.sqrt(1.7 * 2.8))), acc = clamp(1.7 * (1 - (a.v / Math.max(vt, 1)) ** 4 - (s0 / Math.max(gap, 0.4)) ** 2), -8.5, 2); a.v = Math.max(0, a.v + acc * dt); a.braking = damp(a.braking, acc < -0.7 ? 1 : 0, 8, dt);
      if (a.turn) { const T = a.turn; T.t += (a.v * dt) / T.len; if (T.t >= 1) { a.leg = a.next; a.s = this.range(a.leg)[0] + 0.01; a.lane = Math.min(a.lane, ROADS[this.net.edges[a.leg.edge]!.cls].lanes - 1); a.turn = null; const nx = this.pick(a.leg); a.next = nx ?? { edge: a.leg.edge, dir: a.leg.dir === 1 ? -1 : 1 }; this.laneXZ(a.leg, a.s, a.lane, o); } else { const p = T.p, u = T.t, w = 1 - u; o.x = w * w * w * p[0]! + 3 * w * w * u * p[2]! + 3 * w * u * u * p[4]! + u * u * u * p[6]!; o.z = w * w * w * p[1]! + 3 * w * w * u * p[3]! + 3 * w * u * u * p[5]! + u * u * u * p[7]!; const dx = 3 * w * w * (p[2]! - p[0]!) + 6 * w * u * (p[4]! - p[2]!) + 3 * u * u * (p[6]! - p[4]!), dz = 3 * w * w * (p[3]! - p[1]!) + 6 * w * u * (p[5]! - p[3]!) + 3 * u * u * (p[7]! - p[5]!); o.h = Math.atan2(dx, dz); o.y = p[8]! + (p[9]! - p[8]!) * u; o.p = 0; } }
      else { a.s += a.v * dt; if (a.s >= s1) { const A = { ...o }, B = { ...o }, ln = Math.min(a.lane, ROADS[this.net.edges[a.next.edge]!.cls].lanes - 1); this.laneXZ(a.leg, s1, a.lane, A); this.laneXZ(a.next, this.range(a.next)[0], ln, B); const d = Math.hypot(B.x - A.x, B.z - A.z); if (d < 1.5) { a.leg = a.next; a.lane = ln; a.s = this.range(a.leg)[0]; a.next = this.pick(a.leg) ?? a.next; } else { const k = d * 0.4; a.turn = { p: Float32Array.of(A.x, A.z, A.x + Math.sin(A.h) * k, A.z + Math.cos(A.h) * k, B.x - Math.sin(B.h) * k, B.z - Math.cos(B.h) * k, B.x, B.z, A.y, B.y), len: d * 1.08, t: 0 }; } Object.assign(o, A); } else this.laneXZ(a.leg, a.s, a.lane, o); }
      a.x = o.x; a.y = o.y; a.z = o.z; a.heading = o.h; a.pitch = damp(a.pitch, o.p, 8, dt);
      this.embody(a, dp, dt);
    }
  }
  /** Sigue al original: avanza con su velocidad y corrige el resto sin tirones. */
  private shadow(a: Agent, n: AgentState, dt: number): void {
    const s = Math.sin(n.h) * n.v * dt, c = Math.cos(n.h) * n.v * dt; n.x += s; n.z += c; a.x += s; a.z += c; a.s += n.v * dt; const k = 1 - Math.exp(-7 * dt), dx = n.x - a.x, dz = n.z - a.z, far = dx * dx + dz * dz > 400; a.x += far ? dx : dx * k; a.y += far ? n.y - a.y : (n.y - a.y) * k; a.z += far ? dz : dz * k; if (far) { a.prev.set(a.x, a.y, a.z); } a.heading += angleDelta(a.heading, n.h) * k; a.v = n.v; a.braking = n.brake ? 1 : 0;
  }
  private embody(a: Agent, dp: number, dt: number): void {
      if (dp < 60 && !a.body) { a.body = new VehicleBody(this.physics, this.net, a.patrol ? policeShape('sedan') : civilShape(a.kind), civilSpec(MASS[a.kind])); a.body.teleport(a.x, a.y, a.z, a.heading, a.v); } else if (dp > 85 && a.body) { a.body.dispose(); a.body = null; }
      if (a.body) { const b = a.body.body, fx = Math.sin(a.heading), fz = Math.cos(a.heading), s = Math.sin(a.heading / 2), c = Math.cos(a.heading / 2); b.setTranslation({ x: a.x, y: a.y, z: a.z }, true); b.setRotation({ x: 0, y: s, z: 0, w: c }, true); b.setLinvel({ x: fx * a.v, y: 9.81 * dt, z: fz * a.v }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); }
  }
  /** Lo que manda otro jugador: crea, corrige y quita sus autos. */
  feed(list: readonly AgentState[]): void {
    const t = performance.now(); for (const [id, at] of this.gone) if (t - at > 2500) this.gone.delete(id); const by = new Map<number, Agent>(); for (const a of this.agents) if (a.net) by.set(a.net.id, a);
    for (const n of list) {
      if (this.gone.has(n.id)) continue; let a = by.get(n.id); by.delete(n.id); if (a) { if (a.hit) continue; a.net = n; }
      else { const l = this.graph.nearestLeg(n.x, n.z, n.h); if (!l) continue; const leg: Leg = { edge: l.edge, dir: l.dir }, p = new THREE.Vector3(n.x, n.y, n.z); a = { id: this.nextId++, kind: n.kind, color: CAR_COLORS[n.color] ?? CAR_COLORS[0]!, leg, next: leg, s: 0, lane: 0, v: n.v, want: 1, braking: 0, turn: null, x: n.x, y: n.y, z: n.z, heading: n.h, pitch: 0, body: null, hit: false, hitTime: 0, patrol: n.patrol, honk: 0, quat: new THREE.Quaternion(), pos: p, prev: p.clone(), prevH: n.h, net: n }; this.agents.push(a); }
      if (n.hit) this.wreck(a, Math.sin(n.h) * n.v, Math.cos(n.h) * n.v); else if (n.patrol) { const l = this.graph.nearestLeg(n.x, n.z, n.h); if (l) a.leg = { edge: l.edge, dir: l.dir }; }
    }
    for (let i = this.agents.length - 1; i >= 0; i--) { const a = this.agents[i]!; if (a.net && !a.hit && by.get(a.net.id) === a) this.remove(i); }
  }
  private wreck(a: Agent, vx: number, vz: number): void {
    a.body ??= new VehicleBody(this.physics, this.net, a.patrol ? policeShape('sedan') : civilShape(a.kind), civilSpec(MASS[a.kind])); a.body.teleport(a.x, a.y, a.z, a.heading, a.v); a.body.body.setLinvel({ x: vx, y: 0.4, z: vz }, true); a.body.read(); a.body.savePrevious(); a.hit = true; a.hitTime = 0;
  }
  /** Otro jugador golpeó (o retiró) uno de los autos que se simulan aquí. */
  struck(id: number, vel: { x: number; z: number } | null): void { const i = this.agents.findIndex((a) => a.id === id && !a.net); if (i < 0) return; if (vel) { if (!this.agents[i]!.hit) this.wreck(this.agents[i]!, clamp(vel.x, -60, 60), clamp(vel.z, -60, 60)); } else this.remove(i); }
  /** Quien los llevaba se alejó o se fue: siguen su camino, ahora simulados aquí. */
  adopt(): void {
    this.follow = false; const o = { x: 0, y: 0, z: 0, h: 0, p: 0 }; for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i]!; if (!a.net) continue; a.net = null; if (a.hit) continue; const l = this.graph.nearestLeg(a.x, a.z, a.heading, (e) => e.cls !== 'alley'), next = l && this.pick({ edge: l.edge, dir: l.dir }); if (!l || !next || l.dist > 14) { this.remove(i); continue; }
      const e = this.net.edges[l.edge]!, leg: Leg = { edge: l.edge, dir: l.dir }, [s0, s1] = this.range(leg); if (s1 - s0 < 12) { this.remove(i); continue; } a.leg = leg; a.next = next; a.turn = null; a.s = clamp(leg.dir > 0 ? l.s : e.length - l.s, s0 + 0.1, s1 - 0.1); let best = 1e9; for (let k = 0; k < ROADS[e.cls].lanes; k++) { this.laneXZ(leg, a.s, k, o); const d = Math.hypot(o.x - a.x, o.z - a.z); if (d < best) { best = d; a.lane = k; } }
    }
  }
  private turnCache(a: Agent): number { return this.net.nodes[this.graph.endNode(a.leg)]!.kind === 'merge' ? 0 : Math.abs(this.graph.turn(a.leg, a.next)); }
  /** Tras el paso físico: convierte en restos a los golpeados. */
  contact(handle: number, force: number): boolean { for (const a of this.agents) if (a.body?.body.handle === handle) { if (!a.hit && force > 14000) { a.hit = true; a.hitTime = 0; a.body.read(); a.body.savePrevious(); if (a.net) this.onShare?.(a.net.id, a.body.vel); this.onHit?.({ x: a.x, z: a.z, speed: a.v, patrol: a.patrol }); } return true; } return false; }
  manage(dt: number, px: number, pz: number, visible: (x: number, y: number, z: number) => boolean): void {
    for (let i = this.agents.length - 1; i >= 0; i--) { const a = this.agents[i]!, d = Math.hypot(a.x - px, a.z - pz); if (a.net && !a.hit) continue; if ((this.follow && !a.hit && (d > 130 || !visible(a.x, a.y + 1, a.z))) || d > 400 || (a.hit && a.hitTime > 14 && !visible(a.x, a.y + 1, a.z)) || (this.agents.length > this.target + 2 && d > 120 && !visible(a.x, a.y + 1, a.z))) this.remove(i); } if ((this.spawnTimer -= dt) > 0) return; this.spawnTimer = 0.12; if (this.follow) return; for (let k = 0; k < 5 && this.agents.length < this.target; k++) this.spawn(px, pz, visible, 90, 340);
  }
  sync(alpha: number, decals: CarDecals, night: number, cam: THREE.Vector3): void {
    this.fleet?.begin(); for (const m of this.meshes.values()) m.n = 0; for (const a of this.agents) { if (a.hit) { const b = a.body!; a.pos.set(b.prevPos.x + (b.pos.x - b.prevPos.x) * alpha, b.prevPos.y + (b.pos.y - b.prevPos.y) * alpha, b.prevPos.z + (b.pos.z - b.prevPos.z) * alpha); a.quat.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); } else { a.pos.set(a.x, a.y, a.z); EUL.set(-a.pitch, a.heading, 0, 'YXZ'); a.quat.setFromEuler(EUL); } const at = a.hit ? a.pos : V.copy(a.prev).lerp(a.pos, alpha), st = a.hit ? 1 : a.braking > 0.5 ? 1 : 0; if (a.patrol) this.police('sedan', at, a.quat, a.hit ? a.body!.wheels[0]!.spin : a.s / POLICE_CARS.sedan.wheel, 0, st, 0, decals, night, cam); else this.draw(a.kind, at, a.quat, a.color, st, decals, a.kind, night, cam); }
  }
  /** Cierra los búferes; la policía añade sus unidades antes. */
  flush(): void { this.fleet?.end(); for (const m of this.meshes.values()) { m.mesh.count = m.n; m.mesh.visible = m.n > 0; if (m.n) { m.mesh.instanceMatrix.needsUpdate = true; m.inst.needsUpdate = true; } } }
  /** Dibuja una pieza suelta con el material del mobiliario. */
  put(mesh: string, p: THREE.Vector3, q: THREE.Quaternion): void { const m = this.meshes.get(mesh)!; if (m.n >= m.mesh.instanceMatrix.count) return; this.m.compose(p, q, this.one); m.mesh.setMatrixAt(m.n, this.m); m.inst.setXYZW(m.n++, 1, 1, 1, 0); }
  police(k: PoliceKind, p: THREE.Vector3, q: THREE.Quaternion, spin: number, steer: number, state: number, phase: number, decals: CarDecals, night: number, cam: THREE.Vector3, damage = 0): void { if (this.fleet) { this.fleet.put(k, p, q, spin, steer, state, phase, cam, damage); if (damage >= 1) { if (p.distanceTo(cam) < 90) decals.blob(p, q, POLICE_CARS[k].w, POLICE_CARS[k].l, p.y); } else this.lamps(p, q, state, decals, POLICE_CARS[k], night, cam); } else this.draw(k === 'suv' ? 'ariete' : 'police', p, q, [1, 1, 1], state, decals, k, night, cam); }
  draw(mesh: string, p: THREE.Vector3, q: THREE.Quaternion, c: readonly number[], state: number, decals: CarDecals, k: Kind, night: number, cam: THREE.Vector3): void {
    const m = this.meshes.get(mesh)!; if (m.n >= m.mesh.instanceMatrix.count) return; this.m.compose(p, q, this.one); m.mesh.setMatrixAt(m.n, this.m); m.inst.setXYZW(m.n++, c[0]!, c[1]!, c[2]!, state); this.lamps(p, q, state, decals, CARS[k], night, cam); }
  /** Sombra de contacto y brillo de faros y luces traseras. */
  private lamps(p: THREE.Vector3, q: THREE.Quaternion, state: number, decals: CarDecals, s: { w: number; l: number; hood: number; deck: number }, night: number, cam: THREE.Vector3): void {
    const d = p.distanceTo(cam); if (d < 90) decals.blob(p, q, s.w, s.l, p.y); if (night > 0.2 && d > 5 && d < 420) for (const x of [-1, 1]) { V2.set(x * s.w * 0.34, s.hood * 0.74, s.l / 2 + 0.02).applyQuaternion(q).add(p); F.set(0, 0, 1).applyQuaternion(q); const f = F.x * (cam.x - V2.x) + F.z * (cam.z - V2.z), fr = f / Math.max(d, 1); if (fr > 0.05) decals.glow(V2.x, V2.y, V2.z, 1.5 * fr * night, 1.4 * fr * night, 1.2 * fr * night, 0.55); else { V2.set(x * s.w * 0.35, s.deck * 0.78, -s.l / 2 - 0.02).applyQuaternion(q).add(p); const b = state === 1 ? 1.4 : 0.45; if (-fr > 0.05) decals.glow(V2.x, V2.y, V2.z, b * -fr, 0.05 * b, 0.02 * b, 0.32); } }
  }
  dispose(): void { this.clear(); this.fleet?.dispose(); for (const m of this.meshes.values()) { m.mesh.geometry.dispose(); m.mesh.dispose(); } this.group.removeFromParent(); }
}
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), F = new THREE.Vector3(), EUL = new THREE.Euler();
