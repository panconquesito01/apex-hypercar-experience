import type { EngineAudioProfile, UpgradeId, VehicleBuild, VehicleInfo } from '@/shared/contracts';

/** Parámetros de manejo arcade: parten de cifras reales y se ajustan para jugar. */
export interface DriveSpec {
  mass: number; power: number; idle: number; maxRpm: number; gears: number[]; topSpeed: number; grip: number; downforce: number; brake: number;
  frontDrive: number; steer: number; spring: number; damping: number; travel: number; comHeight: number; nitro: number; shiftTime: number; audio: EngineAudioProfile; torquePeak: number;
}
const K = 'https://www.koenigsegg.com/technical-specifications-';
interface Row { info: VehicleInfo; drive: DriveSpec }
const HP = 745.7;
function row(id: string, name: string, year: number, price: number, rep: number, specs: VehicleInfo['specs'], tune: Partial<DriveSpec> & { mass: number; power: number; top: number }, blurb: string, license: string, source: string, drivetrain: 'RWD' | 'AWD' = 'RWD'): Row {
  const n = specs.gears, top = tune.top / 3.6, first = 98 / 3.6, last = top * 1.04;
  const gears = Array.from({ length: n }, (_, i) => first * Math.pow(last / first, n === 1 ? 1 : Math.pow(i / (n - 1), 0.86)));
  const drive: DriveSpec = { idle: 900, maxRpm: 8250, torquePeak: 0.62, grip: 1.55, downforce: 2.4, brake: 1.5, frontDrive: drivetrain === 'AWD' ? 0.42 : 0, steer: 0.6, spring: 1, damping: 1, travel: 0.13, comHeight: 0.4, nitro: 1, shiftTime: 0.13, audio: { cylinders: 8, idleRpm: 900, maxRpm: 8250, turbo: 1, brightness: 0.6, pitch: 1 }, ...tune, gears, topSpeed: top, power: tune.power * HP };
  const r = (v: number, a: number, b: number): number => Math.max(0.1, Math.min(1, (v - a) / (b - a)));
  return { drive, info: { id, name, year, price, requiredReputation: rep, drivetrain, specs, blurb, author: 'Ddiaz Design', license, sourceUrl: source, ratings: { speed: r(tune.top, 330, 485), acceleration: r(tune.power / tune.mass, 0.38, 1.22), handling: r(drive.grip + drive.downforce * 0.05 - tune.mass * 0.00012, 1.3, 1.72), braking: r(drive.brake, 1.2, 1.75) } } };
}
const A = 'CC-BY-4.0', N = 'CC-BY-NC-SA-4.0', sk = (s: string): string => `https://sketchfab.com/${s}`;
const au = (p: Partial<EngineAudioProfile>): EngineAudioProfile => ({ cylinders: 8, idleRpm: 900, maxRpm: 8250, turbo: 1, brightness: 0.6, pitch: 1, ...p });
const ROWS: Row[] = [
  row('ccx', 'Koenigsegg CCX', 2006, 0, 0, { powerHp: 806, torqueNm: 920, massKg: null, topSpeedKmh: 395, gears: 6 }, { mass: 1350, power: 720, top: 372, grip: 1.42, downforce: 1.5, brake: 1.32, maxRpm: 7600, shiftTime: 0.2, audio: au({ maxRpm: 7600, turbo: 0.35, brightness: 0.75, pitch: 0.94 }) }, 'Doble compresor, caja de seis marchas y muy pocas ayudas. El punto de partida de toda leyenda.', N, sk('ddiaz-design')),
  row('agera-rs', 'Koenigsegg Agera RS', 2015, 185000, 600, { powerHp: 1160, torqueNm: 1280, massKg: 1395, topSpeedKmh: 447, gears: 7 }, { mass: 1395, power: 980, top: 418, grip: 1.5, downforce: 2.6, brake: 1.45, audio: au({ pitch: 1 }) }, 'Récord en carretera pública de 2017. Equilibrio entre carga aerodinámica y velocidad punta.', A, sk('3d-models/2015-koenigsegg-agera-rs-1909b03f6f5041aba88426a4bde560b9')),
  row('one-1', 'Koenigsegg One:1', 2014, 260000, 1300, { powerHp: 1360, torqueNm: 1371, massKg: 1360, topSpeedKmh: null, gears: 7 }, { mass: 1360, power: 1080, top: 424, grip: 1.58, downforce: 2.9, brake: 1.56, audio: au({ brightness: 0.68, pitch: 1.03 }) }, 'Un caballo por kilogramo. Pegado al asfalto cuanto más rápido vas.', N, sk('ddiaz-design')),
  row('regera', 'Koenigsegg Regera', 2016, 310000, 2000, { powerHp: 1500, torqueNm: 2000, massKg: 1590, topSpeedKmh: null, gears: 1 }, { mass: 1590, power: 1130, top: 412, grip: 1.48, downforce: 2.1, brake: 1.42, torquePeak: 0.3, audio: au({ turbo: 0.8, brightness: 0.45, pitch: 0.95 }) }, 'Transmisión directa sin cambios: empuje eléctrico continuo desde cero.', A, sk('ddiaz-design')),
  row('cc850', 'Koenigsegg CC850', 2023, 395000, 2900, { powerHp: 1385, torqueNm: 1385, massKg: 1385, topSpeedKmh: null, gears: 9 }, { mass: 1385, power: 1110, top: 428, grip: 1.52, downforce: 2, brake: 1.5, shiftTime: 0.09, maxRpm: 8500, audio: au({ maxRpm: 8500, brightness: 0.7, pitch: 1.02 }) }, 'Homenaje al primer CC con mecánica moderna. Suave, ligero y sorprendentemente ágil.', A, sk('ddiaz-design')),
  row('gemera', 'Koenigsegg Gemera', 2024, 480000, 3900, { powerHp: 2300, torqueNm: 2750, massKg: 2022, topSpeedKmh: null, gears: 9 }, { mass: 2022, power: 1680, top: 404, grip: 1.5, downforce: 2.2, brake: 1.4, shiftTime: 0.08, audio: au({ brightness: 0.5, pitch: 0.9 }) }, 'Cuatro plazas y tracción total. La mejor salida de la parrilla, también bajo la lluvia.', N, sk('ddiaz-design'), 'AWD'),
  row('jesko-attack', 'Koenigsegg Jesko Attack', 2021, 560000, 5000, { powerHp: 1600, torqueNm: 1500, massKg: 1420, topSpeedKmh: null, gears: 9 }, { mass: 1420, power: 1260, top: 430, grip: 1.66, downforce: 3.1, brake: 1.7, shiftTime: 0.06, maxRpm: 8500, audio: au({ maxRpm: 8500, brightness: 0.8, pitch: 1.05 }) }, 'Hasta 1.400 kg de carga aerodinámica declarada. Nada gira como el Attack.', N, sk('ddiaz-design')),
  row('jesko-absolut', 'Koenigsegg Jesko Absolut', 2021, 720000, 6500, { powerHp: 1600, torqueNm: 1500, massKg: 1390, topSpeedKmh: null, gears: 9 }, { mass: 1390, power: 1290, top: 482, grip: 1.5, downforce: 1.6, brake: 1.6, shiftTime: 0.06, maxRpm: 8500, audio: au({ maxRpm: 8500, brightness: 0.78, pitch: 1.04 }) }, 'Sin alerón y con Cd 0,278: hecho para la recta más larga que encuentres.', A, sk('3d-models/2021-koenigsegg-jesko-absolut-f93822254a23482e9113df079b6d6475')),
];
export const SPEC_SOURCES = ['ccx', 'agera-rs', 'one1', 'regera', 'cc850', 'gemera-2023', 'jesko-attack', 'jesko-absolut'].map((s) => K + s);
export const VEHICLES: VehicleInfo[] = ROWS.map((r) => r.info);
export const DRIVE: ReadonlyMap<string, DriveSpec> = new Map(ROWS.map((r) => [r.info.id, r.drive]));
export const STARTER = 'ccx';
export const UPGRADES: Record<UpgradeId, number[]> = { engine: [14000, 38000, 92000], transmission: [9000, 24000, 60000], tires: [10000, 28000, 70000], brakes: [7000, 19000, 48000], suspension: [8000, 21000, 52000], nitro: [9000, 25000, 64000] };
export const defaultBuild = (id: string): VehicleBuild => { const p: Record<string, [string, VehicleBuild['finish'], string, string]> = { ccx: ['#c8501e', 'metallic', '#8d9094', '#d8a11d'], 'agera-rs': ['#b9bec4', 'metallic', '#24262a', '#e0541b'], 'one-1': ['#2b3038', 'satin', '#16181b', '#d13a2a'], regera: ['#7a1420', 'metallic', '#a9adb2', '#c9a24a'], cc850: ['#8f9aa3', 'metallic', '#c4c8cc', '#22262b'], gemera: ['#1d5a4c', 'metallic', '#2c2e31', '#c98a2b'], 'jesko-attack': ['#e8e6e0', 'gloss', '#1a1b1e', '#e0541b'], 'jesko-absolut': ['#24486e', 'metallic', '#3a3d42', '#d9dcdf'] }; const [paint, finish, rims, calipers] = p[id] ?? ['#888888', 'gloss', '#333333', '#cc3322']; return { paint, finish, clearcoat: 1, rims, calipers, rideHeight: 0, upgrades: { engine: 0, transmission: 0, tires: 0, brakes: 0, suspension: 0, nitro: 0 } }; };
/** Aplica mejoras: cada nivel aporta un porcentaje fijo y acotado. */
export function tuned(base: DriveSpec, b: VehicleBuild): DriveSpec {
  const u = b.upgrades, top = base.topSpeed * (1 + 0.022 * u.engine + 0.008 * u.transmission), g = top / base.topSpeed;
  return { ...base, power: base.power * (1 + 0.075 * u.engine), topSpeed: top, gears: base.gears.map((v) => v * g), shiftTime: base.shiftTime * (1 - 0.18 * u.transmission), grip: base.grip * (1 + 0.035 * u.tires), brake: base.brake * (1 + 0.06 * u.brakes), spring: base.spring * (1 + 0.1 * u.suspension), damping: base.damping * (1 + 0.12 * u.suspension), downforce: base.downforce * (1 + 0.05 * u.suspension), comHeight: base.comHeight - 0.018 * u.suspension, nitro: base.nitro * (1 + 0.16 * u.nitro) };
}
