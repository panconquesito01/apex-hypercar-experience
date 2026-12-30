import { S } from './protocol';
export interface Pose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number; steer: number; rpm: number; flags: number; progress: number; gas: number; gear: number; slip: number; slipFront: number; ax: number; az: number }
const /** Lo que se predice como mucho si dejan de llegar datos (ms). */ AHEAD = 350, JUMP = 30, /** Con qué rapidez se disuelve una corrección (ms). */ BLEND = 110, GRAB = 22;

/**
 * Muestra a otro jugador donde está ahora, no donde estaba: parte del último estado y avanza con su velocidad, su aceleración y su giro
 * hasta el instante actual. Si la predicción falló, la diferencia se disuelve en décimas de segundo en vez de saltar.
 * Los estados vienen fechados con el reloj del servidor; `clock` es lo que hay que sumarle al reloj local para obtenerlo.
 */
export class SnapshotBuffer {
  clock = NaN; private s: number[] | null = null; private ax = 0; private az = 0; private lastAt = -Infinity; private readonly e = { x: 0, y: 0, z: 0, yaw: 0, steer: 0, rpm: 0 }; private at = 0; /** Cambia con cada salto brusco (reaparición). */ jumps = 0;
  readonly pose: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, steer: 0, rpm: 0, flags: 0, progress: 0, gas: 0, gear: 1, slip: 0, slipFront: 0, ax: 0, az: 0 };
  push(s: number[], now: number): void {
    const last = this.s, p = this.pose; if (last) { const d = s[S.T]! - last[S.T]!; if (d <= 0 && d > -5000) return; /* llegó tarde; un salto grande hacia atrás es otro reloj */ }
    if (!last) { this.s = s; this.lastAt = this.at = now; return; }
    const h = (s[S.T]! - last[S.T]!) / 1000, jump = h <= 0 || Math.hypot(s[S.X]! - last[S.X]! - last[S.VX]! * h, s[S.Z]! - last[S.Z]! - last[S.VZ]! * h) > JUMP; this.sample(now); const x = p.x, y = p.y, z = p.z, yaw = heading(p), steer = p.steer, rpm = p.rpm;
    if (jump) { this.ax = this.az = 0; } else if (h > 0.01) { const k = Math.min(1, h / 0.07), ax = (s[S.VX]! - last[S.VX]!) / h, az = (s[S.VZ]! - last[S.VZ]!) / h, m = Math.hypot(ax, az), c = m > 60 ? 0 /* un choque no es una aceleración sostenida */ : m > GRAB ? GRAB / m : 1; this.ax += (ax * c - this.ax) * k; this.az += (az * c - this.az) * k; }
    this.s = s; this.lastAt = this.at = now; const e = this.e; e.x = e.y = e.z = e.yaw = e.steer = e.rpm = 0; if (jump) { this.jumps++; return; }
    this.sample(now); e.x = x - p.x; e.y = y - p.y; e.z = z - p.z; e.yaw = wrap(yaw - heading(p)); e.steer = steer - p.steer; e.rpm = rpm - p.rpm;
  }
  age(now: number): number { return now - this.lastAt; }
  /** false mientras no haya datos. */
  sample(now: number): boolean {
    const s = this.s; if (!s) return false; const p = this.pose, vx = s[S.VX]!, vy = s[S.VY]!, vz = s[S.VZ]!, still = (s[S.Flags]! & 8) !== 0, ahead = Number.isFinite(this.clock) ? now + this.clock - s[S.T]! : now - this.lastAt, dt = still ? 0 : Math.min(AHEAD, Math.max(0, ahead)) / 1000;
    // Al frenar se detiene: la aceleración nunca lo hace retroceder.
    const v2 = vx * vx + vz * vz, along = this.ax * vx + this.az * vz, ta = along < 0 ? Math.min(dt, v2 / -along) : dt, stop = ta < dt ? ta : dt; const ax = this.ax, az = this.az;
    p.x = s[S.X]! + vx * stop + 0.5 * ax * ta * ta; p.y = s[S.Y]! + vy * stop; p.z = s[S.Z]! + vz * stop + 0.5 * az * ta * ta; p.vx = ta < dt ? 0 : vx + ax * ta; p.vy = vy; p.vz = ta < dt ? 0 : vz + az * ta; p.ax = still ? 0 : ax; p.az = still ? 0 : az;
    const e = this.e, k = Math.exp(-Math.max(0, now - this.at) / BLEND), a = (s[S.Yaw]! * stop + e.yaw * k) / 2, sa = Math.sin(a), ca = Math.cos(a), qx = s[S.QX]!, qy = s[S.QY]!, qz = s[S.QZ]!, qw = s[S.QW]!; p.x += e.x * k; p.y += e.y * k; p.z += e.z * k;
    p.qx = ca * qx + sa * qz; p.qy = ca * qy + sa * qw; p.qz = ca * qz - sa * qx; p.qw = ca * qw - sa * qy; // giro sobre la vertical del mundo
    p.steer = s[S.Steer]! + e.steer * k * k * k; p.rpm = s[S.Rpm]! + e.rpm * k; p.flags = s[S.Flags]!; p.progress = s[S.Progress]! + Math.hypot(p.vx, p.vz) * dt * (s[S.Progress]! > 0 ? 1 : 0); p.gas = s[S.Gas]!; p.gear = s[S.Gear]!; p.slip = s[S.Slip]!; p.slipFront = s[S.SlipFront]!; return true;
  }
}
const heading = (p: Pose): number => Math.atan2(2 * (p.qx * p.qz + p.qw * p.qy), 1 - 2 * (p.qx * p.qx + p.qy * p.qy)), wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
