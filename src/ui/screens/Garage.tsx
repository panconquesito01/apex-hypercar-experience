/** Garaje: el auto ocupa la pantalla; a un lado va la sección elegida y abajo lo que se puede hacer con él. */
import { useEffect, useState } from 'react';
import { impounded } from '@/gameplay/progression/league';
import { effective, sellBlock, MAX_COPIES } from '@/gameplay/progression/economy';
import type { GameApi, Profile, UpgradeId, VehicleBuild, VehicleInfo } from '@/shared/contracts';
import { modelOf } from '@/shared/model';
import { DRIVE, defaultBuild } from '@/vehicles/config/specs';
import { engineLabel } from '@/vehicles/config/mechanics';
import { preview } from '@/gameplay/progression/economy';
import { CarBrowser, copyOf } from '../CarBrowser';
import { Btn, ClassBadge, Confirm, H_BACK, H_MOVE, H_OK, H_TABS, Hints, Stars, Stepper, Tabs, Wallet, cx } from '../components';
import { fmtCredits, fmtDistance, fmtInt } from '../format';
import { snd, useBack } from '../nav';
import { garageEntry, type GarageTab } from '../route';
import { game, useUi } from '../store';
import { Look } from '../garage/Looks';
import { Setup } from '../garage/Setup';
import { Workshop } from '../garage/Workshop';
import { MORE, StatBars, share, useStatRows } from '../garage/stats';

const TABS: { id: GarageTab; label: string }[] = [{ id: 'mine', label: 'Mis vehículos' }, { id: 'dealer', label: 'Concesionario' }, { id: 'perf', label: 'Rendimiento' }, { id: 'look', label: 'Personalización' }, { id: 'setup', label: 'Ajustes' }, { id: 'compare', label: 'Comparación' }];
type Focus = Parameters<GameApi['garageFocus']>[0];
const FOCUS: { id: Focus; label: string }[] = [{ id: 'orbit', label: 'Libre' }, { id: 'front', label: 'Frente' }, { id: 'rear', label: 'Trasera' }, { id: 'wheel', label: 'Rueda' }, { id: 'interior', label: 'Interior' }, { id: 'cinematic', label: 'Cine' }];
const SOURCE: Record<Profile['garage'][string]['source'], string> = { starter: 'tu primer auto', dealer: 'comprado en el concesionario', rival: 'ganado a un rival', prize: 'premio', migrated: 'de tu partida anterior' };

export function Garage() {
  const { profile, vehicles, previewVehicle, vehicleLoading } = useUi();
  const [tab, setTabState] = useState<GarageTab>(garageEntry.tab), [focus, setFocus] = useState<Focus>('orbit'), [engine, setEngine] = useState(false), [lights, setLights] = useState(false), [part, setPart] = useState<UpgradeId | null>(null), [rival, setRival] = useState(''), rows = useStatRows();
  const leave = (): void => { if (engine) game().garageEngine(false); game().leaveGarage(); };
  useBack(leave);
  const key = previewVehicle ?? profile?.vehicle ?? '', car = vehicles.find((v) => v.id === modelOf(key));
  // Las secciones del taller trabajan sobre un auto propio: si se estaba mirando uno ajeno, vuelven al que está en uso.
  const setTab = (t: GarageTab): void => { garageEntry.tab = t; setTabState(t); setPart(null); const s = useUi.getState(), p = s.profile; if (p && t !== 'dealer' && t !== 'compare' && !p.owned.includes(s.previewVehicle ?? p.vehicle)) game().selectVehicle(p.vehicle); }; // se lee el estado vivo: al comprar, el de este dibujo todavía no tiene el auto nuevo
  useEffect(() => { if (tab === 'look' || tab === 'perf' || tab === 'setup') { setFocus('orbit'); game().garageFocus('orbit'); } }, [tab]);
  if (!car || !profile) return <main className="gx" data-layer aria-label="Garaje"><section className="gx-side panel"><p className="empty">No hay vehículos disponibles.</p><Btn auto snd="back" onClick={leave}>Volver</Btn></section></main>;
  const dealer = tab === 'dealer', owned = profile.owned.includes(key) && !dealer, build: VehicleBuild = (owned ? profile.builds[key] : undefined) ?? defaultBuild(key), now = effective(key, build), next = part && tab === 'perf' && game().upgradeCost(key, part) !== null ? preview(key, build, part) : null, versus = tab === 'compare' ? opponent(rival, key, profile, vehicles) : null;
  const meta = profile.garage[key], fav = profile.favorites.includes(car.id);
  return (
    <main className={cx('gx', `gx-${tab}`)} data-layer aria-label="Garaje">
      <header className="gx-top panel"><h1>Garaje</h1><Tabs items={TABS} value={tab} onChange={setTab} label="Secciones del garaje" /><Wallet /></header>

      <section className="gx-side panel" aria-label={TABS.find((t) => t.id === tab)?.label} role="tabpanel">
        <div className="gx-scroll" key={tab}>
          {(tab === 'mine' || dealer) && <CarBrowser mode={dealer ? 'dealer' : 'mine'} vehicles={vehicles} profile={profile} value={dealer ? car.id : key} auto onPick={(k) => game().selectVehicle(k)} />}
          {tab === 'perf' && <Workshop key={key} id={key} build={build} credits={profile.credits} sel={part} onSel={setPart} />}
          {tab === 'look' && <Look key={key} id={key} build={build} />}
          {tab === 'setup' && <Setup key={key} id={key} build={build} />}
          {tab === 'compare' && versus && <Compare a={key} b={versus} p={profile} all={vehicles} onPick={setRival} />}
        </div>
        <Btn onClick={leave} snd="back" className="btn-back">Salir del garaje</Btn>
      </section>

      <div className="gx-stage">
        <div className="gx-views">
          <div role="radiogroup" aria-label="Cámara" className="seg">{FOCUS.map((f) => <button key={f.id} type="button" role="radio" aria-checked={focus === f.id} onClick={() => { setFocus(f.id); game().garageFocus(f.id); }}><span>{f.label}</span></button>)}</div>
          <div className="seg"><button type="button" aria-pressed={engine} onClick={() => { game().garageEngine(!engine); setEngine(!engine); }}><span>Motor</span></button><button type="button" aria-pressed={lights} onClick={() => { game().garageLights(!lights); setLights(!lights); }}><span>Luces</span></button></div>
        </div>
        <section className="gx-card" aria-label="Auto elegido">
          <header><ClassBadge v={{ cls: now.cls, performance: now.performanceIndex }} /><div><h2>{car.name}{copyOf(key)}</h2><p>{vehicleLoading ? 'Cargando modelo…' : <>{car.year}, {engineLabel(DRIVE.get(car.id)!.mech)}, tracción {{ AWD: 'integral', RWD: 'trasera', FWD: 'delantera' }[car.drivetrain]}</>}</p></div>
            <button type="button" className="gx-fav" aria-pressed={fav} aria-label={fav ? 'Quitar de favoritos' : 'Agregar a favoritos'} onClick={() => game().favorite(car.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 15 9l7 .8-5.200 4.800 1.500 7L12 18l-6.300 3.600 1.500-7L2 9.800 9 9Z" /></svg></button></header>
          <StatBars now={now} next={next} rows={rows} />
          {owned && meta && <p className="fine">{fmtDistance(meta.meters, 'kmh')} recorridos, {SOURCE[meta.source]}{meta.date ? ` el ${new Date(meta.date).toLocaleDateString('es-419')}` : ''}.</p>}
          {dealer && <Official v={car} />}
          {owned && <Heat id={key} p={profile} />}
          {dealer ? <Buy key={car.id} v={car} p={profile} onDone={() => setTab('mine')} onMine={(k) => { game().selectVehicle(k); setTab('mine'); }} /> : tab === 'mine' ? <Own key={key} id={key} name={car.name} p={profile} /> : tab === 'compare' ? null : <div className="actions"><Btn onClick={() => game().drive(key)}>Probar en la calle</Btn></div>}
        </section>
        <Hints items={[H_MOVE, H_OK, H_TABS, { ...H_BACK, t: 'Salir' }]} />
      </div>
    </main>
  );
}

/** Usar, vender o recuperar. Conducir está a un toque de haber elegido el auto. */
function Own({ id, name, p }: { id: string; name: string; p: Profile }) {
  const [ask, setAsk] = useState(false), block = sellBlock(p, id), price = game().sellPrice(id);
  return (
    <div className="actions">
      <Btn kind="primary" className="go" locked={impounded(p, id)} onClick={() => game().drive(id)}>Conducir</Btn>
      <Btn locked={block !== null || price === null} label={block ? `Vender: ${block}` : undefined} onClick={() => setAsk(true)}>{price === null ? 'Vender' : `Vender por ${fmtCredits(price)}`}</Btn>
      {block && <p className="fine">{block}.</p>}
      {ask && price !== null && <Confirm title={`¿Vender ${name}?`} body={`Recibes ${fmtCredits(price)} y quedas con ${fmtCredits(p.credits + price)}. Se van con él sus piezas y su pintura. No se puede deshacer.`} ok="Vender" danger onCancel={() => setAsk(false)} onOk={() => { setAsk(false); snd(game().sellVehicle(id) ? 'purchase' : 'error'); }} />}
    </div>
  );
}
function Buy({ v, p, onDone, onMine }: { v: VehicleInfo; p: Profile; onDone: () => void; onMine: (key: string) => void }) {
  const [ask, setAsk] = useState(false), rep = v.requiredReputation - p.reputation, money = v.price - p.credits, mine = p.owned.filter((k) => modelOf(k) === v.id), full = mine.length >= MAX_COPIES;
  const why = full ? `Ya tienes ${MAX_COPIES}, el máximo de un mismo modelo.` : rep > 0 ? `Te faltan ${fmtInt(rep)} puntos de reputación.` : money > 0 ? `Te faltan ${fmtCredits(money)}.` : mine.length ? 'Ya tienes uno. Otro sirve para prepararlo distinto.' : `Te quedarán ${fmtCredits(-money)}.`;
  return (
    <div className="actions buy">
      <p role="status" className={rep > 0 || money > 0 ? 'bad' : undefined}>{why}</p>
      <Btn kind="primary" locked={rep > 0 || money > 0 || full} onClick={() => setAsk(true)}>Comprar por {fmtCredits(v.price)}</Btn>
      {mine[0] && <Btn onClick={() => onMine(mine[0]!)}>Ver el mío</Btn>}
      {ask && <Confirm title={`¿Comprar ${v.name}?`} body={`Cuesta ${fmtCredits(v.price)}. Tienes ${fmtCredits(p.credits)} y te quedarán ${fmtCredits(-money)}.`} ok="Comprar" onCancel={() => setAsk(false)} onOk={() => { setAsk(false); const ok = game().buyVehicle(v.id); snd(ok ? 'purchase' : 'error'); if (ok) onDone(); }} />}
    </div>
  );
}
/** Alerta y capturas del auto; si está incautado, cómo recuperarlo. */
function Heat({ id, p }: { id: string; p: Profile }) {
  const h = p.heat[id] ?? 0, s = p.strikes[id] ?? 0, cost = game().releaseCost(id), free = p.tokens.release > 0;
  if (impounded(p, id)) return <div className="g-heat"><span className="red">Incautado por la policía</span><Btn snd="none" locked={!free && p.credits < cost} onClick={() => snd(game().releaseVehicle(id) ? 'purchase' : 'error')}>{free ? 'Recuperar con ficha' : `Recuperar por ${fmtCredits(cost)}`}</Btn></div>;
  if (h < 0.1 && !s) return null;
  return <div className="g-heat">{h >= 0.1 && <Stars level={Math.round(h)} label={`Alerta ${Math.round(h)} de 5`} />}{h >= 0.1 && <small>Otro color o correr con otro auto la baja</small>}{s > 0 && <small className="red">{s} de 3 capturas</small>}</div>;
}
function Official({ v }: { v: VehicleInfo }) {
  const n = (x: number | null, u: string): string => (x === null ? 'sin verificar' : `${fmtInt(x)} ${u}`);
  return <><p className="blurb">{v.blurb}</p><p className="fine">Ficha del modelo real: {n(v.specs.powerHp, 'hp')}, {n(v.specs.torqueNm, 'Nm')}, {n(v.specs.massKg, 'kg')}. Las barras muestran cómo rinde en el juego.</p></>;
}

const opponent = (pick: string, key: string, p: Profile, all: VehicleInfo[]): string | null => { const ok = (k: string): boolean => k !== key && (p.owned.includes(k) || all.some((v) => v.id === k)); return [pick, p.vehicle, ...p.recent, ...p.owned, all.find((v) => v.id !== modelOf(key))?.id ?? ''].find((k) => k && ok(k)) ?? null; };
function Compare({ a, b, p, all, onPick }: { a: string; b: string; p: Profile; all: VehicleInfo[]; onPick: (k: string) => void }) {
  const [whole, setWhole] = useState(!p.owned.includes(b)), rows = [...useStatRows(), ...MORE], stat = (k: string) => effective(k, (p.owned.includes(k) ? p.builds[k] : undefined) ?? defaultBuild(k)), name = (k: string): string => `${all.find((v) => v.id === modelOf(k))?.name ?? k}${copyOf(k)}`, A = stat(a), B = stat(b);
  const mine = p.owned.filter((k) => k !== a), fav = p.favorites.filter((k) => k !== a && !mine.includes(k)), pool = whole || !mine.length ? [...all].sort((x, y) => x.name.localeCompare(y.name, 'es')).filter((v) => v.id !== a).map((v) => v.id) : [...mine, ...fav], side = (k: string): { v: string; t: string }[] => pool.map((x) => ({ v: x, t: name(x) })).concat(pool.includes(k) ? [] : [{ v: k, t: name(k) }]);
  return (
    <>
      <p className="fine">El primero es el que ves. Cámbialo en Mis vehículos o en el Concesionario.</p>
      <Stepper label="Contra" value={b} options={side(b)} onChange={onPick} />
      <div className="cb-line"><Btn pressed={!whole} onClick={() => setWhole(false)}>Míos y favoritos</Btn><Btn pressed={whole} onClick={() => setWhole(true)}>Todos</Btn></div>
      <div className="versus"><div><ClassBadge v={{ cls: A.cls, performance: A.performanceIndex }} /><b>{name(a)}</b></div><div><ClassBadge v={{ cls: B.cls, performance: B.performanceIndex }} /><b>{name(b)}</b></div></div>
      <ul className="duel-rows">{rows.map((r) => { const x = A[r.id] as number, y = B[r.id] as number, sx = share(r, x), sy = share(r, y), same = r.f(x) === r.f(y); return <li key={r.id}><b className={cx(!same && sx >= sy && 'best')}>{r.f(x)}</b><span>{r.t}{r.u && ` (${r.u})`}</span><b className={cx(!same && sy >= sx && 'best')}>{r.f(y)}</b><div aria-hidden="true"><i style={{ width: `${sx * 100}%` }} /></div><div aria-hidden="true"><i style={{ width: `${sy * 100}%` }} /></div></li>; })}</ul>
    </>
  );
}
