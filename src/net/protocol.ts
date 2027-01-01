/** Mensajes entre el juego y el servidor de salas. Lo comparten ambos lados: sin dependencias de navegador ni de Node. */
import type { DuelAsk, DuelSay } from './challenge.ts';
import type { UpgradeLevel, VehicleBuild, WeatherKind } from '@/shared/contracts';

export const PROTOCOL = 7, WS_PATH = '/api/salas' /* la misma ruta en el servidor local y en Vercel (api/salas.js) */, MAX_PLAYERS = 8, SEND_MS = 50, NAME_MAX = 16, CHAT_MAX = 120;
export type RoomPhase = 'lobby' | 'loading' | 'race' | 'roam';
export interface RoomConfig { mode: 'roam' | 'race'; event: string; hour: number; weather: WeatherKind; equal: boolean; collisions: boolean; open: boolean; /** Partida abierta: cada quien sigue en su conducción libre y los demás entran y salen cuando quieren. No hay sala de espera. */ live: boolean }
export interface Member { id: number; name: string; vehicle: string; build: VehicleBuild; ready: boolean; host: boolean; where: 'room' | 'loading' | 'track' }
/** time null = no terminó. */
export interface RaceRow { id: number; name: string; vehicle: string; time: number | null }
export interface RoomState { code: string; phase: RoomPhase; members: Member[]; config: RoomConfig; results: RaceRow[] }
export interface RoomSummary { code: string; host: string; players: number; phase: RoomPhase; mode: RoomConfig['mode']; event: string; live: boolean }

export type ClientMsg = DuelAsk
  | { t: 'hello'; v: number; name: string; vehicle: string; build: VehicleBuild; /** Identificador al azar de este navegador: al volver reemplaza a su propia conexión caída en vez de aparecer dos veces. */ who?: string; /** Retoma el mismo jugador tras un corte. */ resume?: { id: number; key: string }; /** Si el servidor ya no lo recuerda, vuelve a levantar la sala. */ restore?: { code: string; config: RoomConfig }; /** Entra directo a esta sala. */ find?: string; /** Si esta copia del servidor no tiene al jugador ni la sala, responde `miss` y se vuelve a marcar: el alojamiento reparte entre varias. */ soft?: boolean }
  | { t: 'list' } | { t: 'create'; live?: Partial<RoomConfig> } | { t: 'join'; code: string } | { t: 'leave' }
  | { t: 'ready'; on: boolean } | { t: 'car'; vehicle: string; build: VehicleBuild } | { t: 'config'; patch: Partial<RoomConfig> } | { t: 'kick'; id: number } | { t: 'chat'; text: string }
  | { t: 'start' } | { t: 'enter' } | { t: 'loaded' } | { t: 'finish'; time: number } | { t: 'back' } | { t: 'end' }
  | { t: 'here'; on: boolean; vehicle: string; build: VehicleBuild } | { t: 'w'; w: number[]; /** Reloj del servidor al enviarlo. */ at?: number } | { t: 'hit'; to: number; a: number[] }
  | { t: 's'; s: number[] } | { t: 'ping'; at: number };
export type ServerMsg = DuelSay
  | { t: 'welcome'; id: number; key: string; urls: string[]; /** Segundos tras los que conviene renovar la conexión; 0 = nunca. */ ttl: number } | { t: 'rooms'; rooms: RoomSummary[] } | { t: 'room'; room: RoomState } | { t: 'out'; reason: string } | { t: 'error'; text: string } | { t: 'miss' }
  | { t: 'launch'; grid: number[] } | { t: 'go' } | { t: 'end'; reason: string } | { t: 'chat'; from: string; text: string } | { t: 's'; id: number; s: number[] } | { t: 'w'; id: number; w: number[]; at?: number } | { t: 'hit'; a: number[] } | { t: 'pong'; at: number; /** Reloj del servidor, para que todos fechen igual. */ now: number };

/** Milisegundos del reloj del servidor, recortados para que quepan en pocos dígitos. */
export const CLOCK_WRAP = 1e9;
/** Estado de un auto en un arreglo plano: es lo que más se repite. */
export const enum S { T, X, Y, Z, QX, QY, QZ, QW, VX, VY, VZ, Steer, Rpm, Flags, Progress, /** Giro sobre la vertical (rad/s). */ Yaw, Gas, Gear, /** Derrape de las ruedas traseras y delanteras. */ Slip, SlipFront, Length }
export const enum F { Brake = 1, Nitro = 2, Lights = 4, /** En pausa o con la pestaña oculta: su auto no estorba. */ Paused = 8, Hand = 16, Air = 32 }
export const validState = (v: unknown): v is number[] => Array.isArray(v) && v.length === S.Length && v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e10);

/** Tráfico y patrullas de quien los simula (ver Crowd.ts). El contenido lo comprueba quien lo recibe. */
export const CROWD_MAX = 640;
export const validCrowd = (v: unknown, max = CROWD_MAX): v is number[] => Array.isArray(v) && v.length <= max && v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e7);

const WEATHERS: readonly WeatherKind[] = ['clear', 'cloudy', 'rain', 'storm', 'fog'];
export const defaultConfig = (): RoomConfig => ({ mode: 'race', event: 'vuelta-meridian', hour: 17, weather: 'clear', equal: true, collisions: true, open: true, live: false });
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\p{C}<>]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
export const cleanName = (v: unknown): string => text(v, NAME_MAX) || 'Piloto';
export const cleanChat = (v: unknown): string => text(v, CHAT_MAX);
export const cleanCode = (v: unknown): string => (typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) : '');
export function mergeConfig(c: RoomConfig, p: unknown): RoomConfig {
  const q = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>, out = { ...c };
  if (q.mode === 'roam' || q.mode === 'race') out.mode = q.mode;
  if (typeof q.event === 'string' && /^[a-z0-9-]{1,40}$/.test(q.event)) out.event = q.event;
  if (typeof q.hour === 'number' && q.hour >= 0 && q.hour < 24) out.hour = q.hour;
  if (WEATHERS.includes(q.weather as WeatherKind)) out.weather = q.weather as WeatherKind;
  for (const k of ['equal', 'collisions', 'open', 'live'] as const) if (typeof q[k] === 'boolean') out[k] = q[k];
  if (out.live) { out.mode = 'roam'; out.equal = false; }
  return out;
}
/** El identificador del auto se vuelve a comprobar en cada cliente contra su propio catálogo. */
export function cleanBuild(v: unknown): VehicleBuild {
  const b = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, u = (b.upgrades && typeof b.upgrades === 'object' ? b.upgrades : {}) as Record<string, unknown>, t = (b.setup && typeof b.setup === 'object' ? b.setup : {}) as Record<string, unknown>;
  const hex = (x: unknown, d: string): string => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x : d), num = (x: unknown, a: number, z: number, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.min(z, Math.max(a, x)) : d), lv = (x: unknown): UpgradeLevel => Math.floor(num(x, 0, 4, 0)) as UpgradeLevel;
  return { paint: hex(b.paint, '#8d9196'), finish: (['gloss', 'metallic', 'matte', 'satin'] as const).find((f) => f === b.finish) ?? 'gloss', clearcoat: num(b.clearcoat, 0, 1, 1), rims: hex(b.rims, '#2a2c2e'), calipers: hex(b.calipers, '#ffb224'), rideHeight: num(b.rideHeight, -1, 1, 0), upgrades: { ecu: lv(u.ecu), intake: lv(u.intake), exhaust: lv(u.exhaust), turbo: lv(u.turbo), transmission: lv(u.transmission), clutch: lv(u.clutch), tires: lv(u.tires), brakes: lv(u.brakes), suspension: lv(u.suspension), weight: lv(u.weight), differential: lv(u.differential), nitro: lv(u.nitro), aero: lv(u.aero) }, setup: { steering: num(t.steering, -1, 1, 0), response: num(t.response, -1, 1, 0), brakes: num(t.brakes, -1, 1, 0), drift: num(t.drift, -1, 1, 0), suspension: num(t.suspension, -1, 1, 0), gearing: num(t.gearing, -1, 1, 0), aero: num(t.aero, -1, 1, 0), nitro: num(t.nitro, -1, 1, 0), turbo: num(t.turbo, -1, 1, 0) }, handling: b.handling === 'drift' ? 'drift' : 'grip' };
}
