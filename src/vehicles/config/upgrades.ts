/** Piezas: trece familias, cuatro escalones sobre la de serie. Cada una da algo, cuesta algo y a veces exige otra. Nada de esto toca la ficha de fábrica. */
import type { UpgradeId, UpgradeLevel, VehicleBuild } from '@/shared/contracts';
import type { DriveSpec } from './specs';
import { NO_BOOST, type Mechanics } from './mechanics';
export const LEVELS = ['STOCK', 'STREET', 'SPORT', 'RACE', 'ELITE'] as const;
export const UPGRADE_IDS: readonly UpgradeId[] = ['ecu', 'intake', 'exhaust', 'turbo', 'transmission', 'clutch', 'tires', 'brakes', 'suspension', 'weight', 'differential', 'nitro', 'aero'];
export const noUpgrades = (): Record<UpgradeId, UpgradeLevel> => ({ ecu: 0, intake: 0, exhaust: 0, turbo: 0, transmission: 0, clutch: 0, tires: 0, brakes: 0, suspension: 0, weight: 0, differential: 0, nitro: 0, aero: 0 });
/** Precio de cada escalón en un auto de referencia; luego se escala con el valor del auto. */
export const PART_PRICE: Record<UpgradeId, readonly [number, number, number, number]> = { ecu: [5000, 12000, 27000, 56000], intake: [3000, 8000, 18000, 38000], exhaust: [4000, 10000, 22000, 46000], turbo: [14000, 31000, 62000, 118000], transmission: [6000, 15000, 33000, 68000], clutch: [3500, 9000, 20000, 42000], tires: [6000, 16000, 36000, 76000], brakes: [5000, 12000, 27000, 56000], suspension: [5000, 13000, 29000, 60000], weight: [7000, 18000, 42000, 90000], differential: [4500, 11000, 24000, 50000], nitro: [6000, 15000, 34000, 70000], aero: [5000, 13000, 30000, 64000] };

export interface Fit { mech: Mechanics; gears: number }
/** Motivo por el que una familia no existe para este auto; null = compatible. */
export function incompatible(f: Fit, u: UpgradeId): string | null {
  if (f.gears === 1 && (u === 'transmission' || u === 'clutch')) return 'Transmisión directa: no hay caja que cambiar';
  if (u === 'turbo') { if (f.mech.aspiration === 'super') return 'Ya respira con un compresor mecánico'; if (f.mech.aspiration === 'na' && f.mech.hybrid) return 'El sistema híbrido ocupa ese lugar'; }
  return null;
}
/** Piezas previas que pide cada escalón. */
export function missing(f: Fit, b: VehicleBuild, u: UpgradeId, level: number): { id: UpgradeId; level: UpgradeLevel } | null {
  const need = (id: UpgradeId, n: number): { id: UpgradeId; level: UpgradeLevel } | null => (!incompatible(f, id) && b.upgrades[id] < n ? { id, level: n as UpgradeLevel } : null);
  if (u === 'turbo') return need('ecu', Math.max(1, level - 1)) ?? (level >= 3 ? need('clutch', level - 2) : null);
  if (u === 'ecu' && level >= 3) return need('exhaust', level - 2);
  if (u === 'aero' && level >= 3) return need('suspension', level - 2);
  if (u === 'nitro' && level >= 3) return need('ecu', level - 2);
  return null;
}
const at = (t: readonly number[], n: number): number => t[n] ?? 0;
const T = { ecu: [0, 0.025, 0.05, 0.075, 0.105], intake: [0, 0.015, 0.03, 0.045, 0.06], exhaust: [0, 0.02, 0.035, 0.055, 0.075], bigger: [0, 0.07, 0.13, 0.2, 0.28], kit: [0, 0.18, 0.3, 0.44, 0.6], kitBar: [0, 0.45, 0.7, 1, 1.35], grip: [0, 0.028, 0.055, 0.085, 0.12], brake: [0, 0.07, 0.13, 0.2, 0.28], weight: [0, 0.03, 0.06, 0.095, 0.13], clutch: [1.3, 1.5, 1.8, 2.2, 3], down: [0, 0.24, 0.48, 0.76, 1.1], traction: [1, 1.05, 1.1, 1.15, 1.2], bottle: [0, 0.65, 0.85, 1.1, 1.35], push: [0, 0.8, 0.95, 1.12, 1.3] };
/** Aplica las piezas sobre una copia. `room`: margen de mejora del auto (mucho en uno modesto, poco en un hiperauto). */
export function install(base: DriveSpec, b: VehicleBuild, room: number): DriveSpec {
  const u = b.upgrades, m = base.mech, fit = { mech: m, gears: base.gears.length }, lv = (id: UpgradeId): number => (incompatible(fit, id) ? 0 : u[id]), stock = UPGRADE_IDS.every((k) => lv(k) === 0), blown = base.induction.kind === 'turbo', t = lv('turbo');
  if (stock) return { ...base, nitro: 0 };
  // Potencia: suma de respiración, mapa y presión. Lo que el embrague no aguanta se pierde patinando.
  const breathe = (at(T.ecu, lv('ecu')) * (blown ? 1.5 : 1) + at(T.intake, lv('intake')) + at(T.exhaust, lv('exhaust'))) * room, press = t ? (blown ? at(T.bigger, t) * Math.sqrt(room) : at(T.kit, t) * Math.sqrt(room)) : 0, want = 1 + breathe + press, hold = base.gears.length === 1 ? 9 : at(T.clutch, lv('clutch')), gain = want > hold ? hold + (want - hold) * 0.35 : want;
  const slim = at(T.weight, lv('weight')) * (base.mass < 1100 ? 0.7 : 1), mass = Math.round(base.mass * (1 - slim) + (t && !blown ? 14 + t * 5 : t * 3) + lv('nitro') * 6), aero = lv('aero'), top = base.topSpeed * Math.cbrt(gain) * (1 - 0.006 * aero) * (1 + 0.004 * lv('transmission')), g = top / base.topSpeed, s = lv('suspension'), W = lv('tires');
  const induction = !t ? base.induction : blown ? { ...base.induction, gain: base.induction.gain + 0.035 * t, rate: base.induction.rate * (1 - 0.09 * t), from: base.induction.from + 0.025 * t, bar: base.induction.bar * (1 + 0.14 * t) } : { ...NO_BOOST, kind: 'turbo' as const, gain: press / want, rate: 3.1 - 0.3 * t, from: 0.2 + 0.03 * t, bar: at(T.kitBar, t), kit: true };
  const a = base.audio, audio = { ...a, turbo: induction.kind === 'turbo' ? Math.min(1, (a.turbo || 0.35) + 0.13 * t) : a.turbo, spool: t ? Math.max(0.5, a.spool * (1 - 0.06 * t)) : a.spool, brightness: Math.min(1, a.brightness + 0.035 * lv('exhaust')), rasp: a.rasp * (1 + 0.07 * lv('exhaust')), pops: a.pops * (1 + 0.14 * lv('exhaust') + 0.06 * lv('ecu')), intake: a.intake * (1 + 0.14 * lv('intake')), level: a.level * (1 + 0.02 * lv('exhaust')) };
  return { ...base, mass, power: base.power * gain, topSpeed: top, gears: base.gears.map((v) => v * g), shiftTime: base.shiftTime * (1 - 0.13 * lv('transmission')) * (1 - 0.05 * lv('clutch')), torquePeak: Math.min(0.92, base.torquePeak + 0.008 * lv('ecu') + 0.006 * lv('exhaust')), coast: base.coast * (1 + 0.03 * lv('clutch')),
    grip: base.grip * (1 + at(T.grip, W) * Math.sqrt(room)), rough: base.rough * (1 + [0, 0, 0.06, 0.16, 0.3][W]! + 0.05 * s), brake: base.brake * (1 + at(T.brake, lv('brakes')) * Math.sqrt(room)), spring: base.spring * (1 + 0.08 * s), damping: base.damping * (1 + 0.095 * s), comHeight: base.comHeight - 0.014 * s, turn: base.turn * (1 + 0.012 * s), downforce: base.downforce + at(T.down, aero) * Math.sqrt(room), traction: at(T.traction, lv('differential')) , driftPush: base.driftPush * (1 + 0.03 * lv('differential')),
    nitro: at(T.bottle, lv('nitro')), nitroPush: at(T.push, lv('nitro')) || 1, induction, audio };
}
