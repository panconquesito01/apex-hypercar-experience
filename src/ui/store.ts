import { create } from 'zustand';
import type { BustResult, Diagnostics, EventInfo, GameApi, HudFrame, Profile, RaceResult, RivalInfo, Screen, Settings, VehicleInfo, WorldMapData } from '@/shared/contracts';
import type { Scene } from '@/gameplay/career/story';
import type { GpuInfo } from '@/shared/gpu';

/** Estado grueso (cambia por eventos, no por fotograma). El juego escribe; React lee. */
export interface Shot { id: number; src: string; kind: 'finish' | 'trap'; full: boolean; won: boolean; /** 0 = la prueba no tiene puestos. */ place: number; time: number; speed: number; vehicle: string; event: string }
export interface UiState {
  screen: Screen; loading: { progress: number; label: string; error: string | null };
  profile: Profile | null; settings: Settings | null;
  vehicles: VehicleInfo[]; events: EventInfo[]; rivals: RivalInfo[]; map: WorldMapData | null;
  previewVehicle: string | null; vehicleLoading: boolean;
  result: RaceResult | null; bust: BustResult | null;
  /** Última foto; `full` ocupa la pantalla (llegada) y si no, es una copia chica (radar y salas). */ shot: Shot | null; finishShot: Shot | null;
  /** Escena de la historia en pantalla. */ scene: Scene | null;
  toasts: { id: number; title: string; detail?: string; tone: 'info' | 'good' | 'bad' }[];
  diagnosticsOpen: boolean; mapOpen: boolean; /** La pausa la puso el teléfono al quedar en vertical: se muestra el aviso de girarlo. */ upright: boolean; gpuWarning: string | null; adapter: string; gpu: GpuInfo | null; padConnected: boolean;
}
export const useUi = create<UiState>(() => ({
  screen: 'loading', loading: { progress: 0, label: 'Iniciando', error: null }, profile: null, settings: null, vehicles: [], events: [], rivals: [], map: null,
  previewVehicle: null, vehicleLoading: false, result: null, bust: null, shot: null, finishShot: null, scene: null, toasts: [], diagnosticsOpen: false, mapOpen: false, upright: false, gpuWarning: null, adapter: '', gpu: null, padConnected: false,
}));

/** Mutables compartidos por fotograma; la UI los lee en su propio rAF. */
export const hudFrame: HudFrame = {
  telemetry: { speed: 0, rpm: 900, idleRpm: 900, maxRpm: 8000, gear: 1, gears: 7, throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: 1, nitroActive: false, pulse: 1, pulseOn: false, boost: 0, boostBar: 0, nitroKit: false, slip: 0, drifting: false, airborne: false, surface: 'asphalt', x: 0, y: 0, z: 0, heading: 0 },
  race: null, pursuit: { level: 0, state: 'none', evade: 0, bust: 0, units: 0, duration: 0, bounty: 0, backup: 0, taken: 0, evaded: 0, cost: 0, infractions: 0, hidden: false, heat: 0 }, drift: { state: 'idle', points: 0, mult: 1, angle: 0, grace: 0, label: '', links: 0 }, blips: [], gps: null, waypoint: null, route: null, radio: null, prompt: null, district: '', clock: 18, tags: [],
};
export const diagnostics: { current: Diagnostics | null } = { current: null };

let api: GameApi | null = null;
export const bindGameApi = (g: GameApi): void => { api = g; };
export const game = (): GameApi => { if (!api) throw new Error('GameApi no inicializada'); return api; };

let toastId = 0;
export function toast(title: string, detail?: string, tone: 'info' | 'good' | 'bad' = 'info'): void {
  const id = ++toastId;
  useUi.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, title, detail, tone }] }));
  setTimeout(() => useUi.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200);
}
