import * as THREE from 'three';
import type { VehicleBuild } from '@/shared/contracts';
import type { VehicleLibrary } from '@/assets/loaders/VehicleLibrary';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import type { WheelState } from '@/physics/VehicleBody';
import { LodPicker } from '@/vehicles/Car';
import { VehicleVisual } from '@/vehicles/VehicleVisual';
import { shapeOf } from '@/vehicles/shape';
import { Surface, newHit, type GroundHit } from '@/world/roads/RoadNetwork';
import { F } from './protocol';
import { SnapshotBuffer } from './SnapshotBuffer';

const STALE = 1500, CLEAR = 5.5, /** Sin noticias por tanto tiempo, se deja de dibujar: no queda un auto fantasma en la calle. */ GONE = 5000;
/** Lo que necesitan huellas, humo y llamas de un auto, sea propio, rival o de otro jugador. */
export interface FxCar { id: string; pos: THREE.Vector3; quat: THREE.Quaternion; body: { heading: number; speed: number; pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number }; wheels: readonly WheelState[]; nitroActive: boolean; input: { throttle: number }; rpm: number; gear: number; spec: { maxRpm: number } } }
export type GroundAt = (x: number, z: number, y: number, out: GroundHit) => GroundHit;
/** Auto de otro jugador: se dibuja donde está ahora y, si hay choques, lleva una caja cinemática que empuja al auto local. */
export class RemoteCar {
  readonly visual: VehicleVisual; readonly buffer = new SnapshotBuffer(); readonly pos = new THREE.Vector3(); readonly quat = new THREE.Quaternion(); seen = false; stale = false; out = false; /** Contacto de cada rueda con el piso, para huellas, humo y polvo. */ readonly wheels: WheelState[]; readonly fx: FxCar;
  private readonly lod: LodPicker; private readonly body: ReturnType<PhysicsWorld['createKinematic']> | null; private solid = false; private jumps = 0; private readonly spins = new Float32Array(4); private readonly steers = new Float32Array(4); private readonly off = new Float32Array(4); private readonly shape: ReturnType<typeof shapeOf>; private readonly ride: number; private pitch = 0; private roll = 0; private readonly tilt = new THREE.Quaternion();
  constructor(readonly id: number, readonly name: string, readonly vehicle: string, build: VehicleBuild, lib: VehicleLibrary, private readonly physics: PhysicsWorld, collisions: boolean) {
    this.visual = new VehicleVisual(lib, vehicle); this.visual.applyBuild(build); this.ride = build.rideHeight * 0.022; this.visual.group.visible = false; void this.visual.setLod('lod2'); this.lod = new LodPicker(this.visual, 'lod2'); const d = this.visual.manifest.dimensions; this.shape = shapeOf(this.visual.manifest); this.wheels = this.shape.wheels.map(() => ({ comp: 0, ground: false, slip: 0, spin: 0, omega: 0, x: 0, y: 0, z: 0, load: 0, surface: Surface.Asphalt, hit: newHit() }));
    this.fx = { id: vehicle, pos: this.pos, quat: this.quat, body: { heading: 0, speed: 0, pos: this.pos, vel: { x: 0, y: 0, z: 0 }, wheels: this.wheels, nitroActive: false, input: { throttle: 0 }, rpm: 0, gear: 1, spec: { maxRpm: 1 } } };
    this.body = collisions ? physics.createKinematic({ x: d.width * 0.45, y: d.height * 0.36, z: d.length * 0.48 }) : null; this.body?.setEnabled(false);
  }
  /** Identifica su caja en los contactos; -1 si no choca. */ get handle(): number { return this.body?.handle ?? -1; }
  get speed(): number { const p = this.buffer.pose; return Math.hypot(p.vx, p.vz); }
  get paused(): boolean { return this.flag(F.Paused); }
  get heading(): number { FWD.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(FWD.x, FWD.z); }
  flag(f: F): boolean { return (this.buffer.pose.flags & f) !== 0; }
  /** Un paso de física. Aparece como fantasma y solo se vuelve sólido cuando hay espacio: así nadie sale despedido. */
  step(now: number, me: { x: number; z: number }): void {
    const b = this.body; if (!b) return; if (!this.buffer.sample(now) || this.buffer.age(now) > STALE || this.paused) { this.ghost(); return; } const p = this.buffer.pose; if (this.jumps !== this.buffer.jumps) { this.jumps = this.buffer.jumps; this.ghost(); }
    const t = { x: p.x, y: p.y, z: p.z }, q = { x: p.qx, y: p.qy, z: p.qz, w: p.qw }; if (!this.solid) { if (Math.hypot(p.x - me.x, p.z - me.z) < CLEAR) return; this.solid = true; b.setEnabled(true); b.setTranslation(t, true); b.setRotation(q, true); } b.setNextKinematicTranslation(t); b.setNextKinematicRotation(q);
  }
  private ghost(): void { if (this.solid) { this.solid = false; this.body!.setEnabled(false); } }
  sync(now: number, dt: number, camera: THREE.Vector3, detail: number, ground: GroundAt): void {
    if (!this.buffer.sample(now)) return; const p = this.buffer.pose, g = this.visual.group, W = this.visual.manifest.wheels, age = this.buffer.age(now); this.seen = age < GONE; this.stale = age > STALE; g.visible = this.seen; if (!this.seen) return;
    this.pos.set(p.x, p.y + this.ride, p.z); this.quat.set(p.qx, p.qy, p.qz, p.qw); FWD.set(0, 0, 1).applyQuaternion(this.quat); SIDE.set(1, 0, 0).applyQuaternion(this.quat);
    const near = camera.distanceTo(this.pos) < 140, air = this.flag(F.Air), v = p.vx * FWD.x + p.vz * FWD.z, k = Math.min(1, dt * 9), on = air || this.stale ? 0 : 1; // el peso se nota igual que en el auto propio
    this.pitch += (-on * clamp(p.ax * FWD.x + p.az * FWD.z, -30, 14) * 0.0026 - this.pitch) * k; this.roll += (-on * clamp(p.ax * SIDE.x + p.az * SIDE.z, -20, 20) * 0.0026 - this.roll) * k; this.quat.multiply(this.tilt.set(this.pitch / 2, 0, this.roll / 2, 1).normalize()); g.position.copy(this.pos); g.quaternion.copy(this.quat);
    for (let i = 0; i < 4; i++) {
      const s = this.shape.wheels[i]!, w = this.wheels[i]!, rear = i > 1; V.set(s.x, s.y - s.radius, s.z).applyQuaternion(this.quat).add(this.pos); w.x = V.x; w.z = V.z; w.slip = rear ? p.slip : p.slipFront; if (near) { ground(V.x, V.z, V.y + 0.6, w.hit); w.surface = w.hit.kind; const up = w.hit.y - V.y; w.ground = !air && !this.stale && up > -0.25; this.off[i]! += (clamp(air ? -0.08 : up, -0.1, 0.12) - this.off[i]!) * Math.min(1, dt * 20); } else { w.ground = false; this.off[i] = 0; }
      const locked = rear && this.flag(F.Hand) && Math.abs(v) > 2; if (!this.stale && !this.paused && !locked) this.spins[i] = (this.spins[i]! + ((v * (rear && p.gas > 0.7 && p.slip > 0.3 && !air ? 1 + p.slip : 1)) / (rear ? W.RL : W.FL).radius) * dt) % (Math.PI * 2); this.steers[i] = rear ? 0 : p.steer;
    }
    const B = this.fx.body; B.heading = Math.atan2(FWD.x, FWD.z); B.speed = this.speed; B.vel.x = p.vx; B.vel.y = p.vy; B.vel.z = p.vz; B.nitroActive = !this.stale && this.flag(F.Nitro); B.input.throttle = p.gas; B.rpm = p.rpm; B.gear = p.gear;
    this.visual.setWheels(this.off, this.steers, this.spins); this.lod.update(camera.distanceTo(this.pos), detail, dt, detail ? 'lod0' : 'lod1');
  }
  dispose(): void { this.visual.dispose(); if (this.body) this.physics.remove(this.body); }
}
const FWD = new THREE.Vector3(), SIDE = new THREE.Vector3(), V = new THREE.Vector3(), clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
