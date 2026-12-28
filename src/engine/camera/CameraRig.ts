import * as THREE from 'three';
import type { CameraMode } from '@/shared/contracts';
import { angleDelta, clamp, damp, lerp, smoothstep } from '@/shared/random';
import type { Car } from '@/vehicles/Car';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
export const CAMERA_ORDER: CameraMode[] = ['near', 'far', 'hood', 'bumper', 'cockpit', 'cinematic'];
export const CAMERA_NAMES: Record<CameraMode, string> = { near: 'Persecución cercana', far: 'Persecución lejana', hood: 'Capó', bumper: 'Paragolpes', cockpit: 'Cabina', cinematic: 'Cinemática', free: 'Libre' };
/** Cámara con retardo, FOV por velocidad, evasión de obstáculos y sacudida acotada. */
export class CameraRig {
  mode: CameraMode = 'near'; shakeScale = 1; private yaw = 0; private dist = 6; private height = 1.6; private fov = 60; private shake = 0; private t = 0; private lookYaw = 0; private lookPitch = 0; private roll = 0; private accel = 0; private lastSpeed = 0; private clip = 1; private cine = 0; private cineTimer = 0; private readonly cinePos = new THREE.Vector3(); private readonly look = new THREE.Vector3(); private readonly f = new THREE.Vector3(); private readonly v = new THREE.Vector3(); cut = false; interior = false;
  constructor(readonly camera: THREE.PerspectiveCamera, private readonly physics: PhysicsWorld, private readonly groundY: (x: number, z: number, y: number) => number) {}
  next(): CameraMode { this.mode = CAMERA_ORDER[(CAMERA_ORDER.indexOf(this.mode) + 1) % CAMERA_ORDER.length]!; this.cut = true; this.cineTimer = 0; return this.mode; }
  impulse(a: number): void { this.shake = Math.min(1, this.shake + a * this.shakeScale); }
  snap(car: Car): void { this.yaw = car.body.heading; this.lastSpeed = car.body.forward; this.accel = 0; this.cut = true; this.cineTimer = 0; }
  update(car: Car, dt: number, lookBack: boolean, lx: number, ly: number, nitro: boolean): void {
    const b = car.body, c = this.camera, sp = b.speed, m = car.visual.manifest; this.t += dt; const back = lookBack ? Math.PI : 0; this.accel = damp(this.accel, clamp((b.forward - this.lastSpeed) / Math.max(dt, 1e-3), -30, 16), 6, dt); this.lastSpeed = b.forward; this.lookYaw = damp(this.lookYaw, lx * -2.4, 7, dt); this.lookPitch = damp(this.lookPitch, ly * 0.5, 7, dt); this.shake = Math.max(0, this.shake - dt * 1.9); this.interior = false; let fov: number, near = 0.3;
    if (this.mode === 'near' || this.mode === 'far') {
      const far = this.mode === 'far', vh = sp > 4 && b.forward > 0 ? Math.atan2(b.vel.x, b.vel.z) : b.heading, target = b.heading + clamp(angleDelta(b.heading, vh), -0.7, 0.7) * 0.55; this.yaw += angleDelta(this.yaw, target) * (1 - Math.exp(-lerp(5.2, 8.5, smoothstep(5, 60, sp)) * dt)); const D = (far ? 7.3 : 5.15) + m.dimensions.length * 0.08 + clamp(this.accel, -26, 9) * 0.05 + (nitro ? 0.45 : 0), H = (far ? 2.25 : 1.52) - smoothstep(20, 90, sp) * 0.18; this.dist = damp(this.dist, D, 5, dt); this.height = damp(this.height, H, 5, dt);
      const a = this.yaw + back + this.lookYaw, sx = Math.sin(a), sz = Math.cos(a), ty = car.pos.y + 0.98; const dy = this.height - 0.55 + this.lookPitch * 2, l = Math.hypot(this.dist, dy), free = this.physics.rayDistance(car.pos.x, ty, car.pos.z, (-sx * this.dist) / l, dy / l, (-sz * this.dist) / l, l + 0.4) - 0.4; this.clip = free / l < this.clip ? clamp(free / l, 0.3, 1) : damp(this.clip, clamp(free / l, 0.3, 1), 3, dt);
      c.position.set(car.pos.x - sx * this.dist * this.clip, ty + dy * this.clip, car.pos.z - sz * this.dist * this.clip); c.position.y = Math.max(c.position.y, this.groundY(c.position.x, c.position.z, car.pos.y + 1) + 0.42); this.look.set(car.pos.x + sx * 5, car.pos.y + (far ? 0.85 : 0.92), car.pos.z + sz * 5); c.up.set(0, 1, 0); c.lookAt(this.look); this.roll = damp(this.roll, clamp(-b.ang.y * sp * 0.0009, -0.03, 0.03), 4, dt); c.rotateZ(this.roll); fov = lerp(far ? 56 : 58, 79, smoothstep(8, 112, sp)) + (nitro ? 6 : 0) + clamp(this.accel + 8, -18, 0) * 0.35;
    } else if (this.mode === 'cinematic') {
      this.cineTimer -= dt; if (this.cineTimer <= 0 || this.cinePos.distanceTo(car.pos) > 75) { this.cineTimer = 6.5; this.cine++; const s = this.cine % 2 ? 1 : -1, ahead = 12 + sp * 0.95, h = b.heading, x = car.pos.x + Math.sin(h) * ahead + Math.cos(h) * 6.2 * s, z = car.pos.z + Math.cos(h) * ahead - Math.sin(h) * 6.2 * s; this.cinePos.set(x, this.groundY(x, z, car.pos.y + 2) + 0.55 + (this.cine % 3) * 1.4, z); this.cut = true; } c.position.copy(this.cinePos); c.up.set(0, 1, 0); c.lookAt(car.pos.x, car.pos.y + 0.6, car.pos.z); fov = clamp(1500 / Math.max(14, c.position.distanceTo(car.pos) * 1.7), 17, 62);
    } else {
      const ck = m.cockpitCamera, L = m.dimensions.boundsMax[2]!; this.v.fromArray(this.mode === 'cockpit' ? ck : this.mode === 'hood' ? [0, m.dimensions.height + 0.1, 0.15] : [0, 0.48, L + 0.06]); if (this.mode === 'cockpit') this.v.y += clamp(b.wheels[0]!.comp - b.wheels[2]!.comp, -0.03, 0.03) * 0.3; this.v.applyQuaternion(car.quat); c.position.copy(car.pos).add(this.v); c.quaternion.copy(car.quat); c.rotateY(Math.PI + back + this.lookYaw - (this.mode === 'cockpit' ? 0 : 0)); c.rotateX(-0.035 - this.lookPitch * 0.6); fov = this.mode === 'cockpit' ? 68 : lerp(64, 82, smoothstep(10, 110, sp)); near = this.mode === 'cockpit' ? 0.06 : 0.12; this.interior = this.mode === 'cockpit';
    }
    const k = this.shake * this.shake * 0.05 + smoothstep(55, 125, sp) * 0.0024 * this.shakeScale; if (k > 0) { const T = this.t; c.rotateX(Math.sin(T * 47) * k); c.rotateY(Math.sin(T * 39 + 2) * k * 0.8); c.rotateZ(Math.sin(T * 31 + 1) * k * 0.6); }
    this.fov = this.cut ? fov : damp(this.fov, fov, 4.5, dt); if (Math.abs(c.fov - this.fov) > 0.01 || c.near !== near) { c.fov = this.fov; c.near = near; c.updateProjectionMatrix(); } c.updateMatrixWorld(); void this.f;
  }
}
