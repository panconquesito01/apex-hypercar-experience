import type RAPIER from '@dimforge/rapier3d-compat';
import { clamp, damp, lerp, smoothstep } from '@/shared/random';
import type { DriveSpec } from '@/vehicles/config/specs';
import { Surface, newHit, type GroundHit, type RoadNetwork } from '@/world/roads/RoadNetwork';
import type { PhysicsWorld } from './PhysicsWorld';

export interface VehicleShape { wheels: { x: number; y: number; z: number; radius: number }[]; half: { x: number; y: number; z: number }; centerZ: number; wheelbase: number; track: number }
export interface DriveInput { throttle: number; brake: number; steer: number; handbrake: boolean; nitro: boolean }
export interface Assists { tc: boolean; abs: boolean; stability: number; auto: boolean }
export const DEFAULT_ASSISTS: Assists = { tc: true, abs: true, stability: 0.6, auto: true };
export interface WheelState { comp: number; ground: boolean; slip: number; spin: number; omega: number; x: number; y: number; z: number; load: number; surface: Surface; hit: GroundHit }
const G = 9.81, SURF: Record<number, { mu: number; drag: number }> = { [Surface.Asphalt]: { mu: 1, drag: 0 }, [Surface.Walk]: { mu: 0.94, drag: 0 }, [Surface.Terrain]: { mu: 0.55, drag: 1.4 } };

/** Mordida del freno: cuánto supera la frenada al agarre lateral. Es el valor arcade que permite frenar tarde y fuerte sin quitar dirección. */
const BITE = 1.85;

/** Vehículo de cuatro ruedas con suspensión, elipse de fricción, transferencia de carga y ayudas. Determinista a paso fijo. */
export class VehicleBody {
  readonly body: RAPIER.RigidBody; readonly input: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false }; assists: Assists = { ...DEFAULT_ASSISTS };
  readonly wheels: WheelState[]; spec: DriveSpec; wetness = 0; gripScale = 1; powerScale = 1;
  gear = 1; rpm = 900; nitro = 1; nitroActive = false; boost = 0; steerAngle = 0; speed = 0; forward = 0; lateral = 0; slip = 0; drifting = false; driftAngle = 0; steerLimit = 0.5; airborne = false; airTime = 0; shifting = 0; upright = 1; /** Aceleración a lo largo del auto (m/s²). */ accel = 0; surface: Surface = Surface.Asphalt; throttleOut = 0;
  readonly pos = { x: 0, y: 0, z: 0 }; readonly rot = { x: 0, y: 0, z: 0, w: 1 }; readonly prevPos = { x: 0, y: 0, z: 0 }; readonly prevRot = { x: 0, y: 0, z: 0, w: 1 }; readonly vel = { x: 0, y: 0, z: 0 }; readonly ang = { x: 0, y: 0, z: 0 }; heading = 0;
  private readonly corner = newHit(); private reverseHold = 0; private stopped = false; private driftDir = 0; /** Segundos seguidos derrapando y empuje pendiente al salir. */ driftTime = 0; private kick = 0; private power = 0; private idle = 0; private course = 0; private courseRate = 0; private courseOk = false;
  constructor(private readonly physics: PhysicsWorld, private readonly net: RoadNetwork, readonly shape: VehicleShape, spec: DriveSpec) {
    this.spec = spec; const h = shape.half, m = spec.mass; this.body = physics.createCar(m, { x: 0, y: spec.comHeight, z: 0 }, { x: (m / 12) * (4 * h.y * h.y + 4 * h.z * h.z) * 1.05, y: (m / 12) * (4 * h.x * h.x + 4 * h.z * h.z) * 1.05, z: (m / 12) * (4 * h.x * h.x + 4 * h.y * h.y) * 1.5 }, { x: h.x, y: h.y - 0.1, z: h.z }, { y: h.y + 0.12, z: shape.centerZ });
    this.wheels = shape.wheels.map(() => ({ comp: 0, ground: false, slip: 0, spin: 0, omega: 0, x: 0, y: 0, z: 0, load: 0, surface: Surface.Asphalt, hit: newHit() }));
  }
  /** 0..1: aturdimiento tras un golpe. Mientras dura, el auto obedece a la inercia y no al control de estabilidad. */
  shock = 0; /** Cambio de velocidad por contacto en el último paso (m/s, mundo). */ readonly jolt = { x: 0, y: 0, z: 0, v: 0 }; /** 0..1: parte del golpe que el auto se come sin inmutarse (pesa más en cámara lenta). */ heft = 0; private readonly expect = { x: 0, y: 0, z: 0, ok: false };
  get mass(): number { return this.spec.mass; }
  teleport(x: number, y: number, z: number, heading: number, speed = 0): void {
    const s = Math.sin(heading / 2), c = Math.cos(heading / 2), b = this.body; b.setTranslation({ x, y: y + 0.02, z }, true); b.setRotation({ x: 0, y: s, z: 0, w: c }, true); b.setLinvel({ x: Math.sin(heading) * speed, y: 0, z: Math.cos(heading) * speed }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.resetForces(true); b.resetTorques(true); this.gear = 1; this.steerAngle = 0; this.slip = 0; this.drifting = false; this.driftDir = this.driftTime = this.kick = this.idle = this.courseRate = this.reverseHold = this.shock = 0; this.expect.ok = false; this.courseOk = this.stopped = false; this.airTime = 0; for (const w of this.wheels) { w.comp = 0; w.slip = 0; } this.read(); Object.assign(this.prevPos, this.pos); Object.assign(this.prevRot, this.rot);
  }
  read(): void { const b = this.body, p = b.translation(), r = b.rotation(), v = b.linvel(), w = b.angvel(); Object.assign(this.pos, { x: p.x, y: p.y, z: p.z }); Object.assign(this.rot, { x: r.x, y: r.y, z: r.z, w: r.w }); Object.assign(this.vel, { x: v.x, y: v.y, z: v.z }); Object.assign(this.ang, { x: w.x, y: w.y, z: w.z });
    // Lo que no explican las fuerzas propias es un golpe.
    const e = this.expect, j = this.jolt; if (!e.ok) { j.v = 0; return; } e.ok = false; j.x = v.x - e.x; j.y = v.y - e.y; j.z = v.z - e.z; j.v = Math.hypot(j.x, j.z); if (j.v > 3) this.shock = Math.max(this.shock, clamp((j.v - 1.5) / 8, 0.2, 1)); // un roce no quita el control
    if (this.heft > 0 && j.v > 0.3) { const k = this.heft; v.x = this.vel.x = e.x + j.x * (1 - k); v.z = this.vel.z = e.z + j.z * (1 - k); b.setLinvel(v, true); } this.heft = 0;
    const was = Math.hypot(e.x, e.z), now = Math.hypot(v.x, v.z); if (was - now > 3 && v.y > 1.5) { v.y = this.vel.y = Math.max(1.5, v.y * (now / was) * 0.8); b.setLinvel(v, true); } // trepando una ladera, un árbol detiene también la subida
    if (j.y > 0.4) { v.y = this.vel.y = e.y + 0.4 + (j.y - 0.4) * 0.12; b.setLinvel(v, true); } // el choque empuja, no lanza hacia arriba
  }
  /** Golpe contra un objeto suelto de masa `mass` en un punto: el auto pierde el impulso que se lleva el objeto. */
  strike(x: number, z: number, mass: number): void { const m = this.spec.mass, k = -(mass / (mass + m)) * m, P = this.pos, V = this.vel; this.body.applyImpulseAtPoint({ x: V.x * k, y: 0, z: V.z * k }, { x, y: P.y + this.spec.comHeight, z }, true); }
  /** Golpe contra el auto de otro jugador, que en este equipo es una caja que no cede: se reparte como entre dos autos y no levanta ni voltea. */
  shareBlow(): void { this.heft = Math.max(this.heft, 0.5); const w = this.body.angvel(), k = 0.35; this.body.setAngvel({ x: w.x * k, y: w.y * 0.7, z: w.z * k }, true); const v = this.body.linvel(); if (v.y > 0.6) this.body.setLinvel({ x: v.x, y: 0.6, z: v.z }, true); }
  savePrevious(): void { Object.assign(this.prevPos, this.pos); Object.assign(this.prevRot, this.rot); }
  /** Corte de encendido: por encima del régimen máximo de la marcha no hay tracción. */
  private revLimit(v: number): number { const g = this.spec.gears; return this.gear >= g.length ? 1 : 1 - smoothstep(1, 1.04, v / g[Math.max(1, this.gear) - 1]!); }
  /** Fuerza motriz máxima a una velocidad dada (N), antes del límite de adherencia. */
  private engineForce(v: number, dt: number): number {
    const s = this.spec, top = s.gears[clamp(this.gear, 1, s.gears.length) - 1]!, r = clamp(v / top, 0, 1.2), one = s.gears.length === 1; const target = s.idle + (s.maxRpm - s.idle) * Math.min(1, Math.max(r, this.input.throttle * (this.airborne ? 0.9 : 0.24 * (1 - r)))); this.rpm = damp(this.rpm, target, this.shifting > 0 ? 9 : 16, dt);
    const Q = s.induction; /* sin turbo ni compresor no hay presión: ni empuje, ni manómetro, ni soplido */ this.boost = Q.gain ? damp(this.boost, this.throttleOut * smoothstep(Q.from, Q.from + 0.3, this.rpm / s.maxRpm), this.throttleOut > 0.1 ? Q.rate : 7, dt) : 0; const x = this.rpm / s.maxRpm, curve = one ? 1 : clamp(0.62 + 0.55 * Math.sin(Math.PI * clamp(x / (s.torquePeak * 2), 0, 1)) - 0.25 * smoothstep(0.93, 1.02, x), 0.3, 1.05);
    const p = s.power * curve * (1 - Q.gain * (1 - this.boost)) * this.powerScale * (this.nitroActive ? 1.42 : 1); return Math.min(p / Math.max(v, 9), s.mass * 14) * this.revLimit(v);
  }
  private transmission(v: number, dt: number): void {
    const s = this.spec, n = s.gears.length; if (this.shifting > 0) { this.shifting -= dt; return; } if (!this.assists.auto || this.gear < 1) return;
    if (this.gear < n && v > s.gears[this.gear - 1]! * 0.965) this.shift(1); else if (this.gear > 1 && v < s.gears[this.gear - 2]! * (this.throttleOut > 0.85 ? 0.74 : 0.58)) this.shift(-1);
  }
  shift(d: 1 | -1): void { const g = this.gear + d; if (g < 1 || g > this.spec.gears.length || this.shifting > 0) return; if (d < 0 && this.forward > this.spec.gears[g - 1]! * 1.02) return; this.gear = g; this.shifting = this.spec.shiftTime; }

  /** Aplica fuerzas para un paso fijo. Llamar antes de PhysicsWorld.step(). */
  update(dt: number): void {
    this.read(); const b = this.body, s = this.spec, I = this.input, q = this.rot, m = s.mass, P = this.pos, V = this.vel, W = this.ang; b.resetForces(true); b.resetTorques(true);
    const rx = 1 - 2 * (q.y * q.y + q.z * q.z), ry = 2 * (q.x * q.y + q.w * q.z), rz = 2 * (q.x * q.z - q.w * q.y), ux = 2 * (q.x * q.y - q.w * q.z), uy = 1 - 2 * (q.x * q.x + q.z * q.z), uz = 2 * (q.y * q.z + q.w * q.x), fx = 2 * (q.x * q.z + q.w * q.y), fy = 2 * (q.y * q.z - q.w * q.x), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const cx = P.x + ux * s.comHeight, cy = P.y + uy * s.comHeight, cz = P.z + uz * s.comHeight; this.upright = uy; this.heading = Math.atan2(fx, fz); const v = V.x * fx + V.y * fy + V.z * fz, vl = V.x * rx + V.y * ry + V.z * rz; this.accel = damp(this.accel, clamp((v - this.forward) / dt, -40, 40), 18, dt); this.forward = v; this.lateral = vl; this.speed = Math.hypot(V.x, V.y, V.z); const av = Math.abs(v);
    { const y = W.x * ux + W.y * uy + W.z * uz, tx = W.x - ux * y, ty = W.y - uy * y, tz = W.z - uz * y, r = Math.hypot(tx, ty, tz); if (r > 2) { const q2 = 2 / r; W.x = ux * y + tx * q2; W.y = uy * y + ty * q2; W.z = uz * y + tz * q2; b.setAngvel(W, true); } } // tope de vuelco: tonelada y media no gira como un trompo
    let FX = 0, FY = 0, FZ = 0, TX = 0, TY = 0, TZ = 0; const add = (ax: number, ay: number, az: number, px: number, py: number, pz: number): void => { FX += ax; FY += ay; FZ += az; const ox = px - cx, oy = py - cy, oz = pz - cz; TX += oy * az - oz * ay; TY += oz * ax - ox * az; TZ += ox * ay - oy * ax; };
    // Mandos: detenido, pisar de nuevo el freno engrana reversa; si se venía frenando, espera un momento para poder parar del todo.
    let throttle = I.throttle, brake = I.brake; if (this.gear === -1) { if (I.throttle > 0.05 && v > -1.5) { this.gear = 1; this.reverseHold = 0; } else { throttle = I.brake; brake = I.throttle; } } else if (I.brake > 0.3 && I.throttle < 0.05 && av < 0.8) { this.reverseHold += dt; if (this.reverseHold > (this.stopped ? 0.03 : 0.38)) this.gear = -1; } else { this.reverseHold = 0; this.stopped = I.brake < 0.05 && av < 0.8; } const rev = this.gear === -1; if (!rev && v > 2) throttle *= 1 - brake; /* el freno manda sobre el gas */ if (this.assists.auto && this.gear === 0) this.gear = 1;
    if (!s.nitro) this.nitro = 0; this.nitroActive = I.nitro && s.nitro > 0 && this.nitro > 0.01 && throttle > 0.3 && !rev && !this.airborne; this.nitro = this.nitroActive ? Math.max(0, this.nitro - (dt * 0.19) / s.nitro) : !s.nitro ? 0 : Math.min(1, this.nitro + dt * (0.022 + (this.drifting ? (s.drifter ? 0.11 : 0.075) : 0) + (av > 55 ? 0.018 : 0)));
    this.shock = Math.max(0, this.shock - dt * 0.85); const loose = smoothstep(0, 0.55, this.shock);
    const rearSlide = I.handbrake && av > 4, turn = this.drifting || rearSlide || rev ? 1 : Math.max(Math.min(s.turn, 0.97), s.turn - 0.27 * smoothstep(45, 78, av)) /* a fondo pesa más: no va sobre rieles */, muBase = s.grip * this.gripScale * (1 - 0.3 * s.rough * this.wetness) * (1 - 0.48 * loose), muTurn = muBase * turn;
    // Dirección limitada por la adherencia disponible + contravolante asistido.
    const L = this.shape.wheelbase, geff = G + (0.45 * s.downforce * v * v) / m, want = I.steer, lim = clamp(Math.atan((L * muTurn * geff) / Math.max(v * v, 20)) * 1.12 + 0.068, 0.07, s.steer), _ = (this.steerLimit = lim), beta = av > 6 ? Math.atan2(vl, av) : 0; void _; this.driftAngle = beta; const slide = this.drifting && !rev, bite = 1 + brake * smoothstep(5, 15, av) * (0.62 - s.brakeFront) * 4; // freno atrás: el auto gira más al frenar
    // En derrape las ruedas delanteras apuntan hacia donde va el auto (contravolante) y el jugador abre o cierra desde ahí.
    const counter = rev ? 0 : slide ? clamp(beta, -s.steer * 1.05, s.steer * 1.05) : clamp(beta, -0.62, 0.62) * smoothstep(0.1, 0.3, Math.abs(beta)) * 0.85;
    this.steerAngle = damp(this.steerAngle, clamp((slide ? want * Math.min(lim, 0.13) : want * lim * bite) + counter, -s.steer * 1.15, s.steer * 1.15), Math.abs(want) > 0.02 ? lerp(15, 10, smoothstep(10, 70, av)) * s.response : 20 * s.response, dt);
    const cs = Math.cos(this.steerAngle), sn = Math.sin(this.steerAngle), sfx = fx * cs + rx * sn, sfy = fy * cs + ry * sn, sfz = fz * cs + rz * sn;
    if (!rev) this.transmission(Math.max(0, v), dt); this.throttleOut = this.shifting > 0 ? 0 : throttle * (1 - 0.6 * loose); const back = clamp(s.gears[0]! * 0.95, 17, 25); /* tope en reversa: 61–90 km/h según la primera marcha */ let drive = rev ? -Math.min((s.power * 0.7) / Math.max(av, 5), m * 8) * throttle * (1 - smoothstep(back * 0.9, back, av)) : this.engineForce(Math.max(0, v), dt) * this.throttleOut; if (rev) this.rpm = damp(this.rpm, s.idle + (s.maxRpm * 0.92 - s.idle) * Math.min(1, av / back), 10, dt);
    if (!rev && v > s.topSpeed * (this.nitroActive ? 1.07 : 1)) drive = 0; const engineBrake = throttle < 0.05 && av > 2 ? m * s.coast * Math.sign(v) : 0, brakeF = brake * m * G * s.brake * 1.1;
    const stat = (m * G) / 4, k = (stat / (s.travel * 0.36)) * s.spring, c = 2 * 0.62 * Math.sqrt(k * (m / 4)) * s.damping; let grounded = 0, slipMax = 0, roughAny: Surface = Surface.Asphalt; const rest = s.travel;
    const n = this.wheels, prevComp = [n[0]!.comp, n[1]!.comp, n[2]!.comp, n[3]!.comp];
    // Pase 1: suspensión.
    for (let i = 0; i < 4; i++) {
      const w = n[i]!, a = this.shape.wheels[i]!, top = a.y + 0.64 * rest; const wx = P.x + rx * a.x + ux * top + fx * a.z, wy = P.y + ry * a.x + uy * top + fy * a.z, wz = P.z + rz * a.x + uz * top + fz * a.z; w.x = wx; w.z = wz; this.net.ground(wx, wz, wy - a.radius, w.hit); const gap = (wy - w.hit.y) * Math.max(uy, 0.3) - a.radius, comp = clamp(rest - gap, 0, rest * 2.2); w.ground = gap < rest && uy > 0.25; w.surface = w.hit.kind;
      if (!w.ground) { w.comp = damp(w.comp, 0, 12, dt); w.load = 0; w.y = wy - Math.max(0, rest - w.comp); w.omega = damp(w.omega, i > 1 ? (this.throttleOut * 120 + v) / a.radius : v / a.radius, 3, dt); w.spin = (w.spin + w.omega * dt) % 6.2831853; w.slip *= 0.9; continue; }
      const rate = clamp((comp - prevComp[i]!) / dt, -4, 4), roll = (prevComp[i ^ 1]! - comp) * k * 0.42, bump = comp > rest * 1.25 ? (comp - rest * 1.25) * k * 5 : 0; const h = w.hit, away = V.x * h.nx + V.y * h.ny + V.z * h.nz; /* si ya se separa del suelo, el resorte no lo dispara */ const N = clamp(k * comp + c * rate + bump - roll, 0, rate < -0.5 ? stat * 1.7 : lerp(m * G * 3.4, stat * 1.7, smoothstep(0.3, 1.2, away))); w.comp = comp; w.load = N; grounded++; add(h.nx * N, h.ny * N, h.nz * N, wx - ux * (rest - comp), wy - uy * (rest - comp), wz - uz * (rest - comp)); w.y = w.hit.y; if (w.surface > roughAny) roughAny = w.surface;
    }
    if (this.nitroActive && v < s.topSpeed * 1.07) { const push = m * 3.2 * (s.nitroPush ?? 1) * this.revLimit(v); add(fx * push, fy * push, fz * push, cx, cy, cz); }
    // Salida limpia de un derrape largo: al recuperar agarre con el gas a fondo, el auto sale disparado.
    if (this.drifting) { this.driftTime += dt; this.kick = Math.min(1.1, this.driftTime * 0.5); } else { if (this.kick > 0 && this.driftTime > 0.9 && throttle > 0.6 && Math.abs(beta) < 0.16 && v < s.topSpeed) { this.kick -= dt; add(fx * m * 2.4, fy * m * 2.4, fz * m * 2.4, cx, cy, cz); if (this.kick <= 0) this.driftTime = 0; } else { this.driftTime = this.kick = 0; } }
    this.airborne = grounded === 0; this.airTime = this.airborne ? this.airTime + dt : 0; this.surface = roughAny;
    // Pase 2: neumáticos.
    for (let i = 0; i < 4; i++) {
      const w = n[i]!; if (!w.ground) continue; const h = w.hit, front = i < 2, a = this.shape.wheels[i]!, dx0 = front ? sfx : fx, dy0 = front ? sfy : fy, dz0 = front ? sfz : fz, dn = dx0 * h.nx + dy0 * h.ny + dz0 * h.nz; let dx = dx0 - h.nx * dn, dy = dy0 - h.ny * dn, dz = dz0 - h.nz * dn; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      const lx = h.ny * dz - h.nz * dy, ly = h.nz * dx - h.nx * dz, lz = h.nx * dy - h.ny * dx; const px = w.x, py = w.hit.y, pz = w.z, ox = px - cx, oy = py - cy, oz = pz - cz, vx = V.x + W.y * oz - W.z * oy, vy = V.y + W.z * ox - W.x * oz, vz = V.z + W.x * oy - W.y * ox; const vf = vx * dx + vy * dy + vz * dz, vs = vx * lx + vy * ly + vz * lz;
      const sf = SURF[w.surface]!, down = (s.downforce * v * v) / 4, N = w.load + down * 0.2, mu = muBase * (1 - (1 - sf.mu) * s.rough) * (front ? 1 : 1.04), cap = mu * N; const share = rev ? 0.25 : front ? s.frontDrive / 2 : (1 - s.frontDrive) / 2; let fl = drive * share; const bb = brakeF * (front ? s.brakeFront : 1 - s.brakeFront) * 0.5 + Math.abs(engineBrake) * (front ? 0 : 0.5); const stop = (Math.abs(vf) * m) / 4 / dt; let br = Math.min(bb, stop); let locked = false;
      if (!front && rearSlide) { br = Math.min(cap * lerp(1.7, 0.62, Math.min(1, Math.abs(I.steer) * 2)), stop); /* en recta frena de verdad; cruzado, suelta la cola */ locked = true; fl *= 0.55; } if (this.assists.abs || !brake) br = Math.min(br * BITE, cap * BITE); else if (br * 1.3 > cap) { br = cap * 1.25; locked = true; } if (this.assists.tc && !this.drifting && !rearSlide && Math.abs(fl) > cap * 0.94) fl = cap * 0.94 * Math.sign(fl);
      const spin = Math.max(0, Math.abs(fl) / Math.max(cap, 1) - 1), scrub = brake > 0.5 && !rev ? smoothstep(0.55, 1.1, br / Math.max(cap, 1)) * smoothstep(5, 14, Math.abs(vf)) * (front ? 0.52 : 0.34) : 0; fl -= br * Math.sign(vf); // Curva lateral: pico ~7.5° y caída suave.
      const alpha = Math.atan2(vs, Math.max(Math.abs(vf), 2.5)), x = Math.abs(alpha) / 0.13, curve = x < 1 ? x * (1.5 - 0.5 * x * x) : Math.max(0.8, 1 - 0.085 * (x - 1)); let mlat = curve; if (!front && rearSlide) mlat *= 0.42; if (!front && this.drifting) mlat *= s.drifter ? 0.8 : 0.94; let fs = -Math.sign(vs) * Math.min(mlat * cap * turn, (Math.abs(vs) * m) / 4 / dt * 0.62); if (locked && front) fs *= 0.4;
      const lim = brake > 0.1 && !rearSlide ? cap * lerp(1, BITE + 0.04, brake) : !front && rearSlide ? cap * lerp(1.75, 1, Math.min(1, Math.abs(I.steer) * 2)) : cap; if (lim > cap) { const side = cap * turn * (front ? 1 - 0.2 * brake : 1.06); /* la cola no cede: frenar en curva no la suelta */ fs = clamp(fs, -side, side); } /* frenar en curva: reparte entre las dos cosas */ const fe = fs / turn, tot = Math.hypot(fl, fe); if (tot > lim) { const keep = Math.max(0, lim * lim - Math.min(fe * fe, lim * lim * 0.9)); const flc = clamp(fl, -Math.sqrt(keep), Math.sqrt(keep)); if (Math.abs(fl) > Math.abs(flc) && !this.assists.tc && !front) fs *= 0.86; fl = flc; }
      fl -= vf * sf.drag * (m / 1000) * 55 * 0.25; if (w.surface === Surface.Terrain && h.ny < 0.88 && dy * vf > 0) fl -= Math.sign(vf) * Math.min((m / 4) * 34 * smoothstep(0.88, 0.62, h.ny) * smoothstep(3, 14, Math.abs(vf)), stop); /* un talud muy parado frena al que intenta treparlo: no es una rampa */ const sl = clamp((Math.abs(alpha) - 0.13) * 2.6, 0, 1) * smoothstep(3, 9, Math.hypot(vf, vs)) + clamp(spin, 0, 1) * 0.9 + (locked ? smoothstep(2, 8, Math.abs(vf)) * 0.8 : 0); w.slip = damp(w.slip, clamp(Math.max(sl, scrub), 0, 1), 14, dt); slipMax = Math.max(slipMax, w.slip); w.omega = locked ? 0 : (vf / a.radius) * (1 + spin * 0.6) + (spin > 0 ? spin * 18 : 0); w.spin = (w.spin + w.omega * dt) % 6.2831853;
      add(dx * fl + lx * fs, dy * fl + ly * fs, dz * fl + lz * fs, px + ux * s.comHeight * 0.42, py + uy * s.comHeight * 0.42, pz + uz * s.comHeight * 0.42); // punto elevado: menos vuelco, estilo arcade
    }
    this.slip = slipMax; this.updateDrift(dt, grounded > 1 && (this.drifting ? v > 1 && Math.hypot(V.x, V.z) > 6 : v > 8) && !rev && loose < 0.6, rearSlide, beta, V.x, V.z);
    // Aerodinámica: arrastre calibrado para que potencia = arrastre a velocidad punta.
    const drag = (s.power * 0.92) / s.topSpeed ** 3, sp = this.speed; FX -= V.x * sp * drag; FY -= V.y * sp * drag * 0.4; FZ -= V.z * sp * drag; if (grounded) { const d = s.downforce * v * v * 0.55; FX -= ux * d; FY -= uy * d; FZ -= uz * d; }
    // Guiñada: con agarre, sigue al volante sin pasarse; en derrape, sostiene el ángulo que piden volante y acelerador.
    if (grounded > 1) {
      const yaw = W.x * ux + W.y * uy + W.z * uz, Iy = b.principalInertia().y, ab = Math.abs(beta); let t: number;
      if (this.drifting) { // El derrape cierra la curva: empuje hacia adentro, perpendicular a la marcha.
        const h = Math.hypot(V.x, V.z) || 1, keep = v < s.topSpeed && throttle > 0.6 ? m * 1.7 * clamp(s.power / m / 224, 0.3, 1) * smoothstep(0.15, 0.35, ab) : 0, /* con gas, el derrape conserva el impulso según la potencia */ push = m * G * muBase * s.driftPush * clamp(I.steer * this.driftDir, 0, 1) * smoothstep(0.12, 0.4, ab) * this.driftDir; FX += (V.z / h) * push + (V.x / h) * keep; FZ -= (V.x / h) * push - (V.z / h) * keep; const goal = this.driftTarget(I.steer, throttle, rearSlide), past = Math.max(0, -beta * this.driftDir - goal), top = rearSlide ? 14 : 9 + (s.drifter ? 2 : 0) + smoothstep(0.02, 0.2, past) * 16; /* pasado del ángulo, el auto se recoge con más fuerza: sin trompos */ t = clamp((this.courseRate + (beta + this.driftDir * goal) * (rearSlide && past === 0 ? Math.min(s.driftRate * (s.drifter ? 1.25 : 1.55), 7) : s.driftRate) - yaw) * (rearSlide ? 14 : 11 + 8 * smoothstep(0.02, 0.2, past)), -top, top);
      } else { const limY = (bite * muTurn * geff) / Math.max(av, 5), ty = clamp((v * Math.tan(this.steerAngle)) / L, -limY, limY), over = yaw * ty < 0 || Math.abs(yaw) > Math.abs(ty); t = clamp((ty - yaw) * lerp(1.2, over ? 30 : 8 * s.response, this.assists.stability) * smoothstep(3, 14, av), -7, 7); }
      t *= Iy * (1 - 0.95 * loose); TX += ux * t; TY += uy * t; TZ += uz * t;
    }
    if (this.airborne) { FY -= m * G * 1.4 * smoothstep(0.03, 0.15, this.airTime); TY -= W.y * m * 0.25; } // en el aire cae con más peso
    if (grounded < 3) { const lvl = m * 1.7 * (uy > -0.5 ? 16 : 4), dmp = m * 1.7 * 4; TX += -uz * lvl - W.x * dmp; TZ += ux * lvl - W.z * dmp; } // busca caer sobre las ruedas
    // Esquinas del chasis contra el suelo analítico: vuelcos y bajos.
    const H = this.shape.half; for (let i = 0; i < 8; i++) { const lx = (i & 1 ? 1 : -1) * H.x * 0.9, ly = i & 2 ? H.y * 2 : 0.1, lz = (i & 4 ? 1 : -1) * H.z * 0.92 + this.shape.centerZ, px = P.x + rx * lx + ux * ly + fx * lz, py = P.y + ry * lx + uy * ly + fy * lz, pz = P.z + rz * lx + uz * ly + fz * lz; const g = this.net.ground(px, pz, py + 0.4, this.corner), pen = g.y - py, bank = pen > 0.6 ? 7 : 0; if (pen <= 0) continue; const ox = px - cx, oy = py - cy, oz = pz - cz, vx = V.x + W.y * oz - W.z * oy, vy = V.y + W.z * ox - W.x * oz, vz = V.z + W.x * oy - W.y * ox, N = clamp((Math.min(pen * 5, 1.4) - vy) * m * 30, 0, m * 60), fr = Math.min(0.35 * N, Math.hypot(vx, vz) * m * 2) + bank * Math.hypot(vx, vz) * m, hv = Math.hypot(vx, vz) || 1; add((-vx / hv) * fr, N - bank * Math.max(0, vy - 1.4) * m, (-vz / hv) * fr, px, py, pz); /* un talud frena en todas direcciones */ }
    b.addForce({ x: FX, y: FY, z: FZ }, true); b.addTorque({ x: TX, y: TY, z: TZ }, true); const E = this.expect; E.x = V.x + (FX / m) * dt; E.y = V.y + (FY / m - G) * dt; E.z = V.z + (FZ / m) * dt; E.ok = true;
  }
  /** Entra con freno de mano y volante, o si la cola ya se fue; sale al enderezar, contravolantear o soltar el volante. */
  private updateDrift(dt: number, able: boolean, handbrake: boolean, beta: number, vx: number, vz: number): void {
    const c = Math.atan2(vx, vz), d = Math.atan2(Math.sin(c - this.course), Math.cos(c - this.course)); this.course = c; this.courseRate = this.courseOk && able ? damp(this.courseRate, clamp(d / dt, -2.5, 2.5), 10, dt) : 0; this.courseOk = able;
    const want = this.input.steer, ab = Math.abs(beta); if (!able) { this.drifting = false; return; }
    if (this.spec.drifter && !handbrake) {
      // Preparado para drift: a fondo con el volante cruzado, o tocando el freno al entrar, la cola se va sola. Cambiar de lado enlaza sin perder el derrape.
      const hold = !this.drifting && Math.abs(want) > 0.8 && (this.input.throttle > 0.85 || this.input.brake > 0.3) && this.speed < 62; this.power = hold ? this.power + dt * (this.input.brake > 0.3 ? 2 : 1) : 0;
      if (this.power > 0.3) { this.drifting = true; this.driftDir = Math.sign(want); this.idle = 0; this.power = 0; return; }
      if (this.drifting && want * this.driftDir < -0.45 && this.input.throttle > 0.3 && ab > 0.12) { this.driftDir = Math.sign(want); this.idle = 0; return; }
    }
    if (handbrake && Math.abs(want) > 0.25) { this.drifting = true; this.driftDir = Math.sign(want); this.idle = 0; return; }
    if (!this.drifting) { if (ab > 0.24) { this.drifting = true; this.driftDir = -Math.sign(beta); this.idle = 0; } return; }
    // Enlace: un auto de tracción trasera con la cola viva pasa al otro lado si se sostiene el volante contrario con gas. Un toque corto solo lo endereza.
    if (!this.spec.drifter && this.spec.frontDrive < 0.5 && this.spec.driftRate >= 4 && want * this.driftDir < -0.85 && this.input.throttle > 0.7 && this.driftTime > 0.7 && ab < 0.12 && this.speed > 12) { this.driftDir = Math.sign(want); this.idle = 0; this.driftTime = 0.3; return; }
    this.idle = want * this.driftDir > 0.15 || handbrake ? 0 : this.idle + dt; if (ab < 0.1 ? this.idle > 0.05 : this.idle > 1.2 && ab < 0.2) this.drifting = false;
  }
  /** Ángulo de derrape buscado (rad): más volante y más acelerador, más ángulo. Nunca llega a trompo. */
  private driftTarget(steer: number, throttle: number, handbrake: boolean): number { const into = steer * this.driftDir, A = this.spec.driftAngle * (this.spec.drifter ? lerp(1, 0.8, smoothstep(26, 50, this.speed)) : 1); return into > 0.05 ? Math.min(this.spec.drifter ? (handbrake ? 1.02 : 0.96) : handbrake ? 0.76 : 0.74, (0.17 + (A - 0.17) * into + (handbrake ? 0.12 : 0)) * lerp(handbrake ? 0.8 : 0.55, 1.05, throttle) + (handbrake ? 0.1 : 0)) : 0.08 * (1 + Math.max(-1, into)); }
  dispose(): void { this.physics.remove(this.body); }
}
