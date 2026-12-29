import * as THREE from 'three';
import type { VehicleBuild } from '@/shared/contracts';
import type { VehicleLibrary } from '@/assets/loaders/VehicleLibrary';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import { LodPicker } from '@/vehicles/Car';
import { VehicleVisual } from '@/vehicles/VehicleVisual';
import { F } from './protocol';
import { SnapshotBuffer } from './SnapshotBuffer';

const STALE = 1500, CLEAR = 5.5;
/** Auto de otro jugador: visual interpolado y, si hay choques, una caja cinemática que empuja al auto local. */
export class RemoteCar {
  readonly visual: VehicleVisual; readonly buffer = new SnapshotBuffer(); readonly pos = new THREE.Vector3(); readonly quat = new THREE.Quaternion(); seen = false; stale = false; out = false;
  private readonly lod: LodPicker; private readonly body: ReturnType<PhysicsWorld['createKinematic']> | null; private solid = false; private jumps = 0; private spin = 0; private readonly spins = new Float32Array(4); private readonly steers = new Float32Array(4); private readonly off = new Float32Array(4);
  constructor(readonly id: number, readonly name: string, readonly vehicle: string, build: VehicleBuild, lib: VehicleLibrary, private readonly physics: PhysicsWorld, collisions: boolean) {
    this.visual = new VehicleVisual(lib, vehicle); this.visual.applyBuild(build); this.visual.group.visible = false; void this.visual.setLod('lod2'); this.lod = new LodPicker(this.visual, 'lod2'); const d = this.visual.manifest.dimensions; this.body = collisions ? physics.createKinematic({ x: d.width * 0.45, y: d.height * 0.36, z: d.length * 0.48 }) : null; this.body?.setEnabled(false);
  }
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
  sync(now: number, dt: number, camera: THREE.Vector3, detail: number): void {
    if (!this.buffer.sample(now)) return; const p = this.buffer.pose; this.seen = true; this.stale = this.buffer.age(now) > STALE; this.pos.set(p.x, p.y, p.z); this.quat.set(p.qx, p.qy, p.qz, p.qw); const g = this.visual.group; g.visible = true; g.position.copy(this.pos); g.quaternion.copy(this.quat);
    FWD.set(0, 0, 1).applyQuaternion(this.quat); const v = p.vx * FWD.x + p.vz * FWD.z; this.spin = (this.spin + (v / this.visual.manifest.wheels.RL.radius) * (this.stale ? 0 : dt)) % (Math.PI * 2); this.spins.fill(this.spin); this.steers[0] = this.steers[1] = p.steer; this.visual.setWheels(this.off, this.steers, this.spins); this.lod.update(camera.distanceTo(this.pos), detail, dt, detail === 2 ? 'lod0' : 'lod1');
  }
  dispose(): void { this.visual.dispose(); if (this.body) this.physics.remove(this.body); }
}
const FWD = new THREE.Vector3();
