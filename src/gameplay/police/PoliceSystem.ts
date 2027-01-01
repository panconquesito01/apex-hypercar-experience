import * as THREE from 'three';
import type { PursuitHud, PursuitReport } from '@/shared/contracts';
import { angleDelta, clamp, smoothstep } from '@/shared/random';
import { VehicleBody } from '@/physics/VehicleBody';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import type { TrafficSystem } from '@/gameplay/traffic/TrafficSystem';
import { POLICE_CARS, policeShape, type PoliceKind } from './PoliceCars';
import type { RoadNetwork } from '@/world/roads/RoadNetwork';
import type { RoadGraph } from '@/world/roads/RoadGraph';
import { PathDriver, type Obstacle } from '@/ai/PathDriver';
import type { CarDecals } from '@/rendering/effects/Effects';
import { ROADS } from '@/world/types';
import { Surface } from '@/world/roads/RoadNetwork';
import type { DriveSpec } from '@/vehicles/config/specs';
import type { Lot } from '@/world/types';
import { Breakers } from './Breakers';
import { PLAIN_FEEL, PLAIN_VOICE } from '@/vehicles/config/character';
import { NO_BOOST, PLAIN_MECH } from '@/vehicles/config/mechanics';
import type { RadioKey } from './radioLines';

export type UnitState = 'PATROL' | 'CHASE' | 'INTERCEPT' | 'BLOCK' | 'SEARCH' | 'RAM' | 'DISABLED';
export interface Unit { id: number; body: VehicleBody; driver: PathDriver | null; state: UnitState; role: number; health: number; repath: number; see: boolean; far: number; pos: THREE.Vector3; quat: THREE.Quaternion; stuck: number; rev: number; hitCool: number; /** Camioneta embestidora. */ heavy: boolean; touched: boolean; /** Punto que revisa mientras busca. */ goal: { x: number; z: number } | null; /** Momento del último empujón del jugador. */ pushed: number; /** Segundos desde que quedó destruida; -1 si sigue entera. */ wreck: number }
/** Por nivel: unidades en la calle, potencia, segundos entre bloqueos, duración del enfriamiento, segundos que tardan los refuerzos, embestidores por oleada y lo que cuesta cada patrulla. */
export const LEVELS = [
  { units: 0, power: 0, block: 0, evade: 10, bounty: 0, backup: 0, rams: 0, cost: 0 },
  { units: 2, power: 0.62, block: 0, evade: 12, bounty: 0, backup: 25, rams: 0, cost: 2000 },
  { units: 3, power: 0.74, block: 34, evade: 18, bounty: 2500, backup: 45, rams: 0, cost: 3500 },
  { units: 4, power: 0.86, block: 26, evade: 26, bounty: 7000, backup: 40, rams: 1, cost: 6000 },
  { units: 5, power: 0.96, block: 20, evade: 36, bounty: 15000, backup: 35, rams: 2, cost: 9500 },
  { units: 7, power: 1.08, block: 15, evade: 48, bounty: 30000, backup: 30, rams: 2, cost: 15000 },
] as const;
export type Fault = 'speed' | 'speed2' | 'reckless' | 'property' | 'ramming' | 'offroad' | 'hitrun' | 'resist';
export const FAULTS: Record<Fault, string> = { speed: 'Exceso de velocidad', speed2: 'Exceso grave de velocidad', reckless: 'Conducción temeraria', property: 'Daños a la propiedad', ramming: 'Embestir a la policía', offroad: 'Conducir fuera de la vía', hitrun: 'Choque y fuga', resist: 'Resistencia al arresto' };
/** Escondite: un estacionamiento apartado donde el enfriamiento corre más rápido. */
export interface Hideout { x: number; y: number; z: number; a: number; hw: number; hd: number }
export const HIDE_RATE = 3.5;
/** Estacionamientos repartidos por la ciudad, sin amontonarse. */
export function hideouts(lots: readonly Lot[]): Hideout[] { const o: Hideout[] = []; for (const l of lots) if (l.kind === 'parking' && l.w > 18 && l.d > 18 && !o.some((h) => Math.hypot(h.x - l.x, h.z - l.z) < 260)) o.push({ x: l.x, y: l.y, z: l.z, a: l.a, hw: l.w / 2, hd: l.d / 2 }); return o; }
export const insideHideout = (h: Hideout, x: number, z: number): boolean => { const dx = x - h.x, dz = z - h.z, c = Math.cos(h.a), s = Math.sin(h.a); return Math.abs(dx * c - dz * s) < h.hw && Math.abs(dx * s + dz * c) < h.hd; };
/** La policía manda patrullas acordes al auto que persigue: imposibles de dejar atrás solo por acelerar, pero alcanzables para uno lento. */
const fit = { top: 102, power: 1 };
const ram = (k: number): DriveSpec => ({ ...spec(0.8 + k * 0.4), mass: 2500 + 1100 * k, comHeight: 0.5, travel: 0.2 });
const spec = (k: number): DriveSpec => ({ ...PLAIN_FEEL, mass: 1750, power: 720 * 745.7 * k * fit.power, idle: 850, maxRpm: 7000, gears: [22, 36, 52, 70, 92, 104], topSpeed: Math.min(82 + 20 * k, fit.top * (0.94 + 0.16 * k)), grip: 1.45 + 0.1 * k, downforce: 1.8, brake: 1.4, turn: 1.25, rough: 1, frontDrive: 0.4, steer: 0.6, spring: 1.1, damping: 1.1, travel: 0.15, comHeight: 0.42, nitro: 0, induction: NO_BOOST, mech: PLAIN_MECH, shiftTime: 0.12, torquePeak: 0.6, audio: { ...PLAIN_VOICE, idleRpm: 850, maxRpm: 7000, turbo: 0.3 } });
export const levelFor = (bounty: number, min: number): number => { let l = min; for (let i = 1; i <= 5; i++) if (bounty >= LEVELS[i]!.bounty) l = Math.max(l, i); return Math.min(5, l); };

/** Segundos que sigue en la calle una patrulla destruida; en el último tramo se desvanece. */
export const WRECK_LIFE = 8, WRECK_FADE = 1.2;
/** Golpe mínimo (m/s de cambio de velocidad) que daña a una patrulla y vida que quita: tres o cuatro choques fuertes la destruyen. */
export const HURT_MIN = 2;
export const hurtFor = (v: number, level: number): number => clamp((v - 1.2) / 15, 0, 0.6) / (1 + 0.1 * (Math.max(1, level) - 1));
const clean = (): PursuitHud => ({ level: 0, state: 'none', evade: 0, bust: 0, units: 0, duration: 0, bounty: 0, backup: 0, taken: 0, evaded: 0, cost: 0, infractions: 0, hidden: false, heat: 0 });
type Seen = (x: number, y: number, z: number) => boolean;

/** Persecuciones de cinco niveles: oleadas y refuerzos, intercepción, bloqueos, embestidores, helicóptero, enfriamiento con escondites y captura. */
export class PoliceSystem {
  readonly hud: PursuitHud = clean(); readonly units: Unit[] = []; enabled = true; /** Nivel con el que arranca toda persecución de este auto: su alerta acumulada. */ base = 1; easy = 1; /** Golpes más duros durante la cámara lenta. */ heavy = false;
  readonly spikeMesh: THREE.InstancedMesh; readonly breakers: Breakers; readonly hideouts: Hideout[]; aiMs = 0; spiked = 0;
  readonly heli = { on: false, x: 0, y: 0, z: 0, h: 0, t: 0, spin: 0, vx: 0, vz: 0 };
  onBust: ((r: PursuitReport) => void) | null = null; onEscape: ((r: PursuitReport) => void) | null = null; onLevel: ((l: number) => void) | null = null; onSpike: (() => void) | null = null; onFault: ((f: Fault) => void) | null = null; onNews: ((title: string, detail?: string, good?: boolean) => void) | null = null; /** Una patrulla acaba de quedar destruida. */ onWreck: ((u: Unit) => void) | null = null; /** Algo de lo que la policía hablaría por radio. */ onRadio: ((k: RadioKey) => void) | null = null;
  private nextId = 5000; private spawnT = 0; private blockT = 12; private ramT = 0; private unseen = 0; private lastX = 0; private lastZ = 0; private minLevel = 0; /** Nadie puede escapar de una patrulla que aún no lo ha visto. */ private contactMade = false; private sight = 0; private cool = 0; private pool = 0;
  private readonly spikes: { x: number; z: number; tx: number; tz: number; half: number; ttl: number; hit: boolean }[] = []; readonly walls: { x: number; z: number; tx: number; tz: number; half: number; spikes: number; ttl: number }[] = []; private readonly faults = new Set<Fault>(); private readonly tally = { paint: 0, blocks: 0, spikes: 0, breakers: 0 };
  constructor(private readonly net: RoadNetwork, private readonly graph: RoadGraph, private readonly physics: PhysicsWorld, private readonly traffic: TrafficSystem) { this.spikeMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 0.12, 4), new THREE.MeshStandardMaterial({ color: 0x9a9c9f, metalness: 0.9, roughness: 0.35 }), 160); this.spikeMesh.count = 0; this.spikeMesh.frustumCulled = false; this.breakers = new Breakers(net, physics); this.hideouts = hideouts(net.world.lots); }
  /** Ajusta la flota al auto perseguido. */
  match(d: DriveSpec): void { fit.top = d.topSpeed; fit.power = clamp(d.power / 745.7 / d.mass / 0.36, 0.38, 1); }
  get active(): boolean { return this.hud.state === 'pursuit' || this.hud.state === 'searching'; }
  start(level: number, x: number, z: number): void {
    if (!this.enabled || this.active) return; const l = clamp(Math.max(level, Math.floor(this.base)), 1, 5); Object.assign(this.hud, clean(), { level: l, state: 'pursuit', bounty: LEVELS[l]!.bounty }); this.minLevel = l; this.unseen = 0; this.contactMade = false; this.spawnT = 0; this.blockT = 14; this.ramT = 16; this.pool = LEVELS[l]!.units; this.lastX = x; this.lastZ = z; this.faults.clear(); Object.assign(this.tally, { paint: 0, blocks: 0, spikes: 0, breakers: 0 }); this.heli.on = false; this.heli.t = 12;
    const p = this.traffic.takePatrol(x, z, 130); if (p) { this.pool--; this.add(p.x, p.y, p.z, p.heading, p.v); } this.onLevel?.(l); this.onRadio?.('start');
  }
  addBounty(n: number): void { if (this.active) this.hud.bounty += Math.round(n); }
  private spend(n: number): void { this.hud.cost += Math.round(n); }
  /** Cada falta se anota una vez por persecución. */
  fault(f: Fault): void { if (!this.active || this.faults.has(f)) return; this.faults.add(f); this.hud.infractions = this.faults.size; this.addBounty(250 * this.hud.level); this.onFault?.(f); }
  /** Mobiliario roto por el jugador. */
  property(mass: number): void { if (!this.active) return; this.spend(150 + mass * 6); this.addBounty(60); this.fault('property'); }
  /** Choque contra un auto civil. */
  civilian(): void { this.addBounty(180); if (this.active) { this.spend(900); this.fault('hitrun'); } }
  private report(): PursuitReport { const h = this.hud; return { duration: h.duration, level: h.level, bounty: Math.round(h.bounty), cost: h.cost, taken: h.taken, infractions: h.infractions, ...this.tally }; }
  private add(x: number, y: number, z: number, h: number, v: number, state: UnitState = 'CHASE', heavy = false): Unit { const L = Math.max(1, this.hud.level), b = new VehicleBody(this.physics, this.net, policeShape(heavy ? 'suv' : 'sedan'), heavy ? ram(L >= 4 ? 1 : 0) : spec(LEVELS[L]!.power * this.easy)); b.teleport(x, y, z, h, v); const u: Unit = { id: this.nextId++, body: b, driver: null, state, role: this.units.length % 3, health: heavy ? 1.6 : 1, repath: 0, see: false, far: 0, pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion(), stuck: 0, rev: 0, hitCool: -9, heavy, touched: false, goal: null, pushed: -9, wreck: -1 }; this.units.push(u); return u; }
  private drop(i: number): void { this.units[i]!.body.dispose(); this.units.splice(i, 1); }
  /** Golpes de cualquier origen: contra el jugador, un muro u otra patrulla. Los que provoca el jugador cuentan completos. */
  private hurt(u: Unit): void {
    const v = u.body.jolt.v, now = this.hud.duration; if (v < HURT_MIN || u.state === 'DISABLED' || now - u.hitCool < 0.3) return; u.hitCool = now; const mine = now - u.pushed < 2.5;
    u.health -= hurtFor(v, this.hud.level) * (mine ? (this.heavy ? 2 : 1) : 0.4);
  }
  /** Deja fuera de combate a una unidad y lo cobra. */
  private disable(u: Unit, crushed = false): void {
    if (u.state === 'DISABLED') return; u.state = 'DISABLED'; u.health = 0; u.wreck = 0;
    const b = u.body, m = b.mass, s = Math.random() < 0.5 ? -1 : 1, fx = Math.sin(b.heading), fz = Math.cos(b.heading); if (!crushed) { b.body.applyImpulse({ x: 0, y: m * 3.1, z: 0 }, true); b.body.applyTorqueImpulse({ x: fx * m * 1.7 * s, y: m * 1.1 * s, z: fz * m * 1.7 * s }, true); } // salta y gira al quedar sin control
    this.onWreck?.(u); this.onRadio?.(crushed ? 'crushed' : 'unitdown'); if (!this.active) return; if (!crushed) this.onNews?.('Patrulla destruida', `+${Math.round(LEVELS[Math.max(1, this.hud.level)]!.cost * (u.heavy ? 1.6 : 1) * 0.22).toLocaleString('es')} de botín`, true); const c = LEVELS[Math.max(1, this.hud.level)]!.cost * (u.heavy ? 1.6 : 1); this.hud.taken++; this.spend(c); this.addBounty(c * 0.22); }
  clear(): void { while (this.units.length) this.drop(0); this.spikes.length = this.walls.length = 0; this.spikeMesh.count = 0; Object.assign(this.hud, clean()); this.spiked = 0; this.heli.on = false; }
  /** Infracciones que ve una patrulla (exceso o choque) abren la persecución. */
  witness(x: number, z: number, speed: number, crash: boolean): void { if (this.active || !this.enabled || this.cool > 0) return; const known = this.base >= 2; /* un auto fichado no necesita dar motivo */ for (const a of this.traffic.agents) if (a.patrol && !a.hit) { const d = Math.hypot(a.x - x, a.z - z); if (d < (crash ? 95 : 62)) { const e = this.net.edges[a.leg.edge]!; if (crash || (known && speed > 3) || speed > ROADS[e.cls].limit * 1.75) { this.sight += crash ? 1 : known ? 0.05 : 0.25; if (this.sight >= 1) { this.sight = 0; this.start(1, x, z); } return; } } } this.sight = Math.max(0, this.sight - 0.05); }
  private spawnUnit(p: VehicleBody, visible: Seen): boolean { const ahead = Math.random() < 0.4, base = ahead ? p.heading : p.heading + Math.PI; for (let k = 0; k < 10; k++) { const a = base + (Math.random() - 0.5) * 2.2, d = 130 + Math.random() * 120, x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d, l = this.graph.nearestLeg(x, z, Math.atan2(p.pos.x - x, p.pos.z - z)); if (!l || l.dist > 80) continue; const q = this.net.pointAt(l.edge, l.s, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0 }), off = ROADS[this.net.edges[l.edge]!.cls].half * 0.4 * l.dir, sx = q.x - q.tz * off, sz = q.z + q.tx * off, dd = Math.hypot(sx - p.pos.x, sz - p.pos.z); if (dd < 95 || (dd < 210 && visible(sx, q.y + 1, sz))) continue; if (this.traffic.agents.some((t) => Math.hypot(t.x - sx, t.z - sz) < 9) || this.units.some((t) => Math.hypot(t.body.pos.x - sx, t.body.pos.z - sz) < 9)) continue; this.add(sx, q.y, sz, Math.atan2(q.tx * l.dir, q.tz * l.dir), 22); return true; } return false; }
  /** Punto de la calle por delante del jugador, siguiendo el camino más recto. */
  private ahead(p: VehicleBody, dist: number, visible: Seen): { x: number; y: number; z: number; tx: number; tz: number; half: number } | null {
    const l = this.graph.nearestLeg(p.pos.x, p.pos.z, p.heading, undefined, p.pos.y); if (!l) return null; let leg = { edge: l.edge, dir: l.dir }, e = this.net.edges[l.edge]!, s = l.dir > 0 ? l.s : e.length - l.s, need = dist; for (let k = 0; k < 8 && s + need > e.length - 14; k++) { need -= e.length - s; s = 0; const ex = this.graph.exits(leg).sort((a, b) => Math.abs(this.graph.turn(leg, a)) - Math.abs(this.graph.turn(leg, b)))[0]; if (!ex) return null; leg = ex; e = this.net.edges[leg.edge]!; } s = Math.max(16, s + need); if (s > e.length - 12) return null; const q = this.net.pointAt(leg.edge, leg.dir > 0 ? s : e.length - s, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0 }); if (visible(q.x, q.y + 1, q.z) && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < 160) return null; return { x: q.x, y: q.y, z: q.z, tx: q.tx * leg.dir, tz: q.tz * leg.dir, half: ROADS[e.cls].half };
  }
  /** Embestidores: camionetas pesadas que vienen de frente. */
  private ramWave(p: VehicleBody, visible: Seen): boolean {
    const q = this.ahead(p, 190 + p.speed * 1.8, visible); if (!q) return false; const n = Math.min(LEVELS[this.hud.level]!.rams, q.half > 6 ? 2 : 1); this.traffic.clearAround(q.x, q.z, 16); for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : i ? 2.6 : -2.6; this.add(q.x - q.tz * o, q.y, q.z + q.tx * o, Math.atan2(-q.tx, -q.tz), 24, 'RAM', true); } this.onRadio?.('ram'); this.onNews?.('Embestidores de frente', 'Esquívalos: no se frenan'); return true;
  }
  /** Bloqueo vial: unidades cruzadas y, desde el nivel 4, clavos; con hueco pasable en un lateral. */
  private roadblock(p: VehicleBody, visible: Seen): void {
    const q = this.ahead(p, 170 + p.speed * 2.2, visible); if (!q) return; const { tx, tz, half } = q; this.traffic.clearAround(q.x, q.z, 22); const gap = Math.random() < 0.5 ? -1 : 1, n = half > 11 ? 3 : 2; for (let i = 0; i < n; i++) { const off = -gap * (half - 2.7 - i * 5.1); this.add(q.x - tz * off, q.y, q.z + tx * off, Math.atan2(tx, tz) + Math.PI / 2 + (i % 2 ? 0.25 : -0.2), 0, 'BLOCK', this.hud.level >= 4 && i === 0); }
    this.spend(2500); this.walls.push({ x: q.x, z: q.z, tx, tz, half: half + 8, spikes: this.hud.level >= 4 ? 1 : 0, ttl: 60 }); this.onRadio?.('roadblock'); this.onNews?.('Bloqueo adelante', this.hud.level >= 4 ? 'Hay clavos: busca el hueco' : 'Queda un hueco por un lado');
    if (this.hud.level >= 4) { this.spikes.push({ x: q.x + tx * 9, z: q.z + tz * 9, tx, tz, half: half * 0.8, ttl: 40, hit: false }); const M = new THREE.Matrix4(); let c = 0; for (const sp of this.spikes.slice(-2)) for (let k = 0; k < 80 && c < 160; k++) { const o = ((k + 0.5) / 80 - 0.5) * 2 * sp.half, g = (k % 2) * 0.3; M.makeTranslation(sp.x - sp.tz * o + sp.tx * g, q.y + 0.07, sp.z + sp.tx * o + sp.tz * g); this.spikeMesh.setMatrixAt(c++, M); } this.spikeMesh.count = c; this.spikeMesh.instanceMatrix.needsUpdate = true; }
  }
  private drive(u: Unit, p: VehicleBody, dt: number, t: number, obs: readonly Obstacle[]): void {
    const b = u.body, I = b.input, dx = p.pos.x - b.pos.x, dz = p.pos.z - b.pos.z, d = Math.hypot(dx, dz); I.nitro = false; if (u.state === 'BLOCK') { I.throttle = 0; I.brake = 0; I.handbrake = true; if (d < 24 && p.speed > 5 && dx * p.vel.x + dz * p.vel.z > 0) u.state = 'CHASE'; return; } if (u.state === 'DISABLED') { I.throttle = 0; I.brake = 0.4; return; }
    if (u.state === 'RAM') { // va al cruce de trayectorias; si ya pasó de largo, se une a la persecución
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading), f = dx * fx + dz * fz; if (f < -4 || (f < 12 && p.speed < 4)) { u.state = 'CHASE'; return; } const close = Math.max(12, b.speed - (p.vel.x * fx + p.vel.z * fz)), tt = clamp(f / close, 0, 2.2), a = angleDelta(b.heading, Math.atan2(dx + p.vel.x * tt, dz + p.vel.z * tt)); I.handbrake = false; I.steer = clamp((a * 1.5) / Math.max(0.08, b.steerLimit), -1, 1); I.throttle = Math.abs(a) > 0.9 ? 0.4 : 1; I.brake = 0; return;
    } I.handbrake = false; const search = this.hud.state === 'searching', tx0 = search ? (u.goal?.x ?? this.lastX) : p.pos.x, tz0 = search ? (u.goal?.z ?? this.lastZ) : p.pos.z, dT = Math.hypot(tx0 - b.pos.x, tz0 - b.pos.z);
    if (search) { if (dT < 24) { const a = Math.random() * 6.283, r = 50 + Math.random() * 130; u.goal = { x: this.lastX + Math.sin(a) * r, z: this.lastZ + Math.cos(a) * r }; u.repath = 0; } } else u.goal = null; // revisa las calles de alrededor
    if (dT > 55 || (search && dT > 20)) {
      if ((u.repath -= dt) <= 0 || !u.driver) { u.repath = 1.6 + Math.random(); const a = this.graph.nearestLeg(b.pos.x, b.pos.z, b.heading, undefined, b.pos.y), lead = search ? 0 : clamp(dT / 60, 0, 2.5) * (u.role === 1 ? 1.4 : 0.7), g = this.graph.nearestLeg(tx0 + (search ? 0 : p.vel.x * lead), tz0 + (search ? 0 : p.vel.z * lead), null); if (a && g) { const r = this.graph.route({ edge: a.edge, dir: a.dir }, g.edge); if (r && r.length < 26) { const path = this.graph.buildPath(r, false, { s0: a.s, s1: g.s, step: 8 }); if (path.length > 20) { if (u.driver) u.driver.setPath(path); else { u.driver = new PathDriver(b, path, u.id); u.driver.skill = 0.86; u.driver.aggression = 0.8; } } } } }
      if (u.driver && u.driver.path.n > 3) { u.driver.pace = search ? 0.6 : 1; u.driver.update(dt, obs, t); return; }
    }
    // Cerca: apunta a la posición anticipada; el rol define flanco, empuje o encierro.
    if (u.rev > 0) { u.rev -= dt; I.throttle = 0; I.brake = 0.5; I.steer = u.role === 1 ? 1 : -1; if (u.rev <= 0) I.brake = 0; return; }
    const lead = clamp(d / Math.max(18, b.speed + 6), 0, 1.3), side = u.role === 0 ? 0 : u.role === 1 ? 2.3 : -2.3, h = p.heading, ahead = p.speed < 12 ? 1.5 : u.role === 0 ? 0 : 3.4, tx = tx0 + p.vel.x * lead + Math.sin(h) * ahead + Math.cos(h) * side, tz = tz0 + p.vel.z * lead + Math.cos(h) * ahead - Math.sin(h) * side, a = angleDelta(b.heading, Math.atan2(tx - b.pos.x, tz - b.pos.z)); let av = 0; const fx = Math.sin(b.heading), fz = Math.cos(b.heading); for (const o of obs) { if (o.id === u.id || o.id === 1) continue; const ox = o.x - b.pos.x, oz = o.z - b.pos.z, f = ox * fx + oz * fz, l = ox * fz - oz * fx; if (f > 1 && f < 7 + b.speed * 0.7 && Math.abs(l) < 2.4) av += l > 0 ? -0.5 : 0.5; }
    I.steer = clamp((a * 1.15) / Math.max(0.08, b.steerLimit) + av, -1, 1); const vt = d < 9 ? p.speed + (u.role === 0 ? 5 : 1.5) : p.speed + clamp(d * 0.55, 4, 30); const e = vt - b.speed; I.throttle = clamp(0.25 + e * 0.3, 0, 1); I.brake = e < -3 ? clamp(-e * 0.12, 0, 1) : 0; if (Math.abs(a) > 1.2 && b.speed > 9) { I.throttle = 0.3; I.brake = 0.35; I.handbrake = b.speed > 14; } u.stuck = b.speed < 1.3 && d > 7 ? u.stuck + dt : 0; if (u.stuck > 1.4) { u.stuck = 0; u.rev = 1.1; }
  }
  /** Helicóptero: sigue al jugador desde el aire y lo mantiene a la vista salvo bajo techo. */
  private fly(dt: number, p: VehicleBody, covered: boolean): boolean {
    const o = this.heli; o.t -= dt; if (!o.on) { if (this.hud.level < 4 || o.t > 0 || this.hud.state !== 'pursuit') return false; const a = p.heading + Math.PI; o.x = p.pos.x + Math.sin(a) * 260; o.z = p.pos.z + Math.cos(a) * 260; o.y = p.pos.y + 70; o.vx = o.vz = 0; o.on = true; o.t = 55; this.spend(8000); this.onRadio?.('heli'); this.onNews?.('Helicóptero en la zona', 'Te ve desde arriba: busca un túnel o aléjate'); }
    const go = o.t <= 0, tx = go ? o.x + Math.sin(o.h) * 200 : p.pos.x - Math.sin(p.heading) * 14 + p.vel.x * 0.5, tz = go ? o.z + Math.cos(o.h) * 200 : p.pos.z - Math.cos(p.heading) * 14 + p.vel.z * 0.5, k = Math.min(1, dt * 1.5); let ax = (tx - o.x) * 0.9, az = (tz - o.z) * 0.9; const m = Math.hypot(ax, az); if (m > 74) { ax *= 74 / m; az *= 74 / m; } o.vx += (ax - o.vx) * k; o.vz += (az - o.vz) * k; o.x += o.vx * dt; o.z += o.vz * dt; o.y += ((go ? 160 : p.pos.y + 34) - o.y) * Math.min(1, dt * 0.8); const sp = Math.hypot(o.vx, o.vz); if (sp > 4) o.h += angleDelta(o.h, Math.atan2(o.vx, o.vz)) * Math.min(1, dt * 2); if (o.t < -7) { o.on = false; o.t = 40; } return !go && !covered && !this.hud.hidden && Math.hypot(o.x - p.pos.x, o.z - p.pos.z) < 130;
  }
  step(dt: number, t: number, p: VehicleBody, obs: readonly Obstacle[], visible: Seen, covered = false): void {
    this.match(p.spec);
    this.cool = Math.max(0, this.cool - dt); this.spiked = Math.max(0, this.spiked - dt); if (!this.active) { if (this.units.length && this.hud.state !== 'cooldown') this.clear(); if (this.hud.state === 'cooldown') { this.hud.evade -= dt / 5; for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]!; u.body.input.throttle = 0; u.body.input.brake = 0.4; u.body.update(dt); if (u.wreck >= 0) u.wreck += dt; if (u.wreck > WRECK_LIFE || !visible(u.pos.x, u.pos.y + 1, u.pos.z)) this.drop(i); } if (this.hud.evade <= 0) this.clear(); } return; }
    const H = this.hud; H.duration += dt; if (H.state === 'pursuit') H.bounty += dt * 26 * H.level; const L = levelFor(H.bounty, this.minLevel); if (L !== H.level) { this.pool += Math.max(0, LEVELS[L]!.units - LEVELS[H.level]!.units); H.level = L; this.onLevel?.(L); if (L === 5) this.onRadio?.('allunits'); } const cfg = LEVELS[H.level]!, up = LEVELS[H.level + 1]; H.heat = up ? clamp((H.bounty - cfg.bounty) / (up.bounty - cfg.bounty), 0, 1) : 1; let seen = false, close = 0, chasing = 0;
    H.hidden = H.state === 'searching' && p.speed < 4 && this.hideouts.some((h) => Math.abs(h.x - p.pos.x) < 60 && insideHideout(h, p.pos.x, p.pos.z)); const reach = H.hidden ? 40 : 165;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i]!, b = u.body, d = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z); if (u.wreck >= 0 && (u.wreck += dt) > WRECK_LIFE) { this.drop(i); continue; } this.hurt(u); u.far = d > 330 ? u.far + dt : 0;
      if (u.far > 3 || (d > 170 && (u.state === 'DISABLED' || u.state === 'BLOCK') && !visible(b.pos.x, b.pos.y + 1, b.pos.z))) { if (u.state !== 'DISABLED' && u.state !== 'BLOCK') { H.evaded++; if (!u.heavy && Math.random() < 0.6) this.pool++; } this.drop(i); continue; }
      if (((t * 5 + u.id) | 0) !== (((t - dt) * 5 + u.id) | 0)) u.see = u.state !== 'DISABLED' && d < reach && !this.physics.blocked(b.pos.x, b.pos.y + 1.4, b.pos.z, p.pos.x, p.pos.y + 0.9, p.pos.z);
      if (u.see) seen = true; if (d < 9 && u.state !== 'DISABLED') close++; if (b.upright < 0.3 || u.health <= 0) this.disable(u); else if (u.state !== 'BLOCK' && u.state !== 'RAM' && u.state !== 'DISABLED') u.state = H.state === 'searching' ? 'SEARCH' : u.role === 1 ? 'INTERCEPT' : 'CHASE'; if (u.state !== 'BLOCK' && u.state !== 'DISABLED') chasing++; this.drive(u, p, dt, t, obs); b.update(dt);
    }
    if (this.fly(dt, p, covered)) seen = this.contactMade || seen;
    H.units = chasing; if (seen) { if (!this.contactMade) this.onRadio?.('spotted'); this.contactMade = true; this.unseen = 0; this.lastX = p.pos.x; this.lastZ = p.pos.z; const k = p.speed * 3.6 * Math.max(1, 90 / fit.top); if (k > 130) this.fault('speed'); if (k > 200) this.fault('speed2'); if (k > 280) this.fault('reckless'); if (p.surface === Surface.Terrain && p.speed > 8) this.fault('offroad'); if (H.state === 'searching') { H.state = 'pursuit'; this.onNews?.('Te encontraron', 'La persecución sigue'); this.onRadio?.('spotted'); } H.evade = Math.max(0, H.evade - dt * 0.6); }
    else { this.unseen += dt; if (this.unseen > 2.2 && (this.contactMade || H.duration > 30)) { if (H.state !== 'searching') { H.state = 'searching'; H.backup = 0; this.fault('resist'); this.onRadio?.('lost'); } H.evade += (dt / cfg.evade) * (H.hidden ? HIDE_RATE : 1); if (H.evade >= 1) { H.state = 'cooldown'; H.evade = 1; this.cool = 25; H.bust = 0; this.heli.on = false; this.onEscape?.(this.report()); this.onRadio?.('escape'); return; } } }
    H.bust = clamp(H.bust + (p.speed < 3.2 && close > 0 ? (dt / 4.2) * (0.75 + close * 0.25) : -dt * 0.55), 0, 1); if (H.bust >= 1) { const r = this.report(); this.cool = 20; this.onRadio?.('bust'); this.onBust?.(r); return; }
    if (H.state === 'pursuit') {
      if ((this.spawnT -= dt) <= 0 && this.pool > 0 && chasing < cfg.units) { this.spawnT = 3.4; if (this.spawnUnit(p, visible)) this.pool--; }
      // Con el grupo diezmado piden refuerzos: llegan juntos al terminar la cuenta.
      if (H.backup > 0) { if ((H.backup -= dt) <= 0) { H.backup = 0; this.pool = cfg.units; this.spawnT = 0; this.ramT = Math.min(this.ramT, 4); this.onNews?.('Llegaron los refuerzos', 'Otra oleada completa te busca'); } } else if (this.pool <= 0 && chasing <= Math.floor(cfg.units * 0.4)) { H.backup = cfg.backup; this.onRadio?.('backup'); this.onNews?.('Pidieron refuerzos', `Llegan en ${cfg.backup} segundos`); }
      if (cfg.block && p.speed > 18 && (this.blockT -= dt) <= 0) { this.blockT = cfg.block + Math.random() * 8; if (this.units.filter((u) => u.state === 'BLOCK').length < 3) this.roadblock(p, visible); }
      if (cfg.rams && p.speed > 16 && (this.ramT -= dt) <= 0) this.ramT = this.ramWave(p, visible) ? 30 + Math.random() * 14 - H.level * 2 : 2;
    } else if (H.level >= 2 && chasing < Math.min(3, H.level - 1) && (this.spawnT -= dt) <= 0) { this.spawnT = 5; this.spawnUnit(p, visible); } // siguen patrullando la zona
    for (let i = this.walls.length - 1; i >= 0; i--) { const w = this.walls[i]!, dx = p.pos.x - w.x, dz = p.pos.z - w.z, f = dx * w.tx + dz * w.tz; w.ttl -= dt; if (f > 3 && f < 40 && Math.abs(-dx * w.tz + dz * w.tx) < w.half) { this.tally.blocks++; this.addBounty(500 * H.level); if (w.spikes && this.spiked <= 0) this.tally.spikes++; this.onNews?.('Bloqueo superado', `+${500 * H.level} de botín`, true); this.walls.splice(i, 1); } else if (w.ttl <= 0) this.walls.splice(i, 1); }
    for (let i = this.spikes.length - 1; i >= 0; i--) { const s = this.spikes[i]!; s.ttl -= dt; const dx = p.pos.x - s.x, dz = p.pos.z - s.z; if (this.spiked <= 0 && Math.abs(dx * s.tx + dz * s.tz) < 1.4 && Math.abs(-dx * s.tz + dz * s.tx) < s.half && p.speed > 3) { s.hit = true; this.spiked = 7; this.onSpike?.(); } if (s.ttl <= 0) { this.spikes.splice(i, 1); if (!this.spikes.length) this.spikeMesh.count = 0; } }
  }
  /** Estructuras derribables: aplastan patrullas también fuera de persecución. */
  structures(dt: number, p: VehicleBody, rivals: readonly VehicleBody[], visible: Seen, loaded: boolean): VehicleBody[] {
    const hit = this.breakers.step(dt, p, [...this.units.filter((u) => u.state !== 'DISABLED').map((u) => u.body), ...rivals], visible, loaded); let n = 0; for (const u of this.units) if (hit.includes(u.body)) { this.disable(u, true); n++; } if (n) { this.addBounty(1200 * n); this.onNews?.(n > 1 ? `${n} patrullas aplastadas` : 'Patrulla aplastada', `+${(1200 * n).toLocaleString('es')} de botín`, true); } return hit;
  }
  /** El jugador tiró una estructura. */
  felled(): void { if (!this.active) return; this.tally.breakers++; this.spend(6000); this.addBounty(800); this.fault('property'); }
  owns(handle: number): boolean { return this.units.some((u) => u.body.body.handle === handle); }
  contact(handle: number, force: number, byPlayer: boolean): boolean { for (const u of this.units) if (u.body.body.handle === handle) { if (byPlayer && force > 30000) { if (this.hud.duration - u.pushed > 0.6) { this.onRadio?.('rammed'); if (!u.touched) { u.touched = true; this.tally.paint++; } this.fault('ramming'); this.addBounty(clamp(force / 1500, 40, 320)); } u.pushed = this.hud.duration; if (u.state === 'BLOCK') u.state = 'CHASE'; } return true; } return false; }
  sync(alpha: number, decals: CarDecals, night: number, cam: THREE.Vector3): Unit | null { let near: Unit | null = null, nd = 1e9; for (const u of this.units) { const b = u.body; u.pos.set(b.prevPos.x + (b.pos.x - b.prevPos.x) * alpha, b.prevPos.y + (b.pos.y - b.prevPos.y) * alpha, b.prevPos.z + (b.pos.z - b.prevPos.z) * alpha); u.quat.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); this.traffic.police(u.heavy ? 'suv' : 'sedan', u.pos, u.quat, b.wheels[0]!.spin, b.steerAngle, u.state === 'DISABLED' ? 0 : 2, u.id * 0.3, decals, night, cam, u.wreck >= 0 ? 1 + clamp((u.wreck - WRECK_LIFE + WRECK_FADE) / WRECK_FADE, 0, 1) : clamp(1 - u.health, 0, 0.95)); const d = u.pos.distanceTo(cam); if (u.state !== 'DISABLED') { this.beacon(u.heavy ? 'suv' : 'sedan', u.pos, u.quat, u.id, decals, night); if (d < nd) { nd = d; near = u; } } } this.drawHeli(decals, night); return near; }
  /** Destello de la barra de luces. */
  beacon(kind: PoliceKind, pos: THREE.Vector3, quat: THREE.Quaternion, id: number, decals: CarDecals, night: number): void { const ph = (performance.now() * 0.0019 + id * 0.3) % 1, k = 2.2 * (0.35 + 0.65 * smoothstep(0, 0.5, night)); HV.set(0, POLICE_CARS[kind].h + 0.06, 0).applyQuaternion(quat).add(pos); decals.glow(HV.x, HV.y, HV.z, ph < 0.42 ? 0 : k, 0.1, ph < 0.42 ? k * 1.3 : 0, 1.1); }
  /** Helicóptero que persigue a otro jugador. */
  showHeli(o: { x: number; y: number; z: number; h: number }, decals: CarDecals): void { HE.set(0.12, o.h, 0, 'YXZ'); HQ.setFromEuler(HE); this.traffic.put('heli', HV.set(o.x, o.y, o.z), HQ); HV.set(0, 3.2, -0.4).applyQuaternion(HQ); HV.x += o.x; HV.y += o.y; HV.z += o.z; HE.y = o.h + ((performance.now() * 0.031) % 6.283); this.traffic.put('rotor', HV, HQ.setFromEuler(HE)); const on = performance.now() % 900 < 120; decals.glow(o.x, o.y + 0.4, o.z, on ? 2.4 : 0.2, 0.1, 0.1, 1.2); }
  private drawHeli(decals: CarDecals, night: number): void { const o = this.heli; if (!o.on) return; const v = Math.hypot(o.vx, o.vz); o.spin = (performance.now() * 0.031) % 6.283; HE.set(clamp(v * 0.004, 0, 0.24), o.h, 0, 'YXZ'); HQ.setFromEuler(HE); this.traffic.put('heli', HV.set(o.x, o.y, o.z), HQ); HV.set(0, 3.2, -0.4).applyQuaternion(HQ); HV.x += o.x; HV.y += o.y; HV.z += o.z; HE.y = o.h + o.spin; this.traffic.put('rotor', HV, HQ.setFromEuler(HE)); const on = performance.now() % 900 < 120; decals.glow(o.x, o.y + 0.4, o.z, on ? 2.4 : 0.2, 0.1, 0.1, 1.2); if (night > 0.2 && o.t > 0) { decals.glow(o.x, o.y + 0.2, o.z, 3 * night, 3 * night, 2.8 * night, 2.6); } }
  dispose(): void { this.clear(); this.spikeMesh.geometry.dispose(); (this.spikeMesh.material as THREE.Material).dispose(); this.spikeMesh.dispose(); this.spikeMesh.removeFromParent(); }
}
const HV = new THREE.Vector3(), HQ = new THREE.Quaternion(), HE = new THREE.Euler();
