/** Dinero: comprar, vender y preparar sin callejones sin salida. */
import type { OwnedVehicle, EffectiveVehicleStats, Profile, UpgradeId, UpgradeLevel, VehicleBuild } from '@/shared/contracts';
import { DRIVE, classOf, defaultBuild, infoOf, modelOf, partPrice, performanceOf, tuned } from '@/vehicles/config/specs';
import { bench } from '@/vehicles/config/performance';
import { UPGRADE_IDS } from '@/vehicles/config/upgrades';
import { impounded } from './league';
/** Lo invertido en piezas. */
export const partsValue = (id: string, b: VehicleBuild): number => UPGRADE_IDS.reduce((a, u) => { let n = a; for (let l = 1; l <= b.upgrades[u]; l++) n += partPrice(id, u, l); return n; }, 0);
/** Se recupera parte de lo pagado: menos cuantos más kilómetros, y un tercio de las piezas. Un auto ganado vale menos que uno comprado. */
export function sellValue(p: Profile, key: string): number { const v = infoOf(key); if (!v) return 0; const m = p.garage[key], base = Math.min(v.price, m?.paid || v.price * 0.5), wear = Math.min(0.22, (m?.meters ?? 0) / 1.5e6); return Math.round((base * (0.68 - wear) + partsValue(key, p.builds[key] ?? defaultBuild(key)) * 0.33) / 50) * 50; }
/** Por qué no se puede vender; null = se puede. Siempre debe quedar otro auto utilizable. */
export const sellBlock = (p: Profile, key: string): string | null => (!p.owned.includes(key) ? 'Este auto no es tuyo' : impounded(p, key) ? 'Está incautado: recupéralo primero' : p.owned.some((k) => k !== key && !impounded(p, k)) ? null : 'Es tu único auto disponible');
/** Clave para un ejemplar nuevo: el modelo, o `modelo#2`, `modelo#3`… */
export function freshKey(p: Profile, id: string): string { if (!p.owned.includes(id)) return id; let n = 2; while (p.owned.includes(`${id}#${n}`)) n++; return `${id}#${n}`; }
export function give(p: Profile, id: string, source: 'starter' | 'dealer' | 'rival' | 'prize', paid: number): string { const k = freshKey(p, modelOf(id)); p.owned.push(k); p.builds[k] = defaultBuild(k); p.garage[k] = { source, date: new Date().toISOString(), meters: 0, paid }; return k; }
export function drop(p: Profile, key: string): void { p.owned = p.owned.filter((k) => k !== key); delete p.builds[key]; delete p.garage[key]; delete p.heat[key]; delete p.strikes[key]; p.recent = p.recent.filter((k) => k !== key); p.favorites = p.favorites.filter((k) => k !== key || !key.includes('#')); if (p.vehicle === key) p.vehicle = p.recent.find((k) => p.owned.includes(k) && !impounded(p, k)) ?? p.owned.find((k) => !impounded(p, k))!; }
export const MAX_COPIES = 3;
export const ownedVehicle = (p: Profile, key: string): OwnedVehicle => { const b = p.builds[key] ?? defaultBuild(key), m = p.garage[key]; return { instanceId: key, vehicleId: modelOf(key), ownerId: 'local', installedUpgrades: { ...b.upgrades }, tuningSettings: { ...b.setup }, cosmetics: { paint: b.paint, finish: b.finish, clearcoat: b.clearcoat, rims: b.rims, calipers: b.calipers, rideHeight: b.rideHeight }, mileage: m?.meters ?? 0, acquisitionSource: m?.source ?? 'migrated', acquisitionDate: m?.date ?? '' }; };
const cache = new Map<string, EffectiveVehicleStats>();
/** Cifras reales del auto preparado, medidas en el banco. */
export function effective(key: string, b: VehicleBuild): EffectiveVehicleStats {
  const k = modelOf(key) + JSON.stringify([b.upgrades, b.setup, b.handling]), hit = cache.get(k); if (hit) return hit; const d = tuned(DRIVE.get(key)!, b), q = bench(d), pi = performanceOf(d), peak = d.maxRpm * Math.min(0.9, d.torquePeak) * (Math.PI / 30);
  const r: EffectiveVehicleStats = { power: Math.round(d.power / 745.7), torque: Math.round((d.power * 0.92) / peak), weight: d.mass, acceleration: q.zero100, topSpeed: q.top, braking: q.brake100, handling: q.grip80, traction: d.traction ?? 1, boostPressure: d.induction.bar, performanceIndex: pi, cls: classOf(pi) }; if (cache.size > 400) cache.clear(); cache.set(k, r); return r;
}
/** Qué cambiaría al instalar el escalón siguiente. */
export const preview = (key: string, b: VehicleBuild, u: UpgradeId): EffectiveVehicleStats => effective(key, { ...b, upgrades: { ...b.upgrades, [u]: Math.min(4, b.upgrades[u] + 1) as UpgradeLevel } });
