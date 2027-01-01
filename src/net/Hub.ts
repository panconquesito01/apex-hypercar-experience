/** Salas de juego. Lógica pura: recibe mensajes y responde por `send`; los sockets y el reloj los pone quien la usa. */
import { Duels, type DuelAsk } from './challenge.ts';
import type { VehicleBuild } from '@/shared/contracts';
import { CLOCK_WRAP, MAX_PLAYERS, PROTOCOL, cleanBuild, cleanChat, cleanCode, cleanName, defaultConfig, mergeConfig, validCrowd, validState, type ClientMsg, type Member, type RoomConfig, type RoomPhase, type RoomState, type RoomSummary, type ServerMsg, S } from './protocol.ts';

export interface Peer { id: number; send(m: ServerMsg): void; close(): void }
interface Client { peer: Peer; /** Conexión vigente: cambia al reconectar; `member.id` no. */ conn: number; key: string; who: string; /** Última señal de vida. */ heard: number; lostAt: number; member: Member; room: Room | null; tokens: number; refill: number; greeted: boolean; /** Último estado: quien entra a una partida abierta ya sabe dónde está cada uno. */ last: number[] | null }
interface Room { code: string; phase: RoomPhase; clients: Client[]; config: RoomConfig; results: { id: number; name: string; vehicle: string; time: number | null }[]; racers: Set<number>; since: number; firstFinish: number; rounds: number; duels: Duels }

export const LOAD_LIMIT = 60_000, FINISH_LIMIT = 60_000, /** 3 s de cuenta regresiva y medio segundo de red. */ START_SLACK = 3.5, /** Margen para volver tras un corte sin perder el lugar. */ GRACE = 20_000, /** Tanto silencio de una conexión que parece viva: ya no lo está (el juego habla cada 2,5 s). */ SILENCE = 8000;
/** Más lejos que esto nadie ve el tráfico ajeno: no se reenvía. */
export const NEARBY = 650;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', RATE = 60, BURST = 120;
const vehicleId = (v: unknown): string => (typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v) ? v : 'ccx');

export class Hub {
  private readonly conns = new Map<number, Client>(); private readonly players = new Map<number, Client>(); private readonly rooms = new Map<string, Room>(); private nextId = 1; /** Premios de retos ya pagados, por grupo de jugadores. */ private readonly purse = new Map<string, number[]>();
  constructor(private readonly now: () => number = Date.now, private readonly random: () => number = Math.random, private readonly urls: () => string[] = () => [], private readonly ttl = 0, /** Desempeño de un auto con sus piezas, para hacer valer el límite de los retos. */ private readonly rate: (vehicle: string, b: VehicleBuild) => number | null = () => null) {}

  connect(send: (m: ServerMsg) => void, close: () => void): number {
    const id = this.nextId++, c: Client = { peer: { id, send, close }, conn: id, key: globalThis.crypto.randomUUID(), who: '', heard: this.now(), lostAt: 0, room: null, tokens: BURST, refill: this.now(), greeted: false, last: null, member: { id, name: 'Piloto', vehicle: 'ccx', build: cleanBuild(null), ready: false, host: false, where: 'room' } }; this.conns.set(id, c); this.players.set(id, c); return id;
  }
  /** `lost`: se cortó sin despedirse; se le guarda el lugar un momento. */
  disconnect(conn: number, lost = false): void { const c = this.conns.get(conn); this.conns.delete(conn); if (!c || c.conn !== conn) return; if (lost && c.room) { c.lostAt = this.now(); c.peer.send = c.peer.close = () => undefined; } else this.drop(c); }
  private drop(c: Client): void { this.leave(c); this.players.delete(c.member.id); }
  private resume(conn: number, fresh: Client, r: unknown): Client | null {
    const q = (r && typeof r === 'object' ? r : {}) as { id?: unknown; key?: unknown }, old = this.players.get(q.id as number); if (!old || old === fresh || old.key !== q.key) return null;
    const last = old.peer; this.players.delete(fresh.member.id); this.conns.set(conn, old); old.peer = fresh.peer; old.conn = conn; old.lostAt = 0; last.close(); return old;
  }

  receive(conn: number, raw: unknown): void {
    const c = this.conns.get(conn); if (!c) return; const id = c.member.id;
    const n = this.now(); c.tokens = Math.min(BURST, c.tokens + ((n - c.refill) / 1000) * RATE); c.refill = c.heard = n; if (--c.tokens < 0) { c.peer.send({ t: 'out', reason: 'Demasiados mensajes seguidos.' }); c.peer.close(); this.disconnect(conn); return; }
    if (!raw || typeof raw !== 'object') return; const m = raw as ClientMsg;
    if (m.t === 'hello') { if (m.v !== PROTOCOL) { c.peer.send({ t: 'out', reason: 'Tu versión del juego es distinta a la del servidor. Actualicen los dos.' }); c.peer.close(); this.disconnect(conn); return; } if (c.greeted) return; c.who = typeof m.who === 'string' && /^[\w-]{8,40}$/.test(m.who) ? m.who : ''; const back = this.resume(conn, c, m.resume); if (back) { this.welcome(back); if (back.room) { this.publish(back.room); back.room.duels.again(back.member.id); } return; }
      const found = this.rooms.get(cleanCode(m.find)); if (m.soft === true && !found) { c.peer.send({ t: 'miss' }); c.peer.close(); this.disconnect(conn); return; }
      c.greeted = true; c.member.name = cleanName(m.name); this.car(c, m); this.welcome(c); if (found) { if (!this.full(c, found)) this.join(c, found); else { c.peer.send({ t: 'error', text: 'La sala está llena.' }); this.list(c); } return; } const code = cleanCode(m.restore?.code); if (code.length === 5) { const r = this.rooms.get(code) ?? this.open(code, mergeConfig(defaultConfig(), m.restore?.config)); if (!this.full(c, r)) { this.join(c, r); return; } } this.list(c); return; }
    if (!c.greeted) return;
    if (m.t === 'ping') { c.peer.send({ t: 'pong', at: Number(m.at) || 0, now: n % CLOCK_WRAP }); return; }
    if (m.t === 'list') { this.list(c); return; }
    if (m.t === 'create') { if (c.room) return; const live = m.live && typeof m.live === 'object' ? m.live : null; this.join(c, this.open(this.code(), live ? mergeConfig(defaultConfig(), { open: false, ...live, live: true }) : defaultConfig())); return; }
    if (m.t === 'join') { if (c.room) return; const r = this.rooms.get(cleanCode(m.code)); if (!r) c.peer.send({ t: 'miss' }); else if (this.full(c, r)) c.peer.send({ t: 'error', text: 'La sala está llena.' }); else this.join(c, r); return; }
    const r = c.room; if (!r) return; const me = c.member, host = me.host, lobby = r.phase === 'lobby', live = r.config.live; if (live && !LIVE.has(m.t) && !String(m.t).startsWith('challenge:')) return;
    if (typeof m.t === 'string' && m.t.startsWith('challenge:')) { if (live) r.duels.ask(id, m as DuelAsk); return; }
    switch (m.t) {
      case 's': if (me.where === 'track' && validState(m.s)) { c.last = m.s; if (live) r.duels.moved(id, m.s); for (const o of r.clients) if (o !== c && o.member.where !== 'room') o.peer.send({ t: 's', id, s: m.s }); } return;
      case 'w': if (live && me.where === 'track' && validCrowd(m.w)) for (const o of r.clients) if (o !== c && o.member.where === 'track' && near(c, o)) o.peer.send({ t: 'w', id, w: m.w, ...(Number.isFinite(m.at) && { at: m.at }) }); return;
      case 'hit': { const o = r.clients.find((q) => q.member.id === m.to); if (live && o && o !== c && me.where === 'track' && validCrowd(m.a, 4)) o.peer.send({ t: 'hit', a: m.a }); return; }
      case 'here': if (!live) return; me.where = m.on === true ? 'track' : 'room'; if (m.on === true) this.car(c, m); else { c.last = null; r.duels.away(id); } break;
      case 'leave': this.leave(c); c.peer.send({ t: 'out', reason: '' }); this.list(c); return;
      case 'ready': me.ready = m.on === true; break;
      case 'car': if (me.where !== 'room') return; this.car(c, m); break;
      case 'config': if (!host || (!lobby && !live)) return; r.config = mergeConfig(r.config, { ...(m.patch as object), live }); for (const o of r.clients) if (!o.member.host) o.member.ready = false; break;
      case 'kick': { const o = r.clients.find((q) => q.member.id === m.id); if (!host || !o || o === c) return; this.leave(o); o.peer.send({ t: 'out', reason: 'Te sacaron de la sala.' }); this.list(o); return; }
      case 'chat': { const s = cleanChat(m.text); if (s) for (const o of r.clients) o.peer.send({ t: 'chat', from: me.name, text: s }); return; }
      case 'start': if (!host || !lobby || !this.start(c, r)) return; break;
      case 'enter': if (r.phase !== 'roam' || me.where !== 'room') return; me.where = 'loading'; r.racers.add(id); c.peer.send({ t: 'launch', grid: [...r.racers] }); break;
      case 'loaded': if (me.where !== 'loading') return; me.where = 'track'; this.maybeGo(r); break;
      case 'finish': { const row = r.results.find((q) => q.id === id); if (r.phase !== 'race' || !row || row.time !== null || me.where !== 'track' || typeof m.time !== 'number' || !(m.time > 5)) return; const real = (n - r.since) / 1000; row.time = Math.min(real, Math.max(real - START_SLACK, m.time)); // el reloj del servidor manda: solo descuenta la cuenta regresiva y algo de red
        r.firstFinish ||= n; r.results.sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9)); this.maybeEnd(r); break; }
      case 'back': if (me.where === 'room') return; me.where = 'room'; me.ready = false; this.maybeGo(r); this.maybeEnd(r); break;
      case 'end': if (!host || lobby) return; this.finish(r, 'El anfitrión terminó la partida.'); break;
      default: return;
    }
    this.publish(r);
  }
  /** Vence esperas: nadie puede dejar colgada a la sala. Llamar cada segundo, más o menos. */
  tick(): void {
    const n = this.now(); for (const c of [...this.players.values()]) if (c.lostAt && n - c.lostAt > GRACE) this.drop(c); for (const r of this.rooms.values()) { r.duels.tick();
      if (r.phase === 'loading' && n - r.since > LOAD_LIMIT) { for (const c of r.clients) if (c.member.where === 'loading') { c.member.where = 'room'; c.member.ready = false; c.peer.send({ t: 'end', reason: 'Tu equipo tardó demasiado en cargar.' }); } this.maybeGo(r); this.publish(r); }
      else if (r.phase === 'race' && r.firstFinish && n - r.firstFinish > FINISH_LIMIT) { this.finish(r, 'Se acabó el tiempo de espera.'); this.publish(r); }
    }
  }

  private car(c: Client, m: { vehicle: unknown; build: unknown }): void { c.member.vehicle = vehicleId(m.vehicle); c.member.build = cleanBuild(m.build); }
  private welcome(c: Client): void { c.peer.send({ t: 'welcome', id: c.member.id, key: c.key, urls: this.urls(), ttl: this.ttl }); }
  private open(code: string, config: RoomConfig): Room { const r: Room = { code, phase: config.live ? 'roam' : 'lobby', clients: [], config, results: [], racers: new Set(), since: this.now(), firstFinish: 0, rounds: 0, duels: new Duels({ now: this.now, random: this.random, rate: this.rate, send: (id, m) => this.players.get(id)?.peer.send(m), seat: (id) => { const c = this.players.get(id); return c?.room === r ? { id, who: c.who, name: c.member.name, vehicle: c.member.vehicle, build: c.member.build, onTrack: c.member.where === 'track' } : null; } }, this.purse) }; this.rooms.set(code, r); return r; }
  private code(): string { for (;;) { let s = ''; for (let i = 0; i < 5; i++) s += LETTERS[Math.floor(this.random() * LETTERS.length)]!; if (!this.rooms.has(s)) return s; } }
  private join(c: Client, r: Room): void { const old = this.ghost(c, r), was = old?.member.host ?? false, taken = new Set(r.clients.filter((o) => o !== old).map((o) => o.member.name)), base = c.member.name; for (let k = 2; taken.has(c.member.name); k++) c.member.name = `${base.slice(0, 13)} ${k}`; Object.assign(c.member, { host: was || r.clients.length === 0, ready: false, where: 'room' }); if (old) { const close = old.peer.close; r.duels.gone(old.member.id); old.room = null; this.players.delete(old.member.id); this.conns.delete(old.conn); r.clients[r.clients.indexOf(old)] = c; close(); } for (const o of r.clients) if (r.config.live && o !== c && o.last) c.peer.send({ t: 's', id: o.member.id, s: o.last }); c.last = null; if (!old) r.clients.push(c); c.room = r; if (old) { this.maybeGo(r); this.maybeEnd(r); } this.publish(r); }
  /** Conexión caída de este mismo navegador (recargó, se cerró o cambió de red). Dos pestañas vivas siguen siendo dos jugadores. */
  private ghost(c: Client, r: Room): Client | undefined { const n = this.now(); return c.who ? r.clients.find((o) => o !== c && o.who === c.who && (o.lostAt > 0 || n - o.heard > SILENCE)) : undefined; }
  private full(c: Client, r: Room): boolean { return r.clients.length >= MAX_PLAYERS && !this.ghost(c, r); }
  private leave(c: Client): void {
    const r = c.room; if (!r) return; r.duels.gone(c.member.id); c.room = null; c.last = null; r.clients.splice(r.clients.indexOf(c), 1); const host = c.member.host; Object.assign(c.member, { host: false, ready: false, where: 'room' });
    if (!r.clients.length) { this.rooms.delete(r.code); return; } if (host) { r.clients[0]!.member.host = true; } this.maybeGo(r); this.maybeEnd(r); this.publish(r);
  }
  private start(c: Client, r: Room): boolean {
    const race = r.config.mode === 'race', others = r.clients.filter((o) => o !== c);
    if (race && !others.length) { c.peer.send({ t: 'error', text: 'Una carrera necesita al menos dos jugadores.' }); return false; }
    if (race && others.some((o) => !o.member.ready)) { c.peer.send({ t: 'error', text: 'Todavía hay jugadores sin marcar «Listo».' }); return false; }
    const go = r.clients.filter((o) => o === c || o.member.ready), k = r.rounds++ % go.length, grid = [...go.slice(k), ...go.slice(0, k)].map((o) => o.member.id); // la salida rota en cada ronda
    r.racers = new Set(grid); r.since = this.now(); r.firstFinish = 0; r.phase = race ? 'loading' : 'roam'; r.results = race ? go.map((o) => ({ id: o.member.id, name: o.member.name, vehicle: o.member.vehicle, time: null })) : [];
    for (const o of go) { o.member.where = 'loading'; o.peer.send({ t: 'launch', grid }); } return true;
  }
  private maybeGo(r: Room): void {
    if (r.phase !== 'loading' || r.clients.some((c) => c.member.where === 'loading')) return; const on = r.clients.filter((c) => c.member.where === 'track'); if (!on.length) { this.finish(r, ''); return; }
    r.phase = 'race'; r.since = this.now(); for (const c of on) c.peer.send({ t: 'go' });
  }
  private maybeEnd(r: Room): void {
    if (r.config.live) return; if (r.phase === 'roam') { if (r.clients.every((c) => c.member.where === 'room')) this.finish(r, ''); return; }
    if (r.phase !== 'race') return; const racing = r.clients.some((c) => c.member.where === 'track' && r.results.some((q) => q.id === c.member.id && q.time === null)); if (!racing) { r.phase = 'lobby'; for (const c of r.clients) c.member.ready = false; }
  }
  /** Quien ya cruzó la meta no recibe el aviso: su pantalla de llegada ya lo devuelve a la sala. */
  private finish(r: Room, reason: string): void { for (const c of r.clients) { c.member.ready = false; if (c.member.where === 'room') continue; const done = r.results.some((q) => q.id === c.member.id && q.time !== null); if (!done) { c.member.where = 'room'; c.peer.send({ t: 'end', reason }); } } r.phase = 'lobby'; }
  private state(r: Room): RoomState { return { code: r.code, phase: r.phase, members: r.clients.map((c) => c.member), config: r.config, results: r.results }; }
  private publish(r: Room): void { const room = this.state(r); for (const c of r.clients) c.peer.send({ t: 'room', room }); }
  private list(c: Client): void { const rooms: RoomSummary[] = []; for (const r of this.rooms.values()) if (r.config.open) rooms.push({ code: r.code, host: r.clients.find((o) => o.member.host)!.member.name, players: r.clients.length, phase: r.phase, mode: r.config.mode, event: r.config.event, live: r.config.live }); c.peer.send({ t: 'rooms', rooms }); }
}
/** Lo único que vale en una partida abierta: no hay salida, meta ni sala a la que volver. */
const LIVE: ReadonlySet<string> = new Set(['s', 'w', 'hit', 'here', 'leave', 'config', 'kick', 'chat']);
const near = (a: Client, b: Client): boolean => !a.last || !b.last || Math.hypot(a.last[S.X]! - b.last[S.X]!, a.last[S.Z]! - b.last[S.Z]!) < NEARBY;
