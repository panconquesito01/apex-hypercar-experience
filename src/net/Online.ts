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
  readonly remotes = new Map<number, RemoteCar>(); readonly group = new THREE.Group(); /** En pista (o entrando) con la sala. */ active = false; config: RoomConfig | null = null; grid: number[] = []; private ws: WebSocket | null = null; private sent = 0; private pingAt = 0; private pinger = 0; private chatN = 0;
  constructor(private readonly lib: VehicleLibrary, private readonly physics: () => PhysicsWorld, private readonly on: OnlineEvents) {}
  private get room(): RoomState | null { return useNet.getState().room; }
  get me(): Member | undefined { const s = useNet.getState(); return s.room?.members.find((m) => m.id === s.me); }

  connect(name: string): void {
    const clean = cleanName(name); try { localStorage.setItem(NAME_KEY, clean); } catch { /* sin almacenamiento, el nombre dura la sesión */ }
    this.close(); useNet.setState({ status: 'connecting', name: clean, error: '', rooms: [], room: null, chat: [] });
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`); this.ws = ws;
    ws.onopen = () => { this.send({ t: 'hello', v: PROTOCOL, name: clean, ...this.on.vehicle() }); this.pinger = window.setInterval(() => { this.pingAt = performance.now(); this.send({ t: 'ping', at: this.pingAt }); if (!this.room) this.send({ t: 'list' }); }, 2500); };
    ws.onmessage = (e) => { if (this.ws === ws && typeof e.data === 'string') this.receive(JSON.parse(e.data) as ServerMsg); };
    ws.onclose = () => { if (this.ws !== ws) return; const had = useNet.getState().status === 'on', kept = useNet.getState().error; this.ws = null; clearInterval(this.pinger); useNet.setState({ status: 'off', room: null, ping: null, error: kept || (had ? 'Se perdió la conexión con el servidor de salas.' : 'No hay servidor de salas. Abre el juego con Iniciar-APEX.ps1.') }); if (this.active) this.on.end('Se perdió la conexión.'); };
  }
  close(): void { const ws = this.ws; this.ws = null; clearInterval(this.pinger); ws?.close(); useNet.setState({ status: 'off', room: null, rooms: [], ping: null, error: '' }); }
  send(m: ClientMsg): void { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  join(code: string): void { useNet.setState({ error: '' }); this.send({ t: 'join', code: cleanCode(code) }); }

  private receive(m: ServerMsg): void {
    switch (m.t) {
      case 'welcome': useNet.setState({ status: 'on', me: m.id, urls: m.urls }); break;
      case 'rooms': useNet.setState({ rooms: m.rooms }); break;
      case 'room': { const fresh = !this.room; useNet.setState((s) => ({ room: m.room, error: '', chat: fresh ? [] : s.chat })); this.sync(); break; }
      case 'out': useNet.setState({ room: null, chat: [], error: m.reason }); if (this.active) this.on.end(m.reason || 'Saliste de la sala.'); break;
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
