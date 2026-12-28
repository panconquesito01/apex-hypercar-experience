import { S } from './protocol';
export interface Pose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number; steer: number; rpm: number; flags: number; progress: number }
const KEEP = 24, EXTRAPOLATE = 250, JUMP = 30;

/** Reproduce el movimiento de otro jugador un instante en el pasado para que la red irregular no se note. */
export class SnapshotBuffer {
  private readonly list: number[][] = []; private offset = Infinity; private jitter = 20; private lastAt = -Infinity; private lag = NaN; private at = -Infinity; /** Cambia con cada salto brusco (reaparición). */ jumps = 0;
  readonly pose: Pose = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, steer: 0, rpm: 0, flags: 0, progress: 0 };
  push(s: number[], now: number): void {
    const last = this.list[this.list.length - 1]; if (last && s[S.T]! <= last[S.T]!) return; const o = now - s[S.T]!;
    // El menor retraso visto define el reloj del emisor; sube despacio por si los relojes derivan.
    this.jitter += (Math.min(200, Math.max(0, o - Math.min(o, this.offset))) - this.jitter) * 0.08; this.offset = Math.min(o, this.offset + 0.25);
    if (last && Math.hypot(s[S.X]! - last[S.X]!, s[S.Z]! - last[S.Z]!) > JUMP) { this.list.length = 0; this.jumps++; }
    this.list.push(s); if (this.list.length > KEEP) this.list.shift(); this.lastAt = now;
  }
  age(now: number): number { return now - this.lastAt; }
  get delay(): number { return 80 + Math.min(150, this.jitter * 2.5); }
  /** Diferencia entre este reloj y el instante reproducido. Se corrige a lo sumo un 8 %: un ajuste de golpe se vería como un tirón. */
  private playhead(now: number): number {
    const want = this.offset + this.delay, dt = now - this.at; if (!Number.isFinite(this.lag) || Math.abs(want - this.lag) > 300) this.lag = want; else if (dt > 0) this.lag += Math.max(-dt * 0.08, Math.min(dt * 0.08, want - this.lag)); this.at = Math.max(this.at, now); return this.lag;
  }
  /** false mientras no haya datos. */
  sample(now: number): boolean {
    const L = this.list, n = L.length; if (!n) return false; const t = now - this.playhead(now), p = this.pose; let i = n - 1; while (i > 0 && L[i]![S.T]! > t) i--;
    const a = L[i]!, b = L[i + 1]; 
    if (!b || t < a[S.T]!) { const dt = Math.min(EXTRAPOLATE, Math.max(0, t - a[S.T]!)) / 1000; this.copy(a, p); p.x += a[S.VX]! * dt; p.y += a[S.VY]! * dt; p.z += a[S.VZ]! * dt; return true; }
    const h = (b[S.T]! - a[S.T]!) / 1000, u = (t - a[S.T]!) / 1000 / h, u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2, mix = (k: S): number => a[k]! + (b[k]! - a[k]!) * u, her = (k: S, v: S): number => h0 * a[k]! + h1 * h * a[v]! + h2 * b[k]! + h3 * h * b[v]!;
    this.copy(u < 0.5 ? a : b, p); p.x = her(S.X, S.VX); p.y = her(S.Y, S.VY); p.z = her(S.Z, S.VZ); p.vx = mix(S.VX); p.vy = mix(S.VY); p.vz = mix(S.VZ); p.steer = mix(S.Steer); p.rpm = mix(S.Rpm); p.progress = mix(S.Progress);
    const d = a[S.QX]! * b[S.QX]! + a[S.QY]! * b[S.QY]! + a[S.QZ]! * b[S.QZ]! + a[S.QW]! * b[S.QW]!, g = d < 0 ? -1 : 1, q = [S.QX, S.QY, S.QZ, S.QW].map((k) => a[k]! * (1 - u) + b[k]! * g * u), l = Math.hypot(...q) || 1; p.qx = q[0]! / l; p.qy = q[1]! / l; p.qz = q[2]! / l; p.qw = q[3]! / l; return true;
  }
  private copy(s: number[], p: Pose): void { p.x = s[S.X]!; p.y = s[S.Y]!; p.z = s[S.Z]!; p.qx = s[S.QX]!; p.qy = s[S.QY]!; p.qz = s[S.QZ]!; p.qw = s[S.QW]!; p.vx = s[S.VX]!; p.vy = s[S.VY]!; p.vz = s[S.VZ]!; p.steer = s[S.Steer]!; p.rpm = s[S.Rpm]!; p.flags = s[S.Flags]!; p.progress = s[S.Progress]!; }
}
