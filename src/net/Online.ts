/** Lado del jugador: conexión, estado para la interfaz y autos de los demás. */
import * as THREE from 'three';
import { create } from 'zustand';
import type { VehicleBuild } from '@/shared/contracts';
import type { VehicleLibrary } from '@/assets/loaders/VehicleLibrary';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import { DRIVE } from '@/vehicles/config/specs';
import { F, PROTOCOL, S, SEND_MS, WS_PATH, cleanCode, cleanName, validState, type ClientMsg, type Member, type RoomConfig, type RoomState, type RoomSummary, type ServerMsg } from './protocol';
import { RemoteCar } from './RemoteCar';

export interface NetState { status: 'off' | 'connecting' | 'on'; me: number; name: string; rooms: RoomSummary[]; room: RoomState | null; chat: { from: string; text: string; n: number }[]; error: string; urls: string[]; ping: number | null }
const NAME_KEY = 'apex-hypercar:nombre';
const storedName = (): string => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };
export const useNet = create<NetState>(() => ({ status: 'off', me: 0, name: typeof localStorage === 'undefined' ? '' : storedName(), rooms: [], room: null, chat: [], error: '', urls: [], ping: null }));

export interface OnlineEvents { launch(grid: number[], config: RoomConfig): void; go(): void; end(reason: string): void; vehicle(): { vehicle: string; build: VehicleBuild }; message(from: string, text: string): void }
export interface OwnState { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number; vx: number; vy: number; vz: number; steer: number; rpm: number; brake: boolean; nitro: boolean; lights: boolean; progress: number }
const r3 = (v: number): number => Math.round(v * 1000) / 1000, r5 = (v: number): number => Math.round(v * 1e5) / 1e5;

export class Online {
  readonly remotes = new Map<number, RemoteCar>(); readonly group = new THREE.Group(); /** En pista (o entrando) con la sala. */ active = false; config: RoomConfig | null = null; grid: number[] = []; private ws: WebSocket | null = null; private next: WebSocket | null = null; private old: WebSocket | null = null; private seat: { id: number; key: string } | null = null; private tries = 0; private misses = 0; private lastCode = ''; private hosted = false; private renewAt = 0; private timer = 0; private sent = 0; private pingAt = 0; private pinger = 0; private chatN = 0;
  constructor(private readonly lib: VehicleLibrary, private readonly physics: () => PhysicsWorld, private readonly on: OnlineEvents) {}
  private get room(): RoomState | null { return useNet.getState().room; }
  get me(): Member | undefined { const s = useNet.getState(); return s.room?.members.find((m) => m.id === s.me); }

  connect(name: string): void {
    const clean = cleanName(name); try { localStorage.setItem(NAME_KEY, clean); } catch { /* sin almacenamiento, el nombre dura la sesión */ }
    this.close(); useNet.setState({ status: 'connecting', name: clean, error: '', rooms: [], room: null, chat: [] }); this.open();
    this.pinger = window.setInterval(() => { this.pingAt = performance.now(); this.send({ t: 'ping', at: this.pingAt }); if (!this.room) this.send({ t: 'list' }); if (this.renewAt && this.pingAt > this.renewAt) this.renew(); }, 2500);
  }
  /** Abre una conexión: retoma al jugador, o entra a la sala `find`. La anterior sigue viva hasta que la nueva sirve. */
  private open(find = '', soft = true): void {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`), room = this.room, seat = find ? null : this.seat; this.next = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name: useNet.getState().name, ...this.on.vehicle(), ...(seat && { resume: seat }), ...(find ? { find } : room && { find: room.code, restore: { code: room.code, config: room.config } }), soft: soft && (find !== '' || (seat !== null && room !== null)) } satisfies ClientMsg));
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
    const had = !!this.seat, kept = useNet.getState().error; this.close(); useNet.setState({ error: kept || (had ? 'Se perdió la conexión con el servidor de salas.' : 'No se pudo conectar con las salas. Inténtalo de nuevo en un momento.') }); if (this.active) this.on.end('Se perdió la conexión.');
  }
  /** Antes de que el alojamiento corte por tiempo. Una pestaña olvidada fuera de una sala no se renueva: gastaría para nada. */
  private renew(): void { this.renewAt = 0; if (!this.room && document.hidden) { this.close(); return; } if (!this.next) this.open(); }
  close(): void { const all = [this.ws, this.next, this.old]; this.ws = this.next = this.old = null; this.seat = null; this.tries = this.misses = this.renewAt = 0; clearInterval(this.pinger); clearTimeout(this.timer); for (const w of all) w?.close(1000); useNet.setState({ status: 'off', room: null, rooms: [], ping: null, error: '' }); }
  send(m: ClientMsg): void { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  join(code: string): void { useNet.setState({ error: '' }); this.lastCode = cleanCode(code); this.send({ t: 'join', code: this.lastCode }); }

  private receive(m: ServerMsg): void {
    switch (m.t) {
      case 'welcome': {
        const moved = this.seat !== null && this.seat.id !== m.id || this.seat !== null && this.seat.key !== m.key; this.seat = { id: m.id, key: m.key }; this.hosted = m.ttl > 0; this.renewAt = m.ttl ? performance.now() + m.ttl * 1000 : 0; useNet.setState({ status: 'on', me: m.id, urls: m.urls });
        if (moved && this.active) this.on.end('El servidor de salas se reinició. Volviste a la sala.'); break;
      }
      case 'rooms': useNet.setState({ rooms: m.rooms }); break;
      case 'room': { const fresh = !this.room; useNet.setState((s) => ({ room: m.room, error: '', chat: fresh ? [] : s.chat })); this.sync(); break; }
      case 'out': if (!this.room) this.seat = null; useNet.setState({ room: null, chat: [], error: m.reason }); if (this.active) this.on.end(m.reason || 'Saliste de la sala.'); break;
      case 'miss': if (!this.hosted) useNet.setState({ error: 'No existe una sala con ese código.' }); else if (!this.next && !this.misses) this.missed(this.lastCode); break;
      case 'error': useNet.setState({ error: m.text }); break;
      case 'launch': if (this.room) { this.grid = m.grid; this.config = this.room.config; this.active = true; this.on.launch(m.grid, this.config); } break;
      case 'go': this.on.go(); break;
      case 'end': if (this.active) this.on.end(m.reason); break;
      case 'chat': useNet.setState((s) => ({ chat: [...s.chat.slice(-39), { from: m.from, text: m.text, n: ++this.chatN }] })); this.on.message(m.from, m.text); break;
      case 's': if (validState(m.s)) this.remotes.get(m.id)?.buffer.push(m.s, performance.now()); break;
      case 'pong': if (m.at === this.pingAt) useNet.setState({ ping: Math.round(performance.now() - m.at) }); break;
    }
  }
  /** Iguala los autos en escena con quienes están en pista. */
  sync(): void {
    const s = useNet.getState(), on = new Set<number>(); if (this.active) for (const m of s.room?.members ?? []) { if (m.id === s.me || m.where !== 'track') continue; on.add(m.id); if (!this.remotes.has(m.id)) { const c = new RemoteCar(m.id, m.name, DRIVE.has(m.vehicle) ? m.vehicle : 'ccx', m.build, this.lib, this.physics(), this.config?.collisions ?? false); this.remotes.set(m.id, c); this.group.add(c.visual.group); } }
    for (const [id, c] of this.remotes) if (!on.has(id)) { c.dispose(); this.remotes.delete(id); }
  }
  step(now: number, me: { x: number; z: number }): void { for (const c of this.remotes.values()) c.step(now, me); }
  share(now: number, o: OwnState): void {
    if (now - this.sent < SEND_MS - 4 || this.me?.where !== 'track') return; this.sent = now;
    const s = new Array<number>(S.Length); s[S.T] = Math.round(performance.now()); s[S.X] = r3(o.x); s[S.Y] = r3(o.y); s[S.Z] = r3(o.z); s[S.QX] = r5(o.qx); s[S.QY] = r5(o.qy); s[S.QZ] = r5(o.qz); s[S.QW] = r5(o.qw); s[S.VX] = r3(o.vx); s[S.VY] = r3(o.vy); s[S.VZ] = r3(o.vz); s[S.Steer] = r3(o.steer); s[S.Rpm] = r3(o.rpm); s[S.Flags] = (o.brake ? F.Brake : 0) | (o.nitro ? F.Nitro : 0) | (o.lights ? F.Lights : 0); s[S.Progress] = Math.round(o.progress); this.send({ t: 's', s });
  }
  /** Para la tabla de posiciones: quien ya llegó según el servidor cuenta como terminado. */
  others(): { name: string; progress: number; done: number }[] { const res = this.room?.results ?? []; return [...this.remotes.values()].map((c) => { const i = res.findIndex((r) => r.id === c.id && r.time !== null); return { name: c.name, progress: c.buffer.pose.progress, done: i + 1 }; }); }
  stop(): void { this.active = false; this.config = null; this.sync(); }
  dispose(): void { this.stop(); this.close(); }
}
