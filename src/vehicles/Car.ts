import * as THREE from 'three';
import type { VehicleBuild } from '@/shared/contracts';
import type { LodId, VehicleLibrary } from '@/assets/loaders/VehicleLibrary';
import { VehicleBody } from '@/physics/VehicleBody';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import type { RoadNetwork } from '@/world/roads/RoadNetwork';
import { VehicleVisual } from './VehicleVisual';
import { DRIVE, tuned, type DriveSpec } from './config/specs';
import { shapeOf } from './shape';

/** Selección con histéresis de 12 % y un cambio como máximo cada 0,4 s. */
export class LodPicker {
  private timer = 0;
  constructor(private readonly visual: VehicleVisual, public lod: LodId) {}
  update(dist: number, detail: number, dt: number, floor: LodId): void {
    this.timer -= dt; if (this.timer > 0) return; const k = [0.6, 1, 1.5][detail]!, R = [9 * k, 32 * k, 95 * k], order: LodId[] = ['lod0', 'lod1', 'lod2', 'lod3'], cur = order.indexOf(this.lod); let t = R.findIndex((r) => dist < r); if (t < 0) t = 3; if (t > cur && dist < R[cur]! * 1.12) t = cur; t = Math.max(t, order.indexOf(floor)); if (t !== cur) { this.lod = order[t]!; this.timer = 0.4; void this.visual.setLod(this.lod); } else if (this.visual.activeLod === this.lod) this.visual.trim();
  }
}

/** Auto completo: física + visual interpolado. Lo usan jugador y rivales. */
export class Car {
  readonly visual: VehicleVisual; readonly body: VehicleBody; readonly pos = new THREE.Vector3(); readonly quat = new THREE.Quaternion(); private readonly q0 = new THREE.Quaternion(); private readonly q1 = new THREE.Quaternion(); private readonly off = new Float32Array(4); private readonly steer = new Float32Array(4); private readonly spin = new Float32Array(4); private ride = 0; private readonly lean = { p: 0, r: 0, vp: 0, vr: 0, f: 0, l: 0, t: 0 }; private readonly ql = new THREE.Quaternion(); private readonly picker: LodPicker; get lod(): LodId { return this.picker.lod; } set lod(l: LodId) { this.picker.lod = l; }
  constructor(readonly id: string, lib: VehicleLibrary, physics: PhysicsWorld, net: RoadNetwork, readonly build: VehicleBuild, spec?: DriveSpec) { this.visual = new VehicleVisual(lib, id); this.picker = new LodPicker(this.visual, 'lod1'); this.visual.applyBuild(build); this.ride = build.rideHeight * 0.022; this.body = new VehicleBody(physics, net, shapeOf(this.visual.manifest), spec ?? tuned(DRIVE.get(id)!, build)); }
  setBuild(b: VehicleBuild): void { this.visual.applyBuild(b); this.ride = b.rideHeight * 0.022; this.body.spec = tuned(DRIVE.get(this.id)!, b); }
  /** Peso visible: la carrocería se hunde al frenar, se sienta al acelerar y se apoya hacia afuera en la curva. Solo imagen; las ruedas siguen en el piso. */
  private sway(): void {
    const b = this.body, L = this.lean, now = performance.now() / 1000, dt = Math.min(0.05, now - L.t); L.t = now; if (dt <= 0) return; const k = Math.min(1, dt * 14), soft = 1.25 / Math.max(0.7, b.spec.spring);
    const on = b.airborne ? 0 : 1, f = on * Math.max(-30, Math.min(14, b.accel)), l = on * Math.max(-20, Math.min(20, b.ang.y * b.forward)); L.f += (f - L.f) * k; L.l += (l - L.l) * k;
    const tp = -L.f * 0.0021 * soft, tr = -L.l * 0.0021 * soft; for (let i = 0; i < 2; i++) { const h = dt / 2; L.vp += ((tp - L.p) * 90 - L.vp * 10) * h; L.p += L.vp * h; L.vr += ((tr - L.r) * 90 - L.vr * 10) * h; L.r += L.vr * h; }
  }
  sync(alpha: number): void {
    const b = this.body, a = b.prevPos, c = b.pos; this.pos.set(a.x + (c.x - a.x) * alpha, a.y + (c.y - a.y) * alpha + this.ride, a.z + (c.z - a.z) * alpha); this.q0.copy(b.prevRot as THREE.Quaternion); this.q1.copy(b.rot as THREE.Quaternion); this.quat.slerpQuaternions(this.q0, this.q1, alpha); this.sway(); const L = this.lean; this.quat.multiply(this.ql.set(L.p / 2, 0, L.r / 2, 1).normalize()); this.visual.group.position.copy(this.pos); this.visual.group.quaternion.copy(this.quat);
    b.wheels.forEach((w, i) => { this.off[i] = w.comp - b.spec.travel * 0.36 - this.ride + b.shape.wheels[i]!.z * L.p - b.shape.wheels[i]!.x * L.r; this.steer[i] = i < 2 ? b.steerAngle : 0; this.spin[i] = w.spin; }); this.visual.setWheels(this.off, this.steer, this.spin);
  }
  updateLod(dist: number, detail: number, dt: number, floor: LodId = 'lod0'): void { this.picker.update(dist, detail, dt, floor); }
  dispose(): void { this.visual.dispose(); this.body.dispose(); }
}
