/** Datos ficticios del banco de pruebas. Nada de esto llega al juego. */
import type { DistrictId, EventInfo, GameApi, Profile, RaceHud, RaceKind, RivalInfo, Settings, VehicleInfo, WorldMapData } from '@/shared/contracts';
import { DEFAULT_BUILD } from '../labels';
import { hudFrame, toast, useUi } from '../store';

const car = (id: string, name: string, year: number, price: number, rep: number, hp: number | null, r: [number, number, number, number]): VehicleInfo => ({
  id, name, brand: name.split(' ')[0]!, year, price, requiredReputation: rep, performance: Math.round(r[0] * 900), cls: r[0] > 0.88 ? 'S' : r[0] > 0.84 ? 'A' : 'B', drivetrain: id === 'gemera' ? 'AWD' : 'RWD', specs: { powerHp: hp, torqueNm: hp ? Math.round(hp * 0.95) : null, massKg: id === 'ccx' ? null : 1420, topSpeedKmh: id === 'cc850' ? null : 400, gears: 7 },
  ratings: { speed: r[0], acceleration: r[1], handling: r[2], braking: r[3], drift: 0.6 }, trait: 'Carácter de muestra', engine: 'Motor de muestra', blurb: 'Texto de muestra: carrocería baja, reacción inmediata y un final de recta que exige respeto.', author: 'Autor de prueba', license: 'CC-BY-4.0', sourceUrl: id === 'one-1' ? '' : 'https://example.com/modelo',
});
export const vehicles: VehicleInfo[] = [
  car('ccx', 'Koenigsegg CCX', 2006, 0, 0, 806, [0.7, 0.66, 0.6, 0.62]), car('agera-rs', 'Koenigsegg Agera RS', 2015, 185000, 400, 1160, [0.84, 0.8, 0.78, 0.76]), car('one-1', 'Koenigsegg One:1', 2014, 240000, 900, 1341, [0.86, 0.86, 0.84, 0.82]),
  car('regera', 'Koenigsegg Regera', 2015, 310000, 1500, 1500, [0.88, 0.92, 0.7, 0.78]), car('gemera', 'Koenigsegg Gemera', 2021, 345000, 2200, 1700, [0.85, 0.93, 0.74, 0.8]), car('cc850', 'Koenigsegg CC850', 2023, 420000, 3200, null, [0.9, 0.88, 0.83, 0.85]),
  car('jesko-attack', 'Koenigsegg Jesko Attack', 2023, 560000, 4500, 1600, [0.91, 0.95, 0.97, 0.95]), car('jesko-absolut', 'Koenigsegg Jesko Absolut', 2021, 690000, 6000, 1600, [1, 0.94, 0.8, 0.88]),
];
const DIST: [DistrictId, string, number, number][] = [['central', 'Centro Prisma', 0, 0], ['harbor', 'Puerto Salitre', -1500, 1300], ['heights', 'Las Alturas', 700, -1500], ['ridge', 'Sierra Quebrada', 2000, -1600], ['expressway', 'Anillo Expreso', 1700, 500], ['oceanfront', 'Costa Rápida', 300, 1650]];
const KINDS: RaceKind[] = ['circuit', 'sprint', 'timetrial', 'elimination', 'speedtrap', 'drift', 'evasion', 'drag', 'toll'];
const RN = [['Vela Ortiz', 'Marea Alta'], ['Bruno Salas', 'Ceniza'], ['Iara Quispe', 'La Notaria'], ['Teo Barragán', 'Contrafuego'], ['Nadia Ferro', 'Sal Gruesa'], ['Ulises Pardo', 'Kilómetro Cero'], ['Cruz Medina', 'Persiana']];
export const rivals: RivalInfo[] = RN.map(([name, alias], i) => ({ id: `r${i + 1}`, rank: i + 1, name: name!, alias: alias!, bio: 'Aprendió las curvas del puerto repartiendo hielo de madrugada. Frena tarde, sale limpio y nunca repite la misma línea dos veces.', specialty: KINDS[i]!, vehicle: vehicles[7 - i]!.id, paint: '#c4161c', skill: 0.9 - i * 0.08, aggression: 0.5, requiredReputation: (7 - i) * 450 - 450 }));
const EN = ['Costa Rápida', 'Vuelta del Muelle', 'Túnel Norte', 'Última Salida', 'Radar de Medianoche', 'Horquilla Vieja', 'Sirena Larga', 'Circuito Prisma', 'Grúas y Neón', 'Bajada del Mirador', 'Anillo Completo', 'Lluvia en el Centro', 'Duelo: Persiana', 'Duelo: Kilómetro Cero'];
export const events: EventInfo[] = EN.map((name, i) => { const d = DIST[i % 6]!; return { id: `e${i}`, name, kind: KINDS[i % 7]!, district: d[0], laps: i % 7 === 0 ? 3 : 1, lengthKm: 2.4 + i * 0.6, reward: 4500 + i * 1800, reputation: 60 + i * 25, requiredReputation: i * 130, rivalId: i === 12 ? 'r7' : i === 13 ? 'r6' : null, x: d[2] + ((i * 317) % 500) - 250, z: d[3] - ((i * 211) % 400), stage: 15 - (i % 3), tag: null, brand: null, duel: 0, pi: 220 + i * 30, maxClass: null, racers: 6, challenge: i % 3 === 2, seconds: 95 + i * 9, targets: null, night: i % 3 !== 0, weather: i % 4 === 0 ? 'rain' : null, description: 'Avenida ancha hasta el faro y regreso por la rampa. El asfalto se levanta en la segunda chicana.' }; });

function line(...p: number[]): Float32Array { return new Float32Array(p); }
function curve(n: number, f: (t: number) => [number, number]): Float32Array { const o = new Float32Array(n * 2 + 2); for (let i = 0; i <= n; i++) { const [x, z] = f(i / n); o[i * 2] = x; o[i * 2 + 1] = z; } return o; }
export function world(): WorldMapData {
  const roads: WorldMapData['roads'] = [], shore = (x: number): number => 2050 + Math.sin(x / 700) * 190;
  for (let i = -7; i <= 7; i++) { roads.push({ points: line(i * 160, -900, i * 160, 1100), width: i % 3 ? 11 : 20, cls: i % 3 ? 'street' : 'avenue' }, { points: line(-1120, i * 140, 1120, i * 140), width: i % 3 ? 11 : 20, cls: i % 3 ? 'street' : 'avenue' }); }
  for (let i = 0; i < 9; i++) roads.push({ points: line(-2500 + i * 150, 900, -2500 + i * 150, 1750), width: 9, cls: i % 2 ? 'alley' : 'street' }, { points: line(-2500, 900 + i * 100, -1120, 900 + i * 100), width: 10, cls: 'street' });
  roads.push({ points: curve(90, (t) => [Math.cos(t * 6.283) * 1900 + 100, Math.sin(t * 6.283) * 1550 + 50]), width: 30, cls: 'highway' });
  roads.push({ points: curve(80, (t) => [-2700 + t * 5500, shore(-2700 + t * 5500) - 150]), width: 18, cls: 'coastal' });
  roads.push({ points: curve(120, (t) => [900 + t * 1900, -1200 - t * 900 + Math.sin(t * 22) * 260]), width: 12, cls: 'mountain' });
  roads.push({ points: curve(30, (t) => [1120 + t * 850, 420 * Math.sin(t * 1.6)]), width: 12, cls: 'ramp' });
  const coast: number[] = [];
  for (let x = -3000; x <= 3000; x += 100) coast.push(x, shore(x));
  coast.push(3000, 2700, -3000, 2700);
  return { bounds: { minX: -3000, minZ: -2500, maxX: 3000, maxZ: 2700 }, roads, blocks: Float32Array.from(Array.from({ length: 900 }, (_, i) => [((i * 73) % 60) * 55 - 1650, Math.floor(i / 15) * 45 - 1500, 0, 34, 28, i % 9 ? 0 : 1]).flat()), coast: new Float32Array(coast), water: [], districts: DIST.map(([id, name, x, z]) => ({ id, name, x, z })) };
}
export const settings = (): Settings => ({
  graphics: { preset: 'medium', renderScale: 0.9, dynamicResolution: true, maxFps: 60, antialias: 'fxaa', shadows: 2, reflections: 1, drawDistance: 1400, traffic: 0.6, vegetation: 0.6, particles: 0.7, motionBlur: 0.3, bloom: 0.4, ambientOcclusion: false, volumetrics: false, vehicleDetail: 1, anisotropy: 8 },
  audio: { master: 0.8, engine: 0.9, effects: 0.8, ambient: 0.6, ui: 0.7, music: 0.5 },
  gameplay: { units: 'kmh', difficulty: 'normal', tractionControl: true, abs: true, stability: 0.5, autoShift: true, cameraShake: 0.6, reducedMotion: false, highContrast: false, hudScale: 1, hudOpacity: 1, hudHide: [], timeFlow: true },
  keys: { throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], handbrake: ['Space'], nitro: ['ShiftLeft'], pulse: ['KeyX'], camera: ['KeyC'], lookBack: ['KeyB'], reset: ['KeyR'], lights: ['KeyL'], map: ['KeyM'], pause: ['Escape', 'KeyP'], diagnostics: ['F3'], interact: ['Enter'], shiftUp: ['KeyE'], shiftDown: ['KeyQ'], horn: ['KeyH'] },
  touch: { show: 'auto', steering: 'slide', sensitivity: 1, autoThrottle: false, swap: false, vibration: true, size: 1, inset: 0, lift: 0 }, gamepad: { deadzone: 0.12, steerCurve: 1.6, vibration: 0.7 },
});
export const profile = (): Profile => ({
  version: 1, places: [], garage: { 'agera-rs': { source: 'dealer', date: '2027-01-01T00:00:00Z', meters: 82000, paid: 185000 }, ccx: { source: 'starter', date: '2027-01-01T00:00:00Z', meters: 4000, paid: 0 } }, favorites: ['ccx'], recent: ['agera-rs'], career: { stage: 14, started: true, log: {}, seen: [] }, vehicle: 'agera-rs', owned: ['ccx', 'agera-rs'], builds: { 'agera-rs': { ...DEFAULT_BUILD, paint: '#ffab17', upgrades: { ...DEFAULT_BUILD.upgrades, ecu: 2, tires: 3, nitro: 1 } } }, credits: 48650, reputation: 1240, defeatedRivals: ['r7'], heat: { 'agera-rs': 2.4 }, strikes: { ccx: 1 }, marks: { time: 140, infractions: 4, cost: 9000 }, tokens: { pardon: 1, release: 0 },
  completed: { e0: { best: 143.27, medal: 3, wins: 2 }, e1: { best: 88.4, medal: 2, wins: 1 }, e5: { best: 18450, medal: 1, wins: 1 }, e12: { best: 171.9, medal: 3, wins: 1 } },
  stats: { distance: 412600, topSpeed: 104.4, races: 23, wins: 14, pursuits: 9, escapes: 6, busts: 3, longestPursuit: 412, bounty: 38400, driftScore: 18450, playTime: 21340 },
});

export const race = (kind: RaceKind): RaceHud => ({
  name: 'Vuelta del Muelle', kind, position: 3, racers: kind === 'drift' ? 1 : 6, lap: 2, laps: kind === 'circuit' ? 3 : 1, time: 83.4, remaining: 1840, timeLimit: kind === 'drift' ? 90 : 0, countdown: -1, score: 12400, engineHeat: 0.3, shift: kind === 'drag' ? 'ready' : 'none', targetScore: kind === 'drift' ? 20000 : 0,
  standings: kind === 'drift' ? [] : [['Marea Alta', 46], ['Ceniza', 12], ['Tú', 0], ['La Notaria', -8], ['Kilómetro Cero', -31], ['Persiana', -120]].map(([n, g]) => ({ name: n as string, gap: g as number, isPlayer: n === 'Tú' })),
});

/** Registro de llamadas para comprobar desde Playwright qué pidió la interfaz. */
export const calls: string[] = [];
export function mockApi(): GameApi {
  const log = (n: string, ...a: unknown[]): void => { if (n !== 'uiSound') calls.push(`${n}(${a.map((x) => JSON.stringify(x)).join(',')})`); };
  const set = useUi.setState, P = (): Profile => useUi.getState().profile!;
  const to = (n: string, patch: Partial<ReturnType<typeof useUi.getState>>) => (): void => { log(n); set(patch); };
  return {
    sellPrice: () => 90000, sellVehicle: () => true, favorite: (id) => { const f = P().favorites; set({ profile: { ...P(), favorites: f.includes(id) ? f.filter((x) => x !== id) : [...f, id] } }); }, chooseStarter: () => true, drive: to('drive', { screen: 'driving' }), sceneDone: () => set({ scene: null }), guideTo: to('guideTo', { screen: 'driving' }),
    claimPrize: () => {}, releaseVehicle: () => true, releaseCost: () => 12000, startPursuit: () => {}, startFreeRoam: to('startFreeRoam', { screen: 'driving' }), continueGame: to('continueGame', { screen: 'driving' }),
    startEvent: (id) => { log('startEvent', id); hudFrame.race = race(events.find((e) => e.id === id)?.kind ?? 'sprint'); set({ screen: 'driving' }); },
    restartEvent: to('restartEvent', { screen: 'driving' }), abandonEvent: () => { log('abandonEvent'); hudFrame.race = null; set({ screen: 'driving' }); },
    enterGarage: to('enterGarage', { screen: 'garage' }), leaveGarage: to('leaveGarage', { screen: 'menu', previewVehicle: null }), toMenu: to('toMenu', { screen: 'menu' }), pause: to('pause', { screen: 'paused' }), resume: to('resume', { screen: 'driving' }),
    peekVehicle: () => undefined,
    selectVehicle: (id) => { log('selectVehicle', id); set({ previewVehicle: id, profile: P().owned.includes(id) ? { ...P(), vehicle: id } : P() }); },
    buyVehicle: (id) => { log('buyVehicle', id); const v = vehicles.find((x) => x.id === id)!; if (P().credits < v.price) return false; set({ profile: { ...P(), credits: P().credits - v.price, owned: [...P().owned, id], vehicle: id } }); return true; },
    setupAll: () => undefined, setBuild: (id, patch) => { log('setBuild', id, patch); set({ profile: { ...P(), builds: { ...P().builds, [id]: { ...(P().builds[id] ?? DEFAULT_BUILD), ...patch } } } }); },
    buyUpgrade: (id, u) => { log('buyUpgrade', id, u); const b = P().builds[id] ?? DEFAULT_BUILD, c = 6000 * (b.upgrades[u] + 1); if (P().credits < c) return false; set({ profile: { ...P(), credits: P().credits - c, builds: { ...P().builds, [id]: { ...b, upgrades: { ...b.upgrades, [u]: b.upgrades[u] + 1 } } } } }); return true; },
    upgradeCost: (id, u) => { const l = (P().builds[id] ?? DEFAULT_BUILD).upgrades[u]; return l >= 4 ? null : u === 'ecu' ? 60000 : 6000 * (l + 1); },
    garageEngine: (on) => log('garageEngine', on), garageLights: (on) => log('garageLights', on), garageFocus: (t) => log('garageFocus', t),
    keepPlace: () => true, dropPlace: () => undefined, routeOf: () => null, vehicleName: (id) => useUi.getState().vehicles.find((v) => v.id === id)?.name ?? id,
    setWaypoint: (x, z) => { log('setWaypoint', Math.round(x), Math.round(z)); const t = hudFrame.telemetry; hudFrame.route = new Float32Array([t.x, t.z, x, t.z, x, z]); }, clearWaypoint: () => { log('clearWaypoint'); hudFrame.route = null; },
    updateSettings: (p) => { log('updateSettings', p); const s = useUi.getState().settings!; set({ settings: { graphics: { ...s.graphics, ...p.graphics }, audio: { ...s.audio, ...p.audio }, gameplay: { ...s.gameplay, ...p.gameplay }, keys: { ...s.keys, ...p.keys }, gamepad: { ...s.gamepad, ...p.gamepad }, touch: { ...s.touch, ...p.touch } } }); },
    resetSettings: () => { log('resetSettings'); set({ settings: settings() }); },
    exportSave: async () => { log('exportSave'); return new Blob(['{}'], { type: 'application/json' }); }, importSave: async (f) => { log('importSave', f.name); return { ok: false, error: 'El archivo no es una partida de APEX.' }; }, resetProfile: async () => { log('resetProfile'); toast('Partida nueva'); },
    online: Object.fromEntries(['connect', 'exit', 'create', 'join', 'leave', 'ready', 'car', 'config', 'kick', 'chat', 'start', 'enter', 'back', 'end'].map((k) => [k, (...a: unknown[]) => { log(`online.${k}`, ...a); if (k === 'exit') set({ screen: 'menu' }); }])) as unknown as GameApi['online'],
    press: (a) => log('press', a),
    setWeather: (k) => log('setWeather', k), setTime: (h) => log('setTime', h), setDebugView: (i, o) => log('setDebugView', i, o), uiSound: (n) => log('uiSound', n),
  };
}
