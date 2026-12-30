/**
 * Calle compartida en las partidas abiertas. De los jugadores que están cerca, uno simula el tráfico (el que llegó antes a la partida)
 * y los demás siguen sus autos; cada quien comparte además las patrullas que lo persiguen a él. Si se separan, cada uno vuelve a lo suyo.
 */
import * as THREE from 'three';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import type { PoliceSystem } from '@/gameplay/police/PoliceSystem';
import { POLICE_CARS, type PoliceKind } from '@/gameplay/police/PoliceCars';
import { KIND_LIST, type AgentState, type TrafficSystem } from '@/gameplay/traffic/TrafficSystem';
import type { CarDecals } from '@/rendering/effects/Effects';
import { angleDelta } from '@/shared/random';
import { CAR_COLORS } from '@/world/props/PropLibrary';
import { CROWD_MAX } from './protocol';

export interface UnitState { id: number; heavy: boolean; off: boolean; x: number; y: number; z: number; h: number; pitch: number; v: number }
export interface Frame { clock: number; leads: boolean; agents: AgentState[]; units: UnitState[]; heli: { x: number; y: number; z: number; h: number } | null }
export const SHARE_MS = 160, /** Distancia para empezar a compartir y para dejar de hacerlo. */ JOIN = 360, PART = 460, SILENT = 1300;
const AGENT = 7, UNIT = 7, HEAD = 5, r1 = (v: number): number => Math.round(v * 10) / 10, r2 = (v: number): number => Math.round(v * 100) / 100;

export function encode(f: Frame): number[] {
  const units = f.units.slice(0, 12), agents = f.agents.slice(0, Math.floor((CROWD_MAX - HEAD - 4 - units.length * UNIT) / AGENT)), w = [r2(f.clock), f.leads ? 1 : 0, agents.length, units.length, f.heli ? 1 : 0];
  for (const a of agents) w.push(a.id, KIND_LIST.indexOf(a.kind) + 8 * a.color + (a.patrol ? 1024 : 0) + (a.hit ? 2048 : 0) + (a.brake ? 4096 : 0), r1(a.x), r1(a.y), r1(a.z), r2(a.h), r1(a.v));
  for (const u of units) w.push(u.id * 4 + (u.heavy ? 1 : 0) + (u.off ? 2 : 0), r1(u.x), r1(u.y), r1(u.z), r2(u.h), r2(u.pitch), r1(u.v));
  if (f.heli) w.push(r1(f.heli.x), r1(f.heli.y), r1(f.heli.z), r2(f.heli.h)); return w;
}
/** null si no cuadra: viene de otro equipo. */
export function decode(w: readonly number[]): Frame | null {
  const n = w[2]!, m = w[3]!, heli = w[4] === 1; if (w.length < HEAD || !Number.isInteger(n) || !Number.isInteger(m) || n < 0 || m < 0 || w.length !== HEAD + n * AGENT + m * UNIT + (heli ? 4 : 0)) return null; let i = HEAD; const agents: AgentState[] = [], units: UnitState[] = [];
  for (let k = 0; k < n; k++, i += AGENT) { const b = w[i + 1]!, kind = KIND_LIST[b & 7]; if (!kind) return null; agents.push({ id: w[i]!, kind, color: (b >> 3) & 127, patrol: (b & 1024) !== 0, hit: (b & 2048) !== 0, brake: (b & 4096) !== 0, x: w[i + 2]!, y: w[i + 3]!, z: w[i + 4]!, h: w[i + 5]!, v: w[i + 6]! }); }
  for (let k = 0; k < m; k++, i += UNIT) { const b = w[i]!; units.push({ id: b >> 2, heavy: (b & 1) !== 0, off: (b & 2) !== 0, x: w[i + 1]!, y: w[i + 2]!, z: w[i + 3]!, h: w[i + 4]!, pitch: w[i + 5]!, v: w[i + 6]! }); }
  return { clock: w[0]!, leads: w[1] === 1, agents, units, heli: heli ? { x: w[i]!, y: w[i + 1]!, z: w[i + 2]!, h: w[i + 3]! } : null };
}

/** Patrulla que persigue a otro jugador. */
interface Ghost { s: UnitState; pos: THREE.Vector3; h: number; spin: number; body: ReturnType<PhysicsWorld['createKinematic']> | null; solid: boolean }
interface Peer { at: number; frame: Frame; ghosts: Map<number, Ghost> }
/** Los demás, en el orden en que llegaron a la partida. `first`: llegó antes que yo. */
export interface Neighbor { id: number; first: boolean; x: number; z: number; ok: boolean }
interface Link { send(w: number[]): void; hit(to: number, a: number[]): void }

export class Crowd {
  private readonly peers = new Map<number, Peer>(); /** Quien lleva el tráfico de aquí; 0 = yo. */ leader = 0; private sent = 0; private skew = 0;
  constructor(private readonly physics: PhysicsWorld, private readonly traffic: TrafficSystem, private readonly police: PoliceSystem, private readonly link: Link) { traffic.onShare = (id, v) => { if (this.leader) link.hit(this.leader, v ? [id, r1(v.x), r1(v.z)] : [id]); }; }
  /** Reloj de los semáforos: el de quien lleva el tráfico. */
  clock(t: number): number { return t + this.skew; }
  receive(id: number, w: readonly number[], now: number, simT: number, /** Segundos que tardó en llegar: se adelanta todo ese tanto. */ lag = 0): void {
    const f = decode(w); if (!f) return; if (lag > 0) { for (const a of f.agents) if (!a.hit) { a.x += Math.sin(a.h) * a.v * lag; a.z += Math.cos(a.h) * a.v * lag; } for (const u of f.units) { u.x += Math.sin(u.h) * u.v * lag; u.z += Math.cos(u.h) * u.v * lag; } f.clock += lag; } let p = this.peers.get(id); if (!p) this.peers.set(id, (p = { at: now, frame: f, ghosts: new Map() })); p.at = now; p.frame = f;
    if (this.leader === id && f.leads) { this.traffic.feed(f.agents); if (Math.abs(f.clock - this.clock(simT)) > 0.4) this.skew = f.clock - simT; }
    const old = new Set(p.ghosts.keys()); for (const u of f.units) { old.delete(u.id); const g = p.ghosts.get(u.id); if (g) g.s = u; else p.ghosts.set(u.id, { s: u, pos: new THREE.Vector3(u.x, u.y, u.z), h: u.h, spin: 0, body: null, solid: false }); } for (const k of old) this.lose(p, k);
  }
  struck(a: readonly number[]): void { if (!Number.isInteger(a[0])) return; this.traffic.struck(a[0]!, a.length >= 3 ? { x: a[1]!, z: a[2]! } : null); }
  private lose(p: Peer, id: number): void { const g = p.ghosts.get(id); if (g?.body) this.physics.remove(g.body); p.ghosts.delete(id); }
  private forget(id: number): void { const p = this.peers.get(id); if (!p) return; for (const k of [...p.ghosts.keys()]) this.lose(p, k); this.peers.delete(id); }
  /** Una vez por cuadro: decide quién lleva el tráfico y manda lo propio. */
  update(now: number, simT: number, me: { x: number; z: number }, others: readonly Neighbor[]): void {
    for (const [id, p] of this.peers) if (now - p.at > SILENT || !others.some((o) => o.id === id)) this.forget(id);
    const dist = (o: Neighbor): number => Math.hypot(o.x - me.x, o.z - me.z), lead = others.find((o) => o.first && o.ok && this.peers.get(o.id)?.frame.leads && dist(o) < (o.id === this.leader ? PART : JOIN))?.id ?? 0;
    if (lead !== this.leader) { this.traffic.adopt(); this.leader = lead; this.traffic.follow = lead !== 0; if (lead) this.traffic.feed(this.peers.get(lead)!.frame.agents); }
    if (now - this.sent < SHARE_MS || !others.some((o) => dist(o) < PART + 60)) return; this.sent = now; const u = this.police, near = (x: number, z: number): boolean => Math.hypot(x - me.x, z - me.z) < 420;
    this.link.send(encode({ clock: this.clock(simT), leads: !lead, agents: lead ? [] : this.traffic.agents.filter((a) => !a.net && near(a.x, a.z)).map((a) => ({ id: a.id, kind: a.kind, color: Math.max(0, CAR_COLORS.indexOf(a.color)), patrol: a.patrol, hit: a.hit, brake: a.braking > 0.5, x: a.x, y: a.y, z: a.z, h: a.heading, v: a.v })),
      units: u.units.map((q) => { const b = q.body, up = b.rot; return { id: q.id, heavy: q.heavy, off: q.state === 'DISABLED', x: b.pos.x, y: b.pos.y, z: b.pos.z, h: b.heading, pitch: Math.asin(Math.max(-1, Math.min(1, 2 * (up.x * up.w - up.y * up.z)))), v: b.speed }; }), heli: u.heli.on ? { x: u.heli.x, y: u.heli.y, z: u.heli.z, h: u.heli.h } : null }));
  }
  /** Paso de física: las patrullas ajenas también son un obstáculo sólido. */
  step(dt: number, me: { x: number; z: number }): void {
    for (const p of this.peers.values()) for (const g of p.ghosts.values()) {
      const u = g.s, s = Math.sin(u.h) * u.v * dt, c = Math.cos(u.h) * u.v * dt, k = 1 - Math.exp(-7 * dt); u.x += s; u.z += c; g.pos.x += s; g.pos.z += c; const dx = u.x - g.pos.x, dz = u.z - g.pos.z, far = dx * dx + dz * dz > 400 ? 1 : k; g.pos.x += dx * far; g.pos.y += (u.y - g.pos.y) * far; g.pos.z += dz * far; g.h += angleDelta(g.h, u.h) * k; g.spin = (g.spin + (u.v * dt) / POLICE_CARS[kind(u)].wheel) % (Math.PI * 2);
      const d = Math.hypot(g.pos.x - me.x, g.pos.z - me.z); if (d < 60 && !g.body) { const q = POLICE_CARS[kind(u)]; g.body = this.physics.createKinematic({ x: q.w * 0.46, y: q.h * 0.36, z: q.l * 0.48 }); g.body.setEnabled(false); } else if (d > 85 && g.body) { this.physics.remove(g.body); g.body = null; g.solid = false; }
      if (!g.body) continue; const t = { x: g.pos.x, y: g.pos.y, z: g.pos.z }, r = Q.setFromEuler(E.set(u.pitch, g.h, 0, 'YXZ')); if (!g.solid) { if (d < 5.5) continue; g.solid = true; g.body.setEnabled(true); g.body.setTranslation(t, true); g.body.setRotation(r, true); } g.body.setNextKinematicTranslation(t); g.body.setNextKinematicRotation(r);
    }
  }
  /** Entre el dibujo del tráfico y el cierre de sus búferes. */
  draw(decals: CarDecals, night: number, cam: THREE.Vector3): void {
    for (const p of this.peers.values()) { for (const g of p.ghosts.values()) { const u = g.s; Q.setFromEuler(E.set(u.pitch, g.h, 0, 'YXZ')); this.traffic.police(kind(u), g.pos, Q, g.spin, 0, u.off ? 0 : 2, u.id * 0.3, decals, night, cam, u.off ? 1 : 0); if (!u.off) this.police.beacon(kind(u), g.pos, Q, u.id, decals, night); } if (p.frame.heli && !this.police.heli.on) this.police.showHeli(p.frame.heli, decals); }
  }
  *units(): Generator<{ id: number; x: number; y: number; z: number; vx: number; vz: number; h: number; off: boolean }> { for (const [id, p] of this.peers) for (const g of p.ghosts.values()) yield { id: id * 10_000 + g.s.id, x: g.pos.x, y: g.pos.y, z: g.pos.z, vx: Math.sin(g.h) * g.s.v, vz: Math.cos(g.h) * g.s.v, h: g.h, off: g.s.off }; }
  /** Fin de la partida compartida (o de este mundo). */
  reset(): void { for (const id of [...this.peers.keys()]) this.forget(id); if (this.leader) this.traffic.adopt(); this.leader = 0; this.skew = 0; this.sent = 0; }
}
const kind = (u: UnitState): PoliceKind => (u.heavy ? 'suv' : 'sedan'), Q = new THREE.Quaternion(), E = new THREE.Euler();
