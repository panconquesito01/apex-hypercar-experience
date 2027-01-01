/** Lado del jugador: conexión, estado para la interfaz y autos de los demás. */
import * as THREE from 'three';
import { create } from 'zustand';
import type { VehicleBuild } from '@/shared/contracts';
import type { VehicleLibrary } from '@/assets/loaders/VehicleLibrary';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import { DRIVE } from '@/vehicles/config/specs';
import { CLOCK_WRAP, F, PROTOCOL, S, SEND_MS, WS_PATH, cleanCode, cleanName, validCrowd, validState, type ClientMsg, type Member, type RoomConfig, type RoomState, type RoomSummary, type ServerMsg } from './protocol';
import type { DuelSay, DuelView } from './challenge';
import { RemoteCar, type GroundAt } from './RemoteCar';

export interface NetState { status: 'off' | 'connecting' | 'on'; me: number; name: string; rooms: RoomSummary[]; room: RoomState | null; chat: { from: string; text: string; n: number }[]; error: string; urls: string[]; ping: number | null; /** Reto entre jugadores en curso. */ duel: DuelView | null }
const NAME_KEY = 'apex-hypercar:nombre', WHO_KEY = 'apex-hypercar:sala';
/** Al azar y solo para las salas: deja que quien vuelve ocupe su propio lugar. */
const whoAmI = (): string => { try { let w = localStorage.getItem(WHO_KEY); if (!w) localStorage.setItem(WHO_KEY, (w = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''))); return w; } catch { return ''; } };
const storedName = (): string => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };
export const useNet = create<NetState>(() => ({ status: 'off', me: 0, name: typeof localStorage === 'undefined' ? '' : storedName(), rooms: [], room: null, chat: [], error: '', urls: [], ping: null, duel: null }));

export interface OnlineEvents { launch(grid: number[], config: RoomConfig): void; go(): void; end(reason: string): void; vehicle(): { vehicle: string; build: VehicleBuild }; message(from: string, text: string): void;
  /** Entraste a la partida abierta de otra persona. */ visit(): void; /** Cambió algo de la partida abierta. */ shared(c: RoomConfig, host: boolean): void; peer(name: string, on: boolean): void; /** Se cerró el enlace: el juego sigue en solitario. */ apart(reason: string): void; crowd(id: number, w: number[], /** Segundos desde que se envió. */ lag: number): void; hit(a: number[]): void; duel(m: DuelSay): void; /** Si ese jugador es sólido ahora (en un reto puede no serlo). */ solid(id: number): boolean }
export interface OwnState { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number; steer: number; rpm: number; brake: boolean; nitro: boolean; lights: boolean; progress: number; paused?: boolean; /** Milisegundos que lleva simulado de menos respecto al cuadro. */ behind: number; yaw: number; gas: number; gear: number; slip: number; slipFront: number; hand: boolean; air: boolean }
const r2 = (v: number): number => Math.round(v * 100) / 100, r3 = (v: number): number => Math.round(v * 1000) / 1000, r5 = (v: number): number => Math.round(v * 1e5) / 1e5;

export class Online {
  readonly remotes = new Map<number, RemoteCar>(); readonly group = new THREE.Group(); /** En pista (o entrando) con la sala. */ active = false; config: RoomConfig | null = null; grid: number[] = []; private ws: WebSocket | null = null; private next: WebSocket | null = null; private old: WebSocket | null = null; private seat: { id: number; key: string } | null = null; private tries = 0; private misses = 0; private lastCode = ''; private hosted = false; private renewAt = 0; private timer = 0; private sent = 0; private pingAt = 0; private pinger = 0; private chatN = 0;
  /** Último estado de cada quien, aunque su auto todavía no esté en escena. */ readonly last = new Map<number, number[]>(); private hosting: Partial<RoomConfig> | null = null; private inWorld = false; private told: { on: boolean; at: number } | null = null; private mine: number[] | null = null; /** Reloj del servidor menos el local: la muestra de menor ida y vuelta es la más fiel. */ private samples: { rtt: number; off: number }[] = []; private clock = NaN; private flags = 0; private syncT = 0; private readonly firm = new Map<number, boolean>(); private seenOn: Set<number> | null = null;
  constructor(private readonly lib: VehicleLibrary, private readonly physics: () => PhysicsWorld, private readonly on: OnlineEvents) {}
  private get room(): RoomState | null { return useNet.getState().room; }
  /** Hay una partida abierta en curso. */ get live(): boolean { return this.room?.config.live === true; }
  /** Partida abierta y en la calle: se comparte la posición. */ get linked(): boolean { return this.live && this.inWorld; }
  get me(): Member | undefined { const s = useNet.getState(); return s.room?.members.find((m) => m.id === s.me); }

  connect(name: string): void {
    const clean = cleanName(name); try { localStorage.setItem(NAME_KEY, clean); } catch { /* sin almacenamiento, el nombre dura la sesión */ }
    this.close(); useNet.setState({ status: 'connecting', name: clean, error: '', rooms: [], room: null, chat: [] }); this.open();
    this.pinger = window.setInterval(() => { this.ping(); if (!this.room) this.send({ t: 'list' }); this.settle(); this.whisper(); if (this.renewAt && this.pingAt > this.renewAt) this.renew(); }, 2500);
  }
  /** Abre la partida propia para que otros entren. */
  host(name: string, c: Partial<RoomConfig>): void { this.hosting = c; if (useNet.getState().status === 'on' && this.ws && cleanName(name) === useNet.getState().name) this.openHosted(); else this.connect(name); }
  private openHosted(): void { if (this.hosting && !this.room) this.send({ t: 'create', live: this.hosting }); this.hosting = null; }
  /** El mundo de este jugador se mostró o se cerró. */
  presence(on: boolean): void { if (this.inWorld === on) return; this.inWorld = on; if (!on) this.mine = null; this.settle(); this.sync(); }
  /** El servidor debe saber si estoy en la calle; tras un corte se le repite. */
  private settle(): void { const me = this.me, now = performance.now(); if (!this.live || !me || (me.where === 'track') === this.inWorld || (this.told?.on === this.inWorld && now - this.told.at < 1000)) return; this.told = { on: this.inWorld, at: now }; this.send({ t: 'here', on: this.inWorld, ...this.on.vehicle() }); }
  /** Con la pestaña oculta no hay cuadros: se avisa que el auto quedó quieto. */
  private whisper(): void { const s = this.mine; if (!s || !document.hidden || !this.linked || this.me?.where !== 'track') return; s[S.T] = this.stamp(performance.now(), s[S.T]!); s[S.VX] = s[S.VY] = s[S.VZ] = s[S.Yaw] = s[S.Gas] = s[S.Slip] = s[S.SlipFront] = 0; s[S.Flags] = F.Paused; this.send({ t: 's', s }); }
  private ping(): void { this.pingAt = performance.now(); this.send({ t: 'ping', at: this.pingAt }); }
  /** Pone el reloj en hora con unas cuantas preguntas seguidas: así los demás se ven en su sitio desde el primer segundo. */
  private tune(): void { this.samples.length = 0; clearInterval(this.syncT); let n = 0; this.ping(); this.syncT = window.setInterval(() => { if (++n > 5) clearInterval(this.syncT); this.ping(); }, 150); }
  private heard(at: number, now: number): void {
    const t = performance.now(), rtt = t - at; if (!(rtt >= 0 && rtt < 5000) || !Number.isFinite(now)) return; useNet.setState({ ping: Math.round(rtt) }); let off = now + rtt / 2 - t; const L = this.samples; if (Number.isFinite(this.clock)) off += Math.round((this.clock - off) / CLOCK_WRAP) * CLOCK_WRAP; L.push({ rtt, off }); if (L.length > 12) L.shift();
    const best = L.reduce((a, b) => (b.rtt < a.rtt ? b : a)).off, d = best - this.clock; this.clock = !Number.isFinite(d) || Math.abs(d) > 60 || L.length < 7 ? best : this.clock + Math.max(-3, Math.min(3, d)); for (const c of this.remotes.values()) c.buffer.clock = this.clock;
  }
  /** Fecha en el reloj del servidor, siempre hacia adelante. */
  private stamp(local: number, last = -Infinity): number { const t = Math.round((local + this.clock) * 10) / 10; return t <= last && last - t < 1000 ? last + 1 : t; }
  /** Abre una conexión: retoma al jugador, o entra a la sala `find`. La anterior sigue viva hasta que la nueva sirve. */
  private open(find = '', soft = true): void {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`), room = this.room, seat = find ? null : this.seat; this.next = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name: useNet.getState().name, who: whoAmI(), ...this.on.vehicle(), ...(seat && { resume: seat }), ...(find ? { find } : room && { find: room.code, restore: { code: room.code, config: room.config } }), soft: soft && (find !== '' || (seat !== null && room !== null)) } satisfies ClientMsg));
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string' || (this.next !== ws && this.ws !== ws && this.old !== ws)) return; const m = JSON.parse(e.data) as ServerMsg;
      if (this.next === ws) { this.next = null; if (m.t === 'miss') { ws.close(1000); this.missed(find); return; } this.old = this.ws; this.ws = ws; this.tries = this.misses = 0; this.old?.close(1000); }
      this.receive(m);
    };
    ws.onclose = () => { if (this.old === ws) { this.old = null; return; } if (this.next === ws) { this.next = null; if (find) { this.missed(find); return; } if (this.ws) { this.renewAt = performance.now() + 5000; return; } } else if (this.ws === ws) { this.ws = null; if (this.next) return; } else return; this.retry(); };
  }
  /** El alojamiento reparte las conexiones entre copias del servidor y esta no era: se vuelve a marcar. */
  private missed(find: string): void {
    if (++this.misses < 12) { clearTimeout(this.timer); this.timer = window.setTimeout(() => this.open(find), 80 + Math.random() * 60 * this.misses); return; } this.misses = 0;
    if (find) { useNet.setState({ error: 'No existe una sala con ese código.' }); if (!this.ws) this.retry(); } else if (this.ws) this.renewAt = performance.now() + 5000; else this.open('', false);
  }
  private retry(): void {
    if (this.seat && this.tries < 6) { useNet.setState({ status: 'connecting', ping: null }); this.timer = window.setTimeout(() => this.open(), [100, 600, 1500, 3000, 4000, 5000][this.tries++]); return; }
    this.hosting = null; const live = this.live, had = !!this.seat, kept = useNet.getState().error; this.close(); useNet.setState({ error: kept || (had ? 'Se perdió la conexión con el servidor de salas.' : 'No se pudo conectar con las salas. Inténtalo de nuevo en un momento.') }); if (this.active) this.on.end('Se perdió la conexión.'); else if (live) this.on.apart('Se perdió la conexión. Sigues jugando en solitario.');
  }
  /** Antes de que el alojamiento corte por tiempo. Una pestaña olvidada fuera de una sala no se renueva: gastaría para nada. */
  private renew(): void { this.renewAt = 0; if (!this.room && document.hidden) { this.close(); return; } if (!this.next) this.open(); }
  close(): void { const all = [this.ws, this.next, this.old]; this.ws = this.next = this.old = null; this.seat = null; this.tries = this.misses = this.renewAt = 0; clearInterval(this.pinger); clearInterval(this.syncT); clearTimeout(this.timer); this.samples.length = 0; this.clock = NaN; this.mine = null; for (const w of all) w?.close(1000); useNet.setState({ status: 'off', room: null, rooms: [], ping: null, error: '', duel: null }); this.forget(); }
  private forget(): void { this.last.clear(); this.told = null; this.seenOn = null; this.sync(); }
  /** Sale de la partida abierta y sigue en solitario. */
  part(): void { this.send({ t: 'leave' }); this.close(); }
  send(m: ClientMsg): void { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  join(code: string): void { useNet.setState({ error: '' }); this.lastCode = cleanCode(code); this.send({ t: 'join', code: this.lastCode }); }

  /** Milisegundos que faltan para una hora del servidor. */
  until(at: number): number { const d = at - (performance.now() + this.clock); return d - Math.round(d / CLOCK_WRAP) * CLOCK_WRAP; }
  private receive(m: ServerMsg): void {
    if (m.t.startsWith('challenge:')) { this.on.duel(m as DuelSay); return; }
    switch (m.t) {
      case 'welcome': {
        const moved = this.seat !== null && this.seat.id !== m.id || this.seat !== null && this.seat.key !== m.key; this.seat = { id: m.id, key: m.key }; this.hosted = m.ttl > 0; this.renewAt = m.ttl ? performance.now() + m.ttl * 1000 : 0; useNet.setState({ status: 'on', me: m.id, urls: m.urls });
        if (moved && this.active) this.on.end('El servidor de salas se reinició. Volviste a la sala.'); this.told = null; this.openHosted(); this.tune(); break;
      }
      case 'rooms': useNet.setState({ rooms: m.rooms }); break;
      case 'room': { const fresh = !this.room; useNet.setState((s) => ({ room: m.room, error: '', chat: fresh ? [] : s.chat })); if (m.room.config.live) { this.greet(m.room); this.on.shared(m.room.config, this.me?.host ?? false); if (fresh && !this.inWorld && !this.me?.host) this.on.visit(); this.settle(); } this.sync(); break; }
      case 'out': { const live = this.live; if (!this.room) this.seat = null; useNet.setState({ room: null, chat: [], error: m.reason }); if (this.active) this.on.end(m.reason || 'Saliste de la sala.'); else if (live) { const why = m.reason; this.close(); if (why) this.on.apart(why); } break; }
      case 'miss': if (!this.hosted) useNet.setState({ error: 'No existe una sala con ese código.' }); else if (!this.next && !this.misses) this.missed(this.lastCode); break;
      case 'error': useNet.setState({ error: m.text }); break;
      case 'launch': if (this.room) { this.grid = m.grid; this.config = this.room.config; this.active = true; this.on.launch(m.grid, this.config); } break;
      case 'go': this.on.go(); break;
      case 'end': if (this.active) this.on.end(m.reason); break;
      case 'chat': useNet.setState((s) => ({ chat: [...s.chat.slice(-39), { from: m.from, text: m.text, n: ++this.chatN }] })); this.on.message(m.from, m.text); break;
      case 'w': if (validCrowd(m.w) && this.remotes.has(m.id)) this.on.crowd(m.id, m.w, typeof m.at === 'number' && Number.isFinite(this.clock) ? Math.min(0.4, Math.max(0, (performance.now() + this.clock - m.at) / 1000)) : 0); break;
      case 'hit': if (validCrowd(m.a, 4)) this.on.hit(m.a); break;
      case 's': if (!validState(m.s)) break; this.last.set(m.id, m.s); this.remotes.get(m.id)?.buffer.push(m.s, performance.now()); break;
      case 'pong': this.heard(m.at, m.now); break;
    }
  }
  /** Avisa quién llegó y quién se fue. */
  private greet(r: RoomState): void { const on = new Set(r.members.filter((m) => m.where === 'track' && m.id !== useNet.getState().me).map((m) => m.id)), was = this.seenOn; this.seenOn = on; if (!was) return; for (const id of on) if (!was.has(id)) { const m = r.members.find((q) => q.id === id)!; this.names.set(id, m.name); if (!this.rival(id)) this.on.peer(m.name, true); } for (const id of was) if (!on.has(id)) { if (!this.rival(id)) this.on.peer(r.members.find((q) => q.id === id)?.name ?? this.names.get(id) ?? 'Un jugador', false); if (!r.members.some((q) => q.id === id)) this.last.delete(id); } for (const m of r.members) this.names.set(m.id, m.name); }
  /** Está cargando el mismo reto: no se anuncia que salió y volvió. */ private rival(id: number): boolean { return useNet.getState().duel?.racers.some((q) => q.id === id && !q.out) ?? false; }
  private readonly names = new Map<number, string>();
  /** Iguala los autos en escena con quienes están en pista. */
  sync(): void {
    const s = useNet.getState(), on = new Set<number>(), all = (this.linked ? s.room?.config.collisions : this.config?.collisions) ?? false; if (this.active || this.linked) for (const m of s.room?.members ?? []) { if (m.id === s.me || m.where !== 'track') continue; on.add(m.id); const solid = all && this.on.solid(m.id); if (this.firm.get(m.id) !== solid) { this.remotes.get(m.id)?.dispose(); this.remotes.delete(m.id); this.firm.set(m.id, solid); } if (!this.remotes.has(m.id)) { const c = new RemoteCar(m.id, m.name, DRIVE.has(m.vehicle) ? m.vehicle : 'ccx', m.build, this.lib, this.physics(), solid), l = this.last.get(m.id); c.buffer.clock = this.clock; if (l) c.buffer.push(l, performance.now()); this.remotes.set(m.id, c); this.group.add(c.visual.group); } }
    for (const [id, c] of this.remotes) if (!on.has(id)) { c.dispose(); this.remotes.delete(id); }
  }
  step(now: number, me: { x: number; z: number }): void { for (const c of this.remotes.values()) c.step(now, me); }
  /** ¿Este cuerpo es el auto de otro jugador? */
  owns(handle: number): boolean { for (const c of this.remotes.values()) if (c.handle === handle) return true; return false; }
  /** Dibuja a los demás en el instante `now` del reloj local. */
  draw(now: number, dt: number, camera: THREE.Vector3, detail: number, ground: GroundAt): void { for (const c of this.remotes.values()) c.sync(now, dt, camera, detail, ground); }
  /** 20 veces por segundo; frenar, soltar el nitro o tirar del freno de mano se avisa en el acto. */
  share(now: number, o: OwnState): void {
    if (!Number.isFinite(this.clock) || this.me?.where !== 'track') return; const flags = (o.brake ? F.Brake : 0) | (o.nitro ? F.Nitro : 0) | (o.lights ? F.Lights : 0) | (o.paused ? F.Paused : 0) | (o.hand ? F.Hand : 0) | (o.air ? F.Air : 0), gap = now - this.sent; if (gap < SEND_MS - 4 && !(flags !== this.flags && gap > 14)) return; this.sent = gap < SEND_MS * 2 && flags === this.flags ? this.sent + SEND_MS : now; this.flags = flags;
    const s = new Array<number>(S.Length); s[S.T] = this.stamp(now - o.behind, this.mine?.[S.T]); s[S.X] = r3(o.x); s[S.Y] = r3(o.y); s[S.Z] = r3(o.z); s[S.QX] = r5(o.qx); s[S.QY] = r5(o.qy); s[S.QZ] = r5(o.qz); s[S.QW] = r5(o.qw); s[S.VX] = r3(o.vx); s[S.VY] = r3(o.vy); s[S.VZ] = r3(o.vz); s[S.Steer] = r3(o.steer); s[S.Rpm] = r3(o.rpm); s[S.Flags] = flags; s[S.Progress] = Math.round(o.progress); s[S.Yaw] = r3(o.yaw); s[S.Gas] = r2(o.gas); s[S.Gear] = o.gear; s[S.Slip] = r2(Math.min(2, o.slip)); s[S.SlipFront] = r2(Math.min(2, o.slipFront)); this.mine = s; this.send({ t: 's', s });
  }
  /** Para la tabla de posiciones: quien ya llegó según el servidor cuenta como terminado. */
  others(): { name: string; progress: number; done: number }[] { const res = this.room?.results ?? []; return [...this.remotes.values()].map((c) => { const i = res.findIndex((r) => r.id === c.id && r.time !== null); return { name: c.name, progress: c.buffer.pose.progress, done: i + 1 }; }); }
  /** El tráfico y las patrullas de aquí, fechados. */
  crowd(w: number[]): void { this.send({ t: 'w', w, ...(Number.isFinite(this.clock) && { at: Math.round(performance.now() + this.clock) }) }); }
  stop(): void { this.active = false; this.config = null; this.sync(); }
  dispose(): void { this.inWorld = false; this.stop(); this.close(); }
}
