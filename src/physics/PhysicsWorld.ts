import RAPIER from '@dimforge/rapier3d-compat';
import { CK } from '@/world/roads/roadMesh';
let ready: Promise<void> | null = null;
export const initPhysics = (): Promise<void> => (ready ??= RAPIER.init());
export const GROUP = { Static: 0x0001, Car: 0x0002, /** Barreras de carrera: solo las toca el jugador. */ Gate: 0x0004 } as const;
const groups = (member: number, filter: number): number => (member << 16) | filter;
export interface Contact { a: number; b: number; force: number; /** Punto de contacto (mundo). */ x: number; y: number; z: number }
/** Superficie que un chasis está tocando: punto al azar de la zona de contacto, normal en planta hacia el auto y velocidad del otro cuerpo. */
export interface Touch { other: number; x: number; y: number; z: number; nx: number; nz: number; vx: number; vz: number; moving: boolean; wood: boolean }
interface StaticSet { data: Float32Array; x: number; z: number; body: RAPIER.RigidBody | null; count: number }

/** Mundo Rapier: chasis y obstáculos. El suelo es analítico y no pasa por aquí. */
export class PhysicsWorld {
  readonly world: RAPIER.World; private readonly events = new RAPIER.EventQueue(true); private readonly sets = new Map<number, StaticSet>(); readonly contacts: Contact[] = []; ms = 0; activeRadius = 210;
  constructor(readonly dt: number) { this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); this.world.timestep = dt; this.world.numSolverIterations = 4; }
  createCar(mass: number, com: { x: number; y: number; z: number }, inertia: { x: number; y: number; z: number }, half: { x: number; y: number; z: number }, center: { y: number; z: number }): RAPIER.RigidBody {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setCanSleep(false).setLinearDamping(0).setAngularDamping(0)); b.setAdditionalMassProperties(mass, com, inertia, { x: 0, y: 0, z: 0, w: 1 }, true);
    const r = 0.16; this.world.createCollider(RAPIER.ColliderDesc.roundCuboid(half.x - r, half.y - r, half.z - r, r).setTranslation(0, center.y, center.z).setDensity(0).setFriction(0.2).setRestitution(0.07).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(groups(GROUP.Car, GROUP.Car | GROUP.Static)).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(mass * 6), b); return b;
  }
  createKinematic(half: { x: number; y: number; z: number }): RAPIER.RigidBody { const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(0, half.y + 0.2, 0).setFriction(0.2).setCollisionGroups(groups(GROUP.Car, GROUP.Car)), b); return b; }
  /** Muro de carrera por puntos x,y,z; se crea apagado. */
  createGate(pts: readonly number[]): RAPIER.RigidBody {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (let i = 3; i < pts.length; i += 3) { const x0 = pts[i - 3]!, y0 = pts[i - 2]!, z0 = pts[i - 1]!, dx = pts[i]! - x0, dy = pts[i + 1]! - y0, dz = pts[i + 2]! - z0, h = Math.atan2(dx, dz) / 2; this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.15, 2.6 + Math.abs(dy) / 2, Math.hypot(dx, dz) / 2 + 0.03).setTranslation(x0 + dx / 2, y0 + dy / 2 + 1.6, z0 + dz / 2).setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }).setFriction(0.05).setRestitution(0.05).setCollisionGroups(groups(GROUP.Gate, GROUP.Car)), b); }
    b.setEnabled(false); return b;
  }
  /** Hace que este auto choque con las barreras de carrera. */
  heedGates(b: RAPIER.RigidBody): void { b.collider(0).setCollisionGroups(groups(GROUP.Car, GROUP.Car | GROUP.Static | GROUP.Gate)); }
  remove(b: RAPIER.RigidBody): void { this.world.removeRigidBody(b); }
  addStatic(key: number, data: Float32Array, x: number, z: number): void { this.sets.set(key, { data, x, z, body: null, count: 0 }); }
  /** Distancia en planta al obstáculo fijo más cercano (también postes y mobiliario). */
  clearance(x: number, z: number): number { let m = 1e9; for (const s of this.sets.values()) { if (Math.abs(s.x - x) > 140 || Math.abs(s.z - z) > 140) continue; const d = s.data; for (let i = 0; i < d.length; i += 8) { const dx = x - d[i]!, dz = z - d[i + 2]!; if (dx * dx + dz * dz > 10000) continue; const a = d[i + 6]!, c = Math.cos(a), n = Math.sin(a), u = Math.max(0, Math.abs(dx * c - dz * n) - d[i + 3]!), v = Math.max(0, Math.abs(dx * n + dz * c) - d[i + 5]!); m = Math.min(m, Math.hypot(u, v)); } } return m; }
  removeStatic(key: number): void { const s = this.sets.get(key); if (s?.body) this.world.removeRigidBody(s.body); this.sets.delete(key); }
  /** Activa colliders solo cerca de los vehículos dinámicos. */
  focus(points: readonly { x: number; z: number }[]): void {
    let built = 0; for (const s of this.sets.values()) { let d = 1e9; for (const p of points) d = Math.min(d, Math.max(Math.abs(p.x - s.x), Math.abs(p.z - s.z))); if (d < this.activeRadius && !s.body && built < 2) { this.build(s); built++; } else if (d > this.activeRadius + 70 && s.body) { this.world.removeRigidBody(s.body); s.body = null; } }
  }
  private build(s: StaticSet): void {
    s.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()); const d = s.data; s.count = d.length / 8;
    for (let i = 0; i < d.length; i += 8) { const kind = d[i + 7]!, a = d[i + 6]! / 2; if (kind === CK.Prop) continue; this.world.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(0.05, d[i + 3]!), Math.max(0.05, d[i + 4]!), Math.max(0.05, d[i + 5]!)).setTranslation(d[i]!, d[i + 1]!, d[i + 2]!).setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }).setFriction(kind === CK.Building ? 0.2 : kind === CK.Tree ? 0.04 : 0.1).setRestitution(kind === CK.Tree ? 0.02 : 0.05).setCollisionGroups(groups(GROUP.Static, GROUP.Car)), s.body); }
  }
  step(): void {
    this.world.step(this.events); this.events.drainContactForceEvents((e) => { const c1 = this.world.getCollider(e.collider1()), c2 = this.world.getCollider(e.collider2()), a = c1?.parent()?.handle, b = c2?.parent()?.handle; if (a === undefined || b === undefined) return; let x = 0, y = 0, z = 0, n = 0; this.world.contactPair(c1, c2, (m) => { for (let i = 0; i < m.numSolverContacts(); i++) { const p = m.solverContactPoint(i); if (p) { x += p.x; y += p.y; z += p.z; n++; } } }); this.contacts.push({ a, b, force: e.totalForceMagnitude(), x: n ? x / n : Number.NaN, y: n ? y / n : 0, z: n ? z / n : 0 }); });
  }
  /** Todo lo que toca el chasis ahora mismo, aunque sea un roce sin fuerza (los eventos de contacto solo avisan de golpes). */
  touching(b: RAPIER.RigidBody, out: Touch[]): void {
    out.length = 0; const c = b.collider(0), others: RAPIER.Collider[] = []; this.world.contactPairsWith(c, (o) => { others.push(o); });
    for (const o of others) {
      let n = 0, x = 0, y = 0, z = 0, nx = 0, nz = 0; this.world.contactPair(c, o, (m) => { const q = m.normal(); for (let i = 0; i < m.numSolverContacts(); i++) { const p = m.solverContactPoint(i); if (p && Math.random() < 1 / ++n) { x = p.x; y = p.y; z = p.z; nx = q.x; nz = q.z; } } });
      const l = Math.hypot(nx, nz), body = o.parent(); if (!n || l < 0.3 || !body) continue; const t = b.translation(), s = (t.x - x) * nx + (t.z - z) * nz < 0 ? -1 / l : 1 / l, v = body.isFixed() ? null : body.linvel();
      out.push({ other: body.handle, x, y, z, nx: nx * s, nz: nz * s, vx: v?.x ?? 0, vz: v?.z ?? 0, moving: !body.isFixed(), wood: body.isFixed() && o.friction() < 0.045 });
    }
  }
  /** Línea de visión contra edificios y barreras. */
  blocked(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz) || 1; return this.world.castRay(new RAPIER.Ray({ x: x0, y: y0, z: z0 }, { x: dx / l, y: dy / l, z: dz / l }), l, true, undefined, groups(0xffff, GROUP.Static)) !== null; }
  rayDistance(x0: number, y0: number, z0: number, dx: number, dy: number, dz: number, max: number): number { return this.world.castRay(new RAPIER.Ray({ x: x0, y: y0, z: z0 }, { x: dx, y: dy, z: dz }), max, true, undefined, groups(0xffff, GROUP.Static))?.timeOfImpact ?? max; }
  get bodies(): number { return this.world.bodies.len(); }
  get colliders(): number { return this.world.colliders.len(); }
  forEachStatic(cb: (d: Float32Array) => void): void { for (const s of this.sets.values()) if (s.body) cb(s.data); }
  dispose(): void { this.events.free(); this.world.free(); this.sets.clear(); }
}
