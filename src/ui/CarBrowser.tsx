/** Lista de autos con búsqueda, filtros y orden. La usan el garaje, el concesionario y el selector de las salas. */
import { useMemo, useState } from 'react';
import { impounded } from '@/gameplay/progression/league';
import { piOf } from '@/gameplay/career/career';
import type { Profile, VehicleClass, VehicleInfo } from '@/shared/contracts';
import { modelOf } from '@/shared/model';
import { DRIVE, classOf } from '@/vehicles/config/specs';
import { ASPIRATION, type Aspiration } from '@/vehicles/config/mechanics';
import { Btn, ClassBadge, Field, Lock, Stepper, cx } from './components';
import { fmtCredits, fmtInt } from './format';
import { game } from './store';

type Sort = 'pi' | 'pi-' | 'price' | 'power' | 'speed' | 'name' | 'recent';
type State = '' | 'open' | 'locked' | 'owned' | 'new' | 'fav';
/** `mine`: un renglón por cada auto propio, aunque sean dos del mismo modelo. */
export type BrowseMode = 'mine' | 'dealer' | 'pick';
const SORTS: { v: Sort; t: string }[] = [{ v: 'pi', t: 'De lento a rápido' }, { v: 'pi-', t: 'De rápido a lento' }, { v: 'price', t: 'Precio' }, { v: 'power', t: 'Potencia' }, { v: 'speed', t: 'Velocidad punta' }, { v: 'name', t: 'Nombre' }], RECENT = { v: 'recent' as const, t: 'Usados hace poco' };
const CLS: VehicleClass[] = ['D', 'C', 'B', 'A', 'S', 'S+', 'X'];
const TRAIN = [{ v: '', t: 'Cualquiera' }, { v: 'RWD', t: 'Trasera' }, { v: 'AWD', t: 'Integral' }, { v: 'FWD', t: 'Delantera' }];
const PRICES = [{ v: 0, t: 'Sin tope' }, { v: 15000, t: 'Hasta 15.000' }, { v: 50000, t: 'Hasta 50.000' }, { v: 150000, t: 'Hasta 150.000' }, { v: 400000, t: 'Hasta 400.000' }];
const POWERS = [{ v: 0, t: 'Cualquiera' }, { v: 200, t: 'Desde 200 hp' }, { v: 400, t: 'Desde 400 hp' }, { v: 600, t: 'Desde 600 hp' }, { v: 1000, t: 'Desde 1000 hp' }], TOPS = [{ v: 0, t: 'Cualquiera' }, { v: 200, t: 'Desde 200 km/h' }, { v: 250, t: 'Desde 250 km/h' }, { v: 300, t: 'Desde 300 km/h' }, { v: 350, t: 'Desde 350 km/h' }];
export interface CarFilter { text: string; cls: VehicleClass | ''; brand: string; sort: Sort; state: State; train: string; air: Aspiration | ''; price: number; power: number; top: number }
export const NO_FILTER: CarFilter = { text: '', cls: '', brand: '', sort: 'pi', state: '', train: '', air: '', price: 0, power: 0, top: 0 };
/** Los filtros sobreviven al cambiar de pestaña o volver a entrar; cada lista recuerda los suyos. */
const memory: Record<BrowseMode, CarFilter> = { mine: { ...NO_FILTER, sort: 'recent' }, dealer: { ...NO_FILTER }, pick: { ...NO_FILTER } };
const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const powerOf = (id: string): number => Math.round((DRIVE.get(id)?.power ?? 0) / 745.7), topOf = (id: string): number => Math.round((DRIVE.get(id)?.topSpeed ?? 0) * 3.6);

export interface Entry { key: string; v: VehicleInfo; pi: number }
export function entriesOf(all: readonly VehicleInfo[], p: Profile, mode: BrowseMode): Entry[] {
  if (mode !== 'mine') return all.map((v) => ({ key: v.id, v, pi: v.performance })); const by = new Map(all.map((v) => [v.id, v])); return p.owned.flatMap((key) => { const v = by.get(modelOf(key)); return v ? [{ key, v, pi: p.builds[key] ? piOf(key, p.builds[key]) : v.performance }] : []; });
}
export function filterCars(all: readonly Entry[], f: CarFilter, p: Pick<Profile, 'owned' | 'favorites' | 'recent' | 'reputation'>): Entry[] {
  const words = plain(f.text).split(/\s+/).filter(Boolean), have = new Set(p.owned.map(modelOf)), when = (k: string): number => { const i = p.recent.indexOf(k); return i < 0 ? 99 : i; }, by: Record<Sort, (a: Entry, b: Entry) => number> = { pi: (a, b) => a.pi - b.pi, 'pi-': (a, b) => b.pi - a.pi, price: (a, b) => a.v.price - b.v.price, power: (a, b) => powerOf(b.v.id) - powerOf(a.v.id), speed: (a, b) => topOf(b.v.id) - topOf(a.v.id), name: (a, b) => a.v.name.localeCompare(b.v.name, 'es'), recent: (a, b) => when(a.key) - when(b.key) || b.pi - a.pi };
  const state: Record<State, (e: Entry) => boolean> = { '': () => true, owned: (e) => have.has(e.v.id), new: (e) => !have.has(e.v.id), open: (e) => p.reputation >= e.v.requiredReputation, locked: (e) => !have.has(e.v.id) && p.reputation < e.v.requiredReputation, fav: (e) => p.favorites.includes(e.v.id) };
  return all.filter((e) => { const { v } = e, s = plain(`${v.name} ${v.brand} ${v.year}`); return (!f.cls || classOf(e.pi) === f.cls) && (!f.brand || v.brand === f.brand) && (!f.train || v.drivetrain === f.train) && (!f.air || DRIVE.get(v.id)?.mech.aspiration === f.air) && (!f.price || v.price <= f.price) && (!f.power || powerOf(v.id) >= f.power) && (!f.top || topOf(v.id) >= f.top) && state[f.state](e) && words.every((w) => s.includes(w)); }).sort(by[f.sort]);
}

export function CarBrowser(p: { vehicles: VehicleInfo[]; profile: Profile; value: string; onPick: (key: string) => void; auto?: boolean; mode: BrowseMode }) {
  const { mode } = p, [f, setF] = useState<CarFilter>(memory[mode]), [open, setOpen] = useState(false), set = (patch: Partial<CarFilter>): void => { Object.assign(memory[mode], patch); setF({ ...memory[mode] }); };
  const all = useMemo(() => entriesOf(p.vehicles, p.profile, mode), [p.vehicles, p.profile, mode]), brands = useMemo(() => [...new Set(all.map((e) => e.v.brand))].sort(), [all]), list = useMemo(() => filterCars(all, f, p.profile), [all, f, p.profile]);
  const brand = brands.includes(f.brand) ? f.brand : '', shown = list.some((e) => e.key === p.value), extra = [f.brand, f.train, f.air, f.price, f.power, f.top].filter(Boolean).length, some = !!(f.text || f.cls || f.state || extra), clear = (): void => set({ ...NO_FILTER, sort: f.sort });
  const states: { v: State; t: string }[] = [{ v: '', t: 'Todos' }, { v: 'fav', t: 'Favoritos' }, ...(mode === 'mine' ? [] : [{ v: 'owned' as const, t: 'Ya son míos' }, { v: 'new' as const, t: 'No los tengo' }]), ...(mode === 'dealer' ? [{ v: 'open' as const, t: 'Disponibles' }, { v: 'locked' as const, t: 'Bloqueados' }] : [])];
  return (
    <>
      <div className="cb-tools">
        <Field label="Buscar auto, marca o año" value={f.text} max={40} onChange={(text) => set({ text })} />
        <div className="cb-cls" role="radiogroup" aria-label="Clase">
          {(['', ...CLS] as const).map((c) => <button key={c} type="button" role="radio" aria-checked={f.cls === c} className={c && `c-${c === 'S+' ? 'SP' : c}`} onClick={() => set({ cls: c })}>{c || 'Todas'}</button>)}
        </div>
        <div className="cb-line"><Btn pressed={open} onClick={() => setOpen(!open)}>{extra ? `Filtros (${extra})` : 'Filtros'}</Btn><Btn pressed={f.state === 'fav'} onClick={() => set({ state: f.state === 'fav' ? '' : 'fav' })}>Favoritos</Btn></div>
        {open && <div className="cb-more">
          <Stepper label="Marca" value={brand} options={[{ v: '', t: 'Todas las marcas' }, ...brands.map((b) => ({ v: b, t: b }))]} onChange={(b) => set({ brand: b })} />
          <Stepper label="Mostrar" value={f.state} options={states} onChange={(state) => set({ state })} />
          <Stepper label="Tracción" value={f.train} options={TRAIN} onChange={(train) => set({ train })} />
          <Stepper label="Motor" value={f.air} options={[{ v: '' as const, t: 'Cualquiera' }, ...(Object.keys(ASPIRATION) as Aspiration[]).map((v) => ({ v, t: ASPIRATION[v] }))]} onChange={(air) => set({ air })} />
          {mode === 'dealer' && <Stepper label="Precio" value={f.price} options={PRICES} onChange={(price) => set({ price })} />}
          <Stepper label="Potencia" value={f.power} options={POWERS} onChange={(power) => set({ power })} />
          <Stepper label="Punta" value={f.top} options={TOPS} onChange={(top) => set({ top })} />
        </div>}
        <Stepper label="Orden" value={f.sort} options={mode === 'mine' ? [RECENT, ...SORTS] : SORTS} onChange={(sort) => set({ sort })} />
        <p className="cb-count" role="status">{list.length} de {all.length} autos{some && <button type="button" onClick={clear}>Quitar filtros</button>}</p>
      </div>
      <ul className="car-list">
        {list.map((e, i) => <li key={e.key}><CarRow e={e} p={p.profile} active={e.key === p.value} auto={!!p.auto && (shown ? e.key === p.value : i === 0)} mode={mode} onPick={p.onPick} /></li>)}
        {list.length === 0 && <li className="empty">Ningún auto coincide. <Btn onClick={clear}>Ver todos</Btn></li>}
      </ul>
    </>
  );
}
/** «n.º 2» solo cuando hay más de uno del mismo modelo. */
export const copyOf = (key: string): string => (key.includes('#') ? ` n.º ${key.split('#')[1]}` : '');

function CarRow({ e, p, active, auto, mode, onPick }: { e: Entry; p: Profile; active: boolean; auto: boolean; mode: BrowseMode; onPick: (key: string) => void }) {
  const { v, key } = e, mine = mode === 'mine', owned = mine || p.owned.some((k) => modelOf(k) === v.id), locked = !owned && p.reputation < v.requiredReputation, poor = mode === 'dealer' && !owned && !locked && p.credits < v.price;
  return (
    <button type="button" className={cx('car-row', active && 'is-active')} aria-current={active || undefined} data-car={key} data-autofocus={auto || undefined} onPointerEnter={() => game().peekVehicle(v.id)} onFocus={() => game().peekVehicle(v.id)} onClick={() => onPick(key)}>
      <ClassBadge v={{ cls: classOf(e.pi), performance: e.pi }} /><b>{v.name}{copyOf(key)}{p.favorites.includes(v.id) && <i className="fav" aria-label="favorito">★</i>}</b><small>{v.year}, {fmtInt(powerOf(v.id))} hp</small>
      <span className={cx('car-state', owned && 'own', poor && 'poor')}>{mine ? (impounded(p, key) ? 'Incautado' : p.vehicle === key ? 'En uso' : '') : owned ? 'Tuyo' : mode === 'pick' ? '' : locked ? <><Lock /> {fmtInt(v.requiredReputation)} REP</> : fmtCredits(v.price)}</span>
    </button>
  );
}
