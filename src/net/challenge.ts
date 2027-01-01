/** APEX CHALLENGES: retos entre jugadores de una misma partida abierta. Lógica pura del servidor; el cliente solo pide y muestra.
 *  El servidor decide quién puede, cuándo se sale, por qué controles pasó cada quien, quién ganó y cuánto paga. */
import type { VehicleBuild } from '@/shared/contracts';
import { CLOCK_WRAP, S } from './protocol.ts';

export type DuelPhase = 'INVITED' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'COUNTDOWN' | 'RACING' | 'FINISHED' | 'CANCELLED' | 'EXPIRED' | 'DISCONNECTED';
/** IDLE y DRAFT solo existen en la pantalla de quien arma el reto. */
export type DuelStage = DuelPhase | 'IDLE' | 'DRAFT';
export interface DuelSpec {
  /** Salida, puntos intermedios y meta, ya sobre la calle. */ pts: [number, number][]; /** Trazado marcado, o cada quien elige por dónde. */ rule: 'fixed' | 'free';
  /** Vuelve a la salida: con una vuelta es ida y vuelta; con más, circuito. */ loop: boolean; laps: number; /** Desempeño máximo; 999 = sin límite. */ maxPi: number; nitro: boolean; traffic: boolean; collisions: boolean; /** Retados. */ who: number[];
  /** Controles en orden: x, z y hacia dónde se cruzan (0,0 = basta con llegar). El último es la meta. */ cps: [number, number, number, number][]; /** Metros de una vuelta. */ length: number;
}
export type DuelOut = '' | 'abandono' | 'tiempo' | 'posiciones' | 'auto';
export interface Duelist { id: number; name: string; vehicle: string; pi: number | null; answer: 'yes' | 'wait' | 'no'; ready: boolean; /** Controles superados. */ cp: number; /** Segundos; null = no llegó. */ time: number | null; out: DuelOut; reward: number; /** Lugar final. */ place: number }
export interface DuelView { id: string; phase: DuelPhase; by: number; spec: DuelSpec; racers: Duelist[]; /** Hora de salida en el reloj del servidor. */ at: number; /** Segundos para contestar. */ left: number; reason: string; /** Cuántas veces se pagó ya a este grupo en la última hora. */ paid: number }
export type DuelAsk = { t: 'challenge:create'; spec: DuelSpec } | { t: 'challenge:accept'; id: string } | { t: 'challenge:decline'; id: string; /** Quiere otra ruta. */ change?: boolean } | { t: 'challenge:cancel'; id: string } | { t: 'challenge:ready'; id: string } | { t: 'challenge:rematch'; id: string };
export type DuelSay = { t: 'challenge:state'; c: DuelView } | { t: 'challenge:invite'; c: DuelView } | { t: 'challenge:countdown'; id: string; at: number } | { t: 'challenge:start'; id: string } | { t: 'challenge:checkpoint' | 'challenge:finish'; id: string; who: number; cp: number; time: number } | { t: 'challenge:results'; c: DuelView } | { t: 'challenge:error'; text: string };

export const ANSWER_S = 30, LOAD_S = 60, COUNT_MS = 4500, AFTER_FIRST_S = 45, MAX_POINTS = 8, MAX_LAPS = 5, MIN_M = 500, MAX_M = 30_000;
const GAP_S = 4, PER_MINUTE = 6, /** 612 km/h: más que el auto más rápido con nitro y de bajada. */ TOP = 170, KEEP_S = 120, PAY_WINDOW = 3600e3, PAY_STEPS = [1, 0.5, 0.25];
const over = (p: DuelPhase): boolean => p === 'FINISHED' || p === 'CANCELLED' || p === 'EXPIRED' || p === 'DISCONNECTED', fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5;
/** Lo que llega de un cliente, comprobado campo por campo. null = no sirve. */
export function cleanSpec(v: unknown): DuelSpec | null {
  const q = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, list = (x: unknown, n: number, lo: number, hi: number): number[][] | null => (Array.isArray(x) && x.length >= lo && x.length <= hi && x.every((p) => Array.isArray(p) && p.length === n && p.every(fin)) ? (x as number[][]).map((p) => p.map((k) => Math.round(k * 100) / 100)) : null);
  const pts = list(q.pts, 2, 2, MAX_POINTS) as [number, number][] | null, cps = list(q.cps, 4, 1, 150) as DuelSpec['cps'] | null, who = Array.isArray(q.who) ? [...new Set(q.who.filter((n): n is number => Number.isInteger(n)))].slice(0, 7) : []; if (!pts || !cps || !who.length || !fin(q.length)) return null;
  const loop = q.loop === true, laps = loop ? Math.min(MAX_LAPS, Math.max(1, Math.floor(fin(q.laps) ? q.laps : 1))) : 1; let d = 0, a: readonly number[] = pts[0]!; for (const c of cps) { d += Math.hypot(c[0] - a[0]!, c[1] - a[1]!); a = c; }
  // La distancia declarada no puede ser menor que unir los controles en línea recta, y la meta tiene que estar donde se dijo.
  const end = cps.at(-1)!, goal = loop ? end : pts.at(-1)!; if (q.length < d * 0.98 - 20 || q.length * laps < MIN_M || q.length * laps > MAX_M || Math.hypot(end[0] - goal[0], end[1] - goal[1]) > 80) return null;
  return { pts, cps, who, loop, laps, length: q.length, rule: q.rule === 'free' ? 'free' : 'fixed', maxPi: Math.min(999, Math.max(100, Math.floor(fin(q.maxPi) ? q.maxPi : 999))), nitro: q.nitro !== false, traffic: q.traffic === true, collisions: q.collisions !== false };
}
/** Momento (0..1) del tramo a→b en que se cruza el control; null = no lo cruzó. */
export function crossing(a: readonly number[], b: readonly number[], c: readonly [number, number, number, number]): number | null {
  const [x, z, hx, hz] = c; if (!hx && !hz) { const dx = b[0]! - a[0]!, dz = b[1]! - a[1]!, l = dx * dx + dz * dz, u = l ? Math.min(1, Math.max(0, ((x - a[0]!) * dx + (z - a[1]!) * dz) / l)) : 1; return Math.hypot(a[0]! + dx * u - x, a[1]! + dz * u - z) < 18 ? u : null; }
  const ra = (a[0]! - x) * hx + (a[1]! - z) * hz, rb = (b[0]! - x) * hx + (b[1]! - z) * hz; if (rb < 0 || ra > 30) return null; const u = ra >= 0 ? 0 : ra / (ra - rb), px = a[0]! + (b[0]! - a[0]!) * u, pz = a[1]! + (b[1]! - a[1]!) * u; return Math.abs((pz - z) * hx - (px - x) * hz) < 30 && rb < 60 ? u : null;
}
/** Premio por carrera: crece con la distancia y cae al repetir con la misma gente. */
export const duelPay = (meters: number, place: number, paid: number): number => Math.round((Math.min(6000, 1500 + (meters / 1000) * 700) * (place === 1 ? 1 : 0.4) * (PAY_STEPS[paid] ?? 0)) / 50) * 50;

export interface Seat { id: number; who: string; name: string; vehicle: string; build: VehicleBuild; onTrack: boolean }
export interface DuelDeps { now: () => number; seat: (id: number) => Seat | null; send: (id: number, m: DuelSay) => void; /** Índice de desempeño real de ese auto con esas piezas; null si el servidor no lo sabe. */ rate: (vehicle: string, b: VehicleBuild) => number | null; random: () => number }
interface Live { view: DuelView; since: number; first: number; track: Map<number, { x: number; z: number; t: number; bad: number; /** Dónde empezó. */ from: number[] }>; names: string }

/** Los retos de una sala. */
export class Duels {
  private readonly all = new Map<string, Live>(); private readonly asked = new Map<number, number[]>(); private n = 0;
  constructor(private readonly d: DuelDeps, /** Compartido entre salas: cambiar de sala no reinicia los premios. */ private readonly purse: Map<string, number[]> = new Map()) {}
  private of(id: number): Live | undefined { for (const l of this.all.values()) if (!over(l.view.phase) && l.view.racers.some((r) => r.id === id && r.answer !== 'no' && !r.out)) return l; return undefined; }
  /** ¿Está corriendo o por correr un reto? */ busy(id: number): boolean { return !!this.of(id); }
  private tell(l: Live, m: DuelSay, only?: (r: Duelist) => boolean): void { for (const r of l.view.racers) if (r.answer !== 'no' && (!only || only(r))) this.d.send(r.id, m); }
  private show(l: Live): void { l.view.left = l.view.phase === 'INVITED' || l.view.phase === 'ACCEPTED' ? Math.max(0, ANSWER_S - Math.floor((this.d.now() - l.since) / 1000)) : 0; this.tell(l, { t: 'challenge:state', c: l.view }); }
  private no(id: number, text: string): void { this.d.send(id, { t: 'challenge:error', text }); }
  private fits(s: Seat, max: number): string | null { const pi = this.d.rate(s.vehicle, s.build); return pi !== null && pi > max ? `El auto de ${s.name} tiene ${pi} de desempeño y el límite es ${max}.` : null; }

  /** Pedido de un jugador. Repetir el mismo mensaje no cambia nada. */
  ask(id: number, m: DuelAsk): void {
    if (m.t === 'challenge:create') { const s = cleanSpec(m.spec); if (!s) { this.no(id, 'Esa ruta no sirve: muy corta, muy larga o incompleta.'); return; } this.create(id, s); return; }
    const l = typeof m.id === 'string' ? this.all.get(m.id) : undefined, me = l?.view.racers.find((r) => r.id === id); if (!l || !me) { this.no(id, 'Ese reto ya no existe.'); return; } const v = l.view;
    switch (m.t) {
      case 'challenge:accept': { if ((v.phase !== 'INVITED' && v.phase !== 'ACCEPTED') || me.answer !== 'wait') return; const s = this.d.seat(id); if (!s) return; const bad = this.fits(s, v.spec.maxPi); if (bad) { this.no(id, bad); return; } me.answer = 'yes'; me.vehicle = s.vehicle; me.pi = this.d.rate(s.vehicle, s.build); v.phase = 'ACCEPTED'; this.settle(l); return; }
      case 'challenge:decline': if ((v.phase !== 'INVITED' && v.phase !== 'ACCEPTED') || me.answer !== 'wait') return; this.refuse(l, me, m.change === true ? `${me.name} pide otra ruta.` : `${me.name} no aceptó.`); return;
      case 'challenge:cancel': if (over(v.phase)) return; if (v.phase === 'INVITED' || v.phase === 'ACCEPTED') { if (id === v.by) this.close(l, 'CANCELLED', `${me.name} canceló el reto.`); else this.refuse(l, me, `${me.name} se retiró.`); } else this.retire(l, me, 'abandono'); return;
      case 'challenge:ready': { if (v.phase !== 'PREPARING' || me.ready || me.out) return; const s = this.d.seat(id); if (!s) return; if (this.fits(s, v.spec.maxPi)) { this.retire(l, me, 'auto'); return; } me.vehicle = s.vehicle; me.ready = true; this.maybeStart(l); return; }
      case 'challenge:rematch': if (v.phase !== 'FINISHED') return; this.create(id, { ...v.spec, who: v.racers.filter((r) => r.id !== id && r.answer === 'yes').map((r) => r.id) }, [...v.racers].sort((a, b) => b.place - a.place).map((r) => r.id)); return;
    }
  }
  private create(id: number, s: DuelSpec, grid?: number[]): void {
    const n = this.d.now(), log = (this.asked.get(id) ?? []).filter((t) => n - t < 60e3), me = this.d.seat(id); if (!me) return; if (this.of(id)) { this.no(id, 'Ya tienes un reto en curso.'); return; }
    if (log.length && n - log.at(-1)! < GAP_S * 1000) { this.no(id, 'Espera unos segundos antes de retar otra vez.'); return; } if (log.length >= PER_MINUTE) { this.no(id, 'Demasiados retos seguidos. Espera un minuto.'); return; }
    if (!me.onTrack) { this.no(id, 'Tienes que estar en la calle para retar.'); return; } const bad = this.fits(me, s.maxPi); if (bad) { this.no(id, bad); return; } s.who = s.who.filter((w) => w !== id);
    const rivals: Seat[] = []; for (const w of s.who) { const q = this.d.seat(w); if (!q?.onTrack) { this.no(id, `${q?.name ?? 'Ese jugador'} no está en la calle.`); return; } if (this.of(w)) { this.no(id, `${q.name} ya tiene un reto en curso.`); return; } rivals.push(q); } if (!rivals.length) { this.no(id, 'Elige a quién retar.'); return; }
    log.push(n); this.asked.set(id, log); const all = [me, ...rivals], row = (q: Seat): Duelist => ({ id: q.id, name: q.name, vehicle: q.vehicle, pi: this.d.rate(q.vehicle, q.build), answer: q.id === id ? 'yes' : 'wait', ready: false, cp: 0, time: null, out: '', reward: 0, place: 0 }), names = all.map((q) => q.who || `#${q.id}`).sort().join('|');
    if (grid) all.sort((a, b) => grid.indexOf(a.id) - grid.indexOf(b.id)); const l: Live = { view: { id: `${++this.n}-${Math.floor(this.d.random() * 1e9).toString(36)}`, phase: 'INVITED', by: id, spec: s, racers: all.map(row), at: 0, left: ANSWER_S, reason: '', paid: this.paid(names) }, since: n, first: 0, track: new Map(), names };
    this.all.set(l.view.id, l); this.show(l); this.tell(l, { t: 'challenge:invite', c: l.view }, (r) => r.id !== id);
  }
  private paid(k: string): number { const n = this.d.now(), L = (this.purse.get(k) ?? []).filter((t) => n - t < PAY_WINDOW); if (L.length) this.purse.set(k, L); else this.purse.delete(k); return L.length; }
  private refuse(l: Live, r: Duelist, why: string): void { l.view.reason = why; this.show(l); r.answer = 'no'; if (l.view.racers.filter((q) => q.answer !== 'no').length < 2) this.close(l, 'CANCELLED', why); else this.settle(l); }
  /** Con todas las respuestas, a preparar la salida. */
  private settle(l: Live): void { const v = l.view; if (v.racers.every((r) => r.answer !== 'wait')) { v.racers = v.racers.filter((r) => r.answer === 'yes'); v.phase = 'PREPARING'; v.reason = ''; l.since = this.d.now(); } this.show(l); }
  private maybeStart(l: Live): void {
    const v = l.view, on = v.racers.filter((r) => !r.out); if (v.phase !== 'PREPARING') return; if (on.length < 2) { this.close(l, 'CANCELLED', v.reason || 'No quedó nadie contra quien correr.'); return; } if (on.some((r) => !r.ready)) { this.show(l); return; }
    v.phase = 'READY'; this.show(l); v.phase = 'COUNTDOWN'; l.since = this.d.now() + COUNT_MS; v.at = l.since % CLOCK_WRAP; this.show(l); this.tell(l, { t: 'challenge:countdown', id: v.id, at: v.at });
  }
  private close(l: Live, phase: DuelPhase, reason: string): void { l.view.phase = phase; l.view.reason = reason; l.since = this.d.now(); this.show(l); }
  private retire(l: Live, r: Duelist, why: DuelOut): void {
    if (r.out || r.time !== null) return; r.out = why; const v = l.view, text = `${r.name} ${why === 'auto' ? 'cambió a un auto que no cumple' : why === 'posiciones' ? 'quedó descalificado' : why === 'tiempo' ? 'no llegó a tiempo' : 'abandonó'}.`; v.reason = text;
    if (v.phase === 'PREPARING') { this.maybeStart(l); return; } if (v.phase === 'COUNTDOWN' && v.racers.filter((q) => !q.out).length < 2) { this.close(l, 'DISCONNECTED', text); return; } this.show(l); this.maybeEnd(l);
  }
  /** El jugador se fue de la sala, de la calle o no volvió a tiempo. */
  gone(id: number): void { const l = this.of(id); this.asked.delete(id); if (!l) return; const v = l.view, r = v.racers.find((q) => q.id === id)!; if (v.phase === 'INVITED' || v.phase === 'ACCEPTED') { if (id === v.by) this.close(l, 'DISCONNECTED', `${r.name} se desconectó.`); else this.refuse(l, r, `${r.name} se desconectó.`); } else this.retire(l, r, 'abandono'); }
  /** Salió a menús: mientras se prepara es normal (está cargando); en carrera es abandonar. */
  away(id: number): void { const l = this.of(id); if (l && (l.view.phase === 'COUNTDOWN' || l.view.phase === 'RACING')) this.retire(l, l.view.racers.find((r) => r.id === id)!, 'abandono'); }
  /** Un jugador que volvió a conectarse recibe el estado tal como va. */
  again(id: number): void { const l = this.of(id); if (!l) return; this.d.send(id, { t: 'challenge:state', c: l.view }); if (l.view.phase === 'COUNTDOWN') this.d.send(id, { t: 'challenge:countdown', id: l.view.id, at: l.view.at }); }

  /** Cada estado que manda un auto: aquí, y no en el cliente, se decide por dónde pasó. */
  moved(id: number, s: readonly number[]): void {
    const l = this.of(id); if (!l) return; const v = l.view, r = v.racers.find((q) => q.id === id)!, now = this.d.now(), x = s[S.X]!, z = s[S.Z]!; if (v.phase === 'COUNTDOWN' && now >= l.since) this.go(l); const at = now - wrap(now % CLOCK_WRAP, s[S.T]!), t = Math.abs(now - at) < 500 ? at : now, was = l.track.get(id);
    if (!was) { l.track.set(id, { x, z, t, bad: 0, from: [x, z] }); return; } const dt = Math.max(0, t - was.t) / 1000, d = Math.hypot(x - was.x, z - was.z), jump = d > TOP * dt + 12, a = [was.x, was.z], b = [x, z], t0 = was.t; was.x = x; was.z = z; was.t = Math.max(was.t, t); if (v.phase !== 'RACING' || r.time !== null || r.out) return;
    const cps = v.spec.cps, next = cps[r.cp % cps.length]!, gap = (p: number[]): number => Math.hypot(p[0]! - next[0], p[1]! - next[1]);
    // Un salto solo es válido si no acerca al control, o si vuelve al último superado.
    const back = r.cp ? cps[(r.cp - 1) % cps.length]! : was.from; if (jump) { if (gap(a) - gap(b) > 40 && Math.hypot(x - back[0]!, z - back[1]!) > 45 && ++was.bad >= 2) this.retire(l, r, 'posiciones'); return; }
    for (let k = 0; k < 3; k++) { const c = cps[r.cp % cps.length]!, u = crossing(a, b, c); if (u === null) return; r.cp++; const time = Math.round(Math.max(0, t0 + (Math.max(t, t0) - t0) * u - l.since)) / 1000, last = r.cp >= cps.length * v.spec.laps; if (last) { if (time < (v.spec.length * v.spec.laps) / TOP / 1.1 && v.spec.rule === 'fixed') { this.retire(l, r, 'posiciones'); return; } r.time = time; l.first ||= now; } this.tell(l, { t: last ? 'challenge:finish' : 'challenge:checkpoint', id: v.id, who: id, cp: r.cp, time }); if (last) { this.show(l); this.maybeEnd(l); return; } }
  }
  private go(l: Live): void { l.view.phase = 'RACING'; l.track.clear(); this.tell(l, { t: 'challenge:start', id: l.view.id }); this.show(l); }
  private maybeEnd(l: Live): void {
    const v = l.view; if (v.phase !== 'RACING') return; const left = v.racers.filter((r) => r.time === null && !r.out), done = v.racers.filter((r) => r.time !== null); if (left.length > 1 || (left.length === 1 && done.length > 0)) return;
    const need = v.spec.cps.length * v.spec.laps, meters = v.spec.length * v.spec.laps, n = this.d.now(); const order = [...v.racers].sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || Number(!!a.out) - Number(!!b.out) || b.cp - a.cp); order.forEach((r, i) => { r.place = i + 1; });
    // Si el otro se fue, gana quien sigue; cobra solo si ya había hecho media carrera.
    const win = order[0]!, earned = n - l.since > 25_000 && (win.time !== null || win.cp >= need / 2), paid = this.paid(l.names); if (earned) { for (const r of order) if (r.time !== null || r === win) r.reward = duelPay(meters, r.place, paid); if (win.reward) this.purse.set(l.names, [...(this.purse.get(l.names) ?? []), n]); } v.paid = paid;
    v.racers = order; l.view.phase = 'FINISHED'; l.since = n; this.show(l); this.tell(l, { t: 'challenge:results', c: v });
  }
  /** Una vez por segundo: vence lo que nadie contestó, cargó o terminó. */
  tick(): void {
    const n = this.d.now(); for (const [id, l] of this.all) { const v = l.view, age = (n - l.since) / 1000;
      if ((v.phase === 'INVITED' || v.phase === 'ACCEPTED') && age > ANSWER_S) { const late = v.racers.filter((r) => r.answer === 'wait'); if (v.racers.length - late.length < 2) { this.close(l, 'EXPIRED', 'Nadie contestó a tiempo.'); continue; } for (const r of late) r.answer = 'no'; this.settle(l); }
      else if (v.phase === 'PREPARING' && age > LOAD_S) { for (const r of v.racers) if (!r.ready && !r.out) r.out = 'tiempo'; v.reason = 'Un equipo tardó demasiado en cargar.'; this.maybeStart(l); }
      else if (v.phase === 'COUNTDOWN' && age >= 0) this.go(l);
      else if (v.phase === 'RACING' && ((l.first && (n - l.first) / 1000 > AFTER_FIRST_S) || age > Math.max(240, (v.spec.length * v.spec.laps) / 7))) { for (const r of v.racers) if (r.time === null && !r.out) r.out = 'tiempo'; this.maybeEnd(l); }
      else if (over(v.phase) && age > KEEP_S) this.all.delete(id); }
  }
}
/** Diferencia entre dos horas del reloj recortado, por el camino corto. */
const wrap = (a: number, b: number): number => { const d = a - b; return d - Math.round(d / CLOCK_WRAP) * CLOCK_WRAP; };
