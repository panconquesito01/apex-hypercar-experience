import { demandsMet } from '@/gameplay/progression/league';
import type { ActionId, DistrictId, EventInfo, MarkId, Profile, QualityPreset, RaceKind, RivalInfo, UpgradeId, VehicleBuild, WeatherKind } from '@/shared/contracts';

export const KIND: Record<RaceKind, string> = { circuit: 'Circuito', sprint: 'Sprint', timetrial: 'Contrarreloj', elimination: 'Eliminación', speedtrap: 'Radares', drift: 'Derrape', evasion: 'Evasión', drag: 'Arrancones', toll: 'Peajes' };
export const KIND_CODE: Record<RaceKind, string> = { circuit: 'CIR', sprint: 'SPR', timetrial: 'CRO', elimination: 'ELI', speedtrap: 'RAD', drift: 'DER', evasion: 'EVA', drag: 'ARR', toll: 'PEA' };
export const DISTRICT: Record<DistrictId, string> = { central: 'Centro', harbor: 'Puerto', heights: 'Las Alturas', ridge: 'La Sierra', expressway: 'Autopista', oceanfront: 'Costanera', oldtown: 'Costa Vieja', valley: 'El Valle', brumal: 'Brumal', foundry: 'La Fundición', campus: 'Ciudad Universitaria', lakeside: 'Lago Bruma', highlands: 'Tierras Altas' };
export const WEATHER: Record<WeatherKind, string> = { clear: 'Despejado', cloudy: 'Nublado', rain: 'Lluvia', storm: 'Tormenta', fog: 'Niebla' };
export const PRESET: Record<QualityPreset, string> = { auto: 'Automático', low: 'Bajo', medium: 'Medio', high: 'Alto', ultra: 'Ultra', custom: 'Personalizado' };
export const FINISH: Record<VehicleBuild['finish'], string> = { gloss: 'Brillante', metallic: 'Metálico', satin: 'Satinado', matte: 'Mate' };
export const MARK: Record<'wins' | 'total' | MarkId, { t: string; f: 'n' | 's' | 'c' }> = { wins: { t: 'Eventos ganados', f: 'n' }, total: { t: 'Botín acumulado', f: 'n' }, bounty: { t: 'Botín en una persecución', f: 'n' }, cost: { t: 'Costo para la ciudad', f: 'c' }, time: { t: 'Duración de una persecución', f: 's' }, taken: { t: 'Patrullas fuera de combate', f: 'n' }, paint: { t: 'Patrullas rozadas', f: 'n' }, blocks: { t: 'Bloqueos superados', f: 'n' }, spikes: { t: 'Clavos esquivados', f: 'n' }, breakers: { t: 'Estructuras derribadas', f: 'n' }, infractions: { t: 'Faltas distintas', f: 'n' } };
export const MEDAL = ['Sin medalla', 'Bronce', 'Plata', 'Oro'] as const;
export const UPGRADE: Record<UpgradeId, { name: string; effect: string }> = {
  engine: { name: 'Motor', effect: 'Más potencia y velocidad punta' },
  transmission: { name: 'Transmisión', effect: 'Cambios más rápidos y algo más de punta' },
  tires: { name: 'Neumáticos', effect: 'Más agarre en curva' },
  brakes: { name: 'Frenos', effect: 'Frenadas más cortas' },
  suspension: { name: 'Suspensión', effect: 'Menos balanceo, más control' },
  nitro: { name: 'Nitro', effect: 'Más duración y empuje' },
};
export const UPGRADE_IDS = Object.keys(UPGRADE) as UpgradeId[];
export const STAGE = ['De serie', 'Etapa 1', 'Etapa 2', 'Etapa 3'] as const;
export const ACTION: Record<ActionId, string> = {
  throttle: 'Acelerar', brake: 'Frenar / reversa', left: 'Girar a la izquierda', right: 'Girar a la derecha', handbrake: 'Freno de mano', nitro: 'Nitro', pulse: 'Pulso (cámara lenta)', shiftUp: 'Subir marcha', shiftDown: 'Bajar marcha',
  camera: 'Cambiar cámara', lookBack: 'Mirar atrás', lights: 'Luces', horn: 'Bocina', reset: 'Reposicionar el auto', interact: 'Interactuar', map: 'Mapa', pause: 'Pausa', diagnostics: 'Diagnóstico',
};
export const ACTION_GROUPS: { title: string; ids: ActionId[] }[] = [
  { title: 'Conducción', ids: ['throttle', 'brake', 'left', 'right', 'handbrake', 'nitro', 'pulse', 'shiftUp', 'shiftDown'] },
  { title: 'Vista y sistema', ids: ['camera', 'lookBack', 'lights', 'horn', 'interact', 'reset', 'map', 'pause', 'diagnostics'] },
];
export const DEFAULT_BUILD: VehicleBuild = { paint: '#8d9196', finish: 'metallic', clearcoat: 1, rims: '#2a2c2e', calipers: '#ffb224', rideHeight: 0, upgrades: { engine: 0, transmission: 0, tires: 0, brakes: 0, suspension: 0, nitro: 0 }, setup: { steering: 0, response: 0, brakes: 0, drift: 0, suspension: 0, gearing: 0, aero: 0, nitro: 0, turbo: 0 }, handling: 'grip' };

export const PAINTS: { hex: string; name: string }[] = [
  { hex: '#f1efe8', name: 'Blanco cal' }, { hex: '#8d9196', name: 'Gris grúa' }, { hex: '#34383b', name: 'Grafito' }, { hex: '#0b0c0d', name: 'Negro asfalto' },
  { hex: '#ffab17', name: 'Ámbar faro' }, { hex: '#e2571c', name: 'Naranja boya' }, { hex: '#c4161c', name: 'Rojo freno' }, { hex: '#5e0f18', name: 'Vino' },
  { hex: '#123f8c', name: 'Azul puerto' }, { hex: '#3f8fc4', name: 'Celeste costa' }, { hex: '#0e5a4a', name: 'Verde malecón' }, { hex: '#a5b524', name: 'Lima señal' },
];
export const RIMS = [{ hex: '#17191b', name: 'Negro' }, { hex: '#4a4e52', name: 'Antracita' }, { hex: '#b9bdc0', name: 'Plata' }, { hex: '#a5722e', name: 'Bronce' }, { hex: '#c79a3a', name: 'Oro viejo' }, { hex: '#eceae4', name: 'Blanco' }];
export const CALIPERS = [{ hex: '#ffb224', name: 'Ámbar' }, { hex: '#c4161c', name: 'Rojo' }, { hex: '#1f5fb8', name: 'Azul' }, { hex: '#2f8f57', name: 'Verde' }, { hex: '#dfe1e2', name: 'Plata' }, { hex: '#17191b', name: 'Negro' }];

/** Reputación necesaria para correr: la mayor entre la del evento y la de su rival. */
export function eventGate(e: EventInfo, rivals: RivalInfo[]): number {
  const r = e.rivalId ? rivals.find((x) => x.id === e.rivalId) : undefined;
  return Math.max(e.requiredReputation, r?.requiredReputation ?? 0);
}
/** Un duelo exige lo mismo que su evento: así la clasificación y el botón nunca se contradicen. */
export const rivalGate = (r: RivalInfo, events: EventInfo[]): number => Math.max(r.requiredReputation, events.find((e) => e.rivalId === r.id)?.requiredReputation ?? 0);
export type RivalState = 'defeated' | 'open' | 'pending' | 'locked';
export const rivalState = (r: RivalInfo, p: Profile | null, events: EventInfo[]): RivalState => (p?.defeatedRivals.includes(r.id) ? 'defeated' : (p?.reputation ?? 0) >= rivalGate(r, events) ? (p && demandsMet(r.id, p) ? 'open' : 'pending') : 'locked');
