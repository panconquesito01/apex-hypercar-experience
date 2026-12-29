import { angleDelta, clamp, damp, lerp, smoothstep } from '@/shared/random';
import type { VehicleBody } from '@/physics/VehicleBody';
import { advance, samplePath, type Path } from '@/world/roads/RoadGraph';
export interface Obstacle { x: number; z: number; vx: number; vz: number; r: number; id: number }
/** Conductor por persecución pura con frenado anticipado, adelantamiento y recuperación. */
export class PathDriver {
  index = 0; skill = 0.8; aggression = 0.5; pace = 1; private offset = 0; private offTarget = 0; private stuck = 0; private reverse = 0; private noise = 0; private readonly p = { x: 0, y: 0, z: 0, tx: 0, tz: 0, speed: 0 }; lost = 0; useNitro = false; private think = 0; lapped = 0;
  constructor(readonly body: VehicleBody, public path: Path, readonly id: number) {}
  setPath(p: Path, i = 0): void { this.path = p; this.index = i; this.offset = this.offTarget = 0; this.stuck = this.reverse = this.lost = 0; }
  /** Progreso total en metros desde el inicio. */
  get progress(): number { return (this.lapped * this.path.n + this.index) * this.path.step; }
  update(dt: number, obstacles: readonly Obstacle[], t: number): void {
    const b = this.body, P = this.path, I = b.input, v = b.speed, before = this.index; this.index = advance(P, b.pos.x, b.pos.z, this.index); if (P.closed) { if (before > P.n * 0.8 && this.index < P.n * 0.2) this.lapped++; else if (before < P.n * 0.2 && this.index > P.n * 0.8) this.lapped--; }
    const mu = b.spec.grip * lerp(1, 0.76, b.wetness) * lerp(0.26, 0.92, this.skill), aB = 9.81 * mu * lerp(0.72, 1.2, this.skill), n = Math.ceil((v * v) / (2 * aB) / P.step) + 6; let vt = 1e3; for (let k = 1; k < Math.min(n, 90); k++) { let i = Math.floor(this.index) + k; if (P.closed) i %= P.n; else if (i >= P.n) break; const vc = P.speed[i]! * Math.sqrt(mu * 9.81), d = Math.max(0, (k - 1.5) * P.step), q = Math.sqrt(vc * vc + 2 * aB * d); if (q < vt) vt = q; }
    vt = Math.min(vt, b.spec.topSpeed * lerp(0.62, 0.97, this.skill)) * this.pace; const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
    if ((this.think -= dt) <= 0) { this.think = 0.12; let want = 0, block = 0; const L = 10 + v * 1.15; for (const o of obstacles) { if (o.id === this.id) continue; const dx = o.x - b.pos.x, dz = o.z - b.pos.z, f = dx * fx + dz * fz, l = dx * fz - dz * fx; if (f < 1 || f > L || Math.abs(l) > 3.6 + o.r) continue; const rel = v - (o.vx * fx + o.vz * fz); if (rel < 0.5 && f > 9) continue; const side = l > 0 ? 1 : -1, w = 1 - f / L; want += side * (o.r + 2.3 - Math.min(Math.abs(l), 2)) * (0.6 + w); if (f < 7 + rel * 0.55 && Math.abs(l) < o.r + 1.1) block = Math.max(block, w); } this.noise = Math.sin(t * 0.37 + this.id * 2.1) * (1 - this.skill) * 1.6; this.offTarget = want + this.noise; this.block = block; }
    this.offset = damp(this.offset, this.offTarget, 2.6, dt); const la = clamp(5.5 + v * 0.36, 7, 46); samplePath(P, this.index + la / P.step, this.p); const i0 = clamp(Math.round(this.index + la / P.step), 0, P.n - 1) % P.n; void i0; const off = clamp(this.offset, -4.5, 4.5), tx = this.p.x - this.p.tz * off, tz = this.p.z + this.p.tx * off; const dx = tx - b.pos.x, dz = tz - b.pos.z, dist = Math.hypot(dx, dz) || 1, a = angleDelta(b.heading, Math.atan2(dx, dz)); const delta = Math.atan2(2 * b.shape.wheelbase * Math.sin(clamp(a, -1.5, 1.5)), Math.min(dist, la)) * 1.25;
    const iq = Math.floor(this.index); this.lost = Math.hypot(b.pos.x - P.x[iq]!, b.pos.z - P.z[iq]!) > (P.lo[iq]! > 0 ? 9 : P.hi[iq]! + 7) ? this.lost + dt : 0; if (this.block > 0) vt *= 1 - this.block * 0.55;
    if (this.reverse > 0) { this.reverse -= dt; I.throttle = 0; I.brake = 0.5; I.steer = clamp(-a, -1, 1); I.handbrake = false; I.nitro = false; if (this.reverse <= 0) { I.brake = 0; this.stuck = 0; } return; }
    I.steer = clamp(delta / Math.max(0.05, b.steerLimit), -1, 1); const e = vt - v; I.throttle = (e > 0 ? clamp(0.35 + e * 0.4, 0, lerp(0.3, 1.04, this.skill)) : 0) * (1 - 0.9 * smoothstep(0.1, 0.34, Math.abs(b.driftAngle))); I.brake = e < -1.2 ? clamp(-e * 0.22, 0, 1) : 0; if (Math.abs(a) > 1.3 && v > 12) { I.throttle = 0.2; I.brake = 0.5; } I.handbrake = false; I.nitro = this.useNitro && b.nitro > 0.35 && e > 14 && Math.abs(a) < 0.08 && v > 25;
    this.stuck = v < 1.6 && I.throttle > 0.3 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.6) { this.reverse = 1.3; this.stuckTotal += 1; }
  }
  private block = 0; stuckTotal = 0;
}
