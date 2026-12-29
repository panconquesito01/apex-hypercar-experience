import { impounded } from '@/gameplay/progression/league';
import { useEffect, useState } from 'react';
import type { CarSetup, GameApi, Profile, UpgradeId, VehicleBuild, VehicleInfo } from '@/shared/contracts';
import { CarBrowser } from '../CarBrowser';
import { Btn, ClassBadge, H_BACK, H_MOVE, H_OK, H_TABS, Hints, Slider, Stars, Stepper, Swatches, Tabs, Wallet, cx } from '../components';
import { DRIVE, classOf, STOCK_SETUP, performanceOf, tuned, type DriveSpec } from '@/vehicles/config/specs';
import { fmtCredits, fmtInt, hexToHsl, hslToHex, type Hsl } from '../format';
import { CALIPERS, DEFAULT_BUILD, FINISH, PAINTS, RIMS, STAGE, UPGRADE, UPGRADE_IDS } from '../labels';
import { snd, useBack } from '../nav';
import { garageEntry, type GarageTab } from '../route';
import { game, useUi } from '../store';

const TABS: { id: GarageTab; label: string }[] = [{ id: 'ficha', label: 'Ficha' }, { id: 'comparar', label: 'Comparar' }, { id: 'apariencia', label: 'Apariencia' }, { id: 'ajustes', label: 'Ajustes' }, { id: 'taller', label: 'Mejoras' }];
type Focus = Parameters<GameApi['garageFocus']>[0];
const FOCUS: { id: Focus; label: string }[] = [{ id: 'orbit', label: 'Órbita' }, { id: 'front', label: 'Frente' }, { id: 'rear', label: 'Trasera' }, { id: 'wheel', label: 'Rueda' }, { id: 'interior', label: 'Interior' }, { id: 'cinematic', label: 'Cine' }];

export function Garage() {
  const { profile, vehicles, previewVehicle, vehicleLoading } = useUi();
  const [tab, setTabState] = useState<GarageTab>(garageEntry.tab);
  const [focus, setFocus] = useState<Focus>('orbit');
  const [engine, setEngine] = useState(false);
  const [lights, setLights] = useState(false);
  const setTab = (t: GarageTab): void => { garageEntry.tab = t; setTabState(t); };
  const leave = (): void => { if (engine) game().garageEngine(false); game().leaveGarage(); };
  useBack(leave);
  const car = vehicles.find((v) => v.id === (previewVehicle ?? profile?.vehicle)) ?? vehicles[0];
  const listFirst = garageEntry.tab === 'ficha';
  if (!car || !profile) return <main className="garage" data-layer aria-label="Garaje"><div className="g-left panel"><h1>Garaje</h1><p className="empty">No hay vehículos disponibles.</p><Btn auto snd="back" onClick={leave}>Volver</Btn></div></main>;
  const owned = profile.owned.includes(car.id);
  return (
    <main className="garage" data-layer aria-label="Garaje">
      <section className="g-left panel" aria-label="Vehículos">
        <h1>Garaje</h1><Wallet />
        <CarBrowser vehicles={vehicles} profile={profile} value={car.id} auto={listFirst} onPick={(id) => game().selectVehicle(id)} />
        <Btn onClick={leave} snd="back" className="btn-back">Salir del garaje</Btn>
      </section>

      <div className="g-stage">
        <div className="g-name"><h2>{car.name}</h2><Rated id={car.id} v={car} build={owned ? profile.builds[car.id] : undefined} /><p>{vehicleLoading ? 'Cargando modelo…' : owned ? (profile.vehicle === car.id ? 'En uso' : 'En tu garaje') : 'Vista previa'}</p>{owned && <Heat id={car.id} p={profile} />}</div>
        <div className="g-tools">
          <div role="radiogroup" aria-label="Cámara" className="seg">
            {FOCUS.map((f) => <button key={f.id} type="button" role="radio" aria-checked={focus === f.id} onClick={() => { setFocus(f.id); game().garageFocus(f.id); }}><span>{f.label}</span></button>)}
          </div>
          <div className="g-sw">
            <Btn pressed={engine} onClick={() => { game().garageEngine(!engine); setEngine(!engine); }}>{engine ? 'Apagar motor' : 'Encender motor'}</Btn>
            <Btn pressed={lights} onClick={() => { game().garageLights(!lights); setLights(!lights); }}>{lights ? 'Apagar luces' : 'Encender luces'}</Btn>
          </div>
          <Hints items={[H_MOVE, H_OK, H_TABS, { ...H_BACK, t: 'Salir' }]} />
        </div>
      </div>

      <section className="g-right panel" aria-label={TABS.find((t) => t.id === tab)?.label}>
        <Tabs items={TABS} value={tab} onChange={setTab} label="Secciones del garaje" auto={!listFirst} />
        <div className="g-panel" role="tabpanel">
          {tab === 'ficha' && <Sheet v={car} />}
          {tab === 'comparar' && <Compare v={car} all={vehicles} current={profile.vehicle} />}
          {tab === 'apariencia' && (owned ? <Look id={car.id} build={profile.builds[car.id] ?? DEFAULT_BUILD} /> : <NotOwned what="personalizarlo" />)}
          {tab === 'ajustes' && (owned ? <Setup id={car.id} build={profile.builds[car.id] ?? DEFAULT_BUILD} /> : <NotOwned what="ajustarlo" />)}
          {tab === 'taller' && (owned ? <Workshop key={car.id} id={car.id} build={profile.builds[car.id] ?? DEFAULT_BUILD} credits={profile.credits} /> : <NotOwned what="mejorarlo" />)}
        </div>
        {!owned && <Buy key={car.id} v={car} p={profile} />}
      </section>
    </main>
  );
}

/** Alerta y capturas del auto; si está incautado, cómo recuperarlo. */
function Heat({ id, p }: { id: string; p: Profile }) {
  const h = p.heat[id] ?? 0, s = p.strikes[id] ?? 0, cost = game().releaseCost(id), free = p.tokens.release > 0;
  if (impounded(p, id)) return <div className="g-heat"><span className="red">Incautado por la policía</span><Btn snd="none" locked={!free && p.credits < cost} onClick={() => snd(game().releaseVehicle(id) ? 'purchase' : 'error')}>{free ? 'Recuperar con ficha' : `Recuperar por ${fmtCredits(cost)}`}</Btn></div>;
  if (h < 0.1 && !s) return null;
  return <div className="g-heat">{h >= 0.1 && <Stars level={Math.round(h)} label={`Alerta ${Math.round(h)} de 5`} />}{h >= 0.1 && <small>Otro color o correr con otro auto la baja</small>}{s > 0 && <small className="red">{s} de 3 capturas</small>}</div>;
}
const RATINGS: { id: keyof VehicleInfo['ratings']; t: string }[] = [{ id: 'speed', t: 'Velocidad' }, { id: 'acceleration', t: 'Aceleración' }, { id: 'handling', t: 'Manejo' }, { id: 'braking', t: 'Frenado' }, { id: 'drift', t: 'Derrape' }];
function Sheet({ v }: { v: VehicleInfo }) {
  const imperial = useUi((s) => s.settings?.gameplay.units === 'mph');
  const n = (x: number | null, u: string) => (x === null ? <dd className="unv">sin verificar</dd> : <dd>{fmtInt(x)} <small>{u}</small></dd>);
  const top = v.specs.topSpeedKmh;
  return (
    <>
      <p className="blurb">{v.blurb}</p>
      <dl className="trait"><div><dt>Motor</dt><dd>{v.engine}</dd></div><div><dt>Carácter</dt><dd>{v.trait}</dd></div></dl>
      <div className="plate"><i /><i /><i /><i />
        <dl>
          <div><dt>Potencia</dt>{n(v.specs.powerHp, 'hp')}</div>
          <div><dt>Par motor</dt>{n(v.specs.torqueNm, 'Nm')}</div>
          <div><dt>Masa</dt>{n(v.specs.massKg, 'kg')}</div>
          <div><dt>Velocidad máx.</dt>{n(top !== null && imperial ? top / 1.609344 : top, imperial ? 'mph' : 'km/h')}</div>
          <div><dt>Tracción</dt><dd>{{ AWD: 'Integral', RWD: 'Trasera', FWD: 'Delantera' }[v.drivetrain]}</dd></div>
          <div><dt>Marchas</dt><dd>{v.specs.gears}</dd></div>
        </dl>
      </div>
      <p className="fine">Cifras publicadas del modelo real. Las barras describen cómo se siente en el juego{DRIVE.has(v.id) && <>, donde llega a {fmtInt(DRIVE.get(v.id)!.topSpeed * (imperial ? 2.236936 : 3.6))} {imperial ? 'mph' : 'km/h'} sin mejoras</>}.</p>
      <div className="ratings">{RATINGS.map((r) => <Rate key={r.id} t={r.t} a={v.ratings[r.id]} />)}</div>
    </>
  );
}
function Rate({ t, a, b }: { t: string; a: number; b?: number }) {
  return (
    <div className="rate"><span>{t}</span>
      <div><div className="rbar a" role="img" aria-label={`${t}: ${Math.round(a * 100)} de 100`}><i style={{ width: `${a * 100}%` }} /></div><b>{Math.round(a * 100)}</b>
        {b !== undefined && <><div className="rbar b" role="img" aria-label={`${t}, rival de comparación: ${Math.round(b * 100)} de 100`}><i style={{ width: `${b * 100}%` }} /></div><b>{Math.round(b * 100)}</b></>}</div>
    </div>
  );
}
function Compare({ v, all, current }: { v: VehicleInfo; all: VehicleInfo[]; current: string }) {
  const others = all.filter((x) => x.id !== v.id);
  const [pick, setPick] = useState('');
  const o = others.find((x) => x.id === pick) ?? others.find((x) => x.id === current) ?? others[0];
  if (!o) return <p className="empty">Necesitas al menos dos vehículos para comparar.</p>;
  const cell = (x: number | null) => (x === null ? <em>sin verificar</em> : fmtInt(x));
  return (
    <>
      <Stepper label="Contra" value={o.id} options={others.map((x) => ({ v: x.id, t: x.name }))} onChange={setPick} />
      <p className="legend"><span className="a">{v.name}</span><span className="b">{o.name}</span></p>
      <div className="ratings two">{RATINGS.map((r) => <Rate key={r.id} t={r.t} a={v.ratings[r.id]} b={o.ratings[r.id]} />)}</div>
      <table className="cmp"><thead><tr><th scope="col">Dato oficial</th><th scope="col">{v.name}</th><th scope="col">{o.name}</th></tr></thead>
        <tbody>
          <tr><th scope="row">Potencia (hp)</th><td>{cell(v.specs.powerHp)}</td><td>{cell(o.specs.powerHp)}</td></tr>
          <tr><th scope="row">Par (Nm)</th><td>{cell(v.specs.torqueNm)}</td><td>{cell(o.specs.torqueNm)}</td></tr>
          <tr><th scope="row">Masa (kg)</th><td>{cell(v.specs.massKg)}</td><td>{cell(o.specs.massKg)}</td></tr>
        </tbody></table>
    </>
  );
}

function Look({ id, build }: { id: string; build: VehicleBuild }) {
  const set = (patch: Partial<VehicleBuild>): void => game().setBuild(id, patch);
  // HSL local: el tono no se pierde al pasar por grises, donde el hexadecimal ya no lo guarda.
  const [mix, setMix] = useState<{ hex: string; hsl: Hsl }>(() => ({ hex: build.paint, hsl: hexToHsl(build.paint) }));
  if (mix.hex !== build.paint) setMix({ hex: build.paint, hsl: hexToHsl(build.paint) });
  const hsl = mix.hsl;
  const blend = (p: Partial<Hsl>): void => { const next = { ...hsl, ...p }, hex = hslToHex(next); setMix({ hex, hsl: next }); set({ paint: hex }); };
  return (
    <>
      <Swatches label="Carrocería" value={build.paint} items={PAINTS} onChange={(paint) => set({ paint })} />
      <Slider label="Tono" value={hsl.h} min={0} max={359} step={3} format={(v) => `${v}°`} onChange={(h) => blend({ h })} track="linear-gradient(90deg,#f33,#ff3,#3f3,#3ff,#33f,#f3f,#f33)" />
      <Slider label="Intensidad" value={hsl.s} min={0} max={100} step={2} format={(v) => `${v} %`} onChange={(s) => blend({ s })} track={`linear-gradient(90deg,${hslToHex({ ...hsl, s: 0 })},${hslToHex({ ...hsl, s: 100 })})`} />
      <Slider label="Luz" value={hsl.l} min={4} max={94} step={2} format={(v) => `${v} %`} onChange={(l) => blend({ l })} track={`linear-gradient(90deg,#0a0a0a,${hslToHex({ ...hsl, l: 50 })},#f4f4f4)`} />
      <Stepper label="Acabado" value={build.finish} options={(Object.keys(FINISH) as VehicleBuild['finish'][]).map((v) => ({ v, t: FINISH[v] }))} onChange={(finish) => set({ finish })} />
      <Slider label="Barniz" value={build.clearcoat} min={0} max={1} step={0.05} onChange={(clearcoat) => set({ clearcoat })} />
      <Swatches label="Rines" value={build.rims} items={RIMS} onChange={(rims) => set({ rims })} />
      <Swatches label="Pinzas de freno" value={build.calipers} items={CALIPERS} onChange={(calipers) => set({ calipers })} />
      <Slider label="Altura" value={build.rideHeight} min={-1} max={1} step={0.1} format={(v) => (v === 0 ? 'De serie' : `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)} %`)} onChange={(rideHeight) => set({ rideHeight })} />
    </>
  );
}

type Reading = [string, (d: DriveSpec) => number];
const PUNTA: Reading = ['Punta', (d) => d.topSpeed];
/** `fx`: qué cambia de verdad en el auto, comparado con el valor de fábrica. */
const SETUP: { id: keyof CarSetup; t: string; lo: string; hi: string; hint: string; fx: Reading[] }[] = [
  { id: 'steering', t: 'Dirección', lo: 'Abierta', hi: 'Cerrada', hint: 'Cuánto gira el auto. Cerrada toma curvas más cortas, pero pierde más velocidad en ellas', fx: [['Giro', (d) => d.turn]] },
  { id: 'response', t: 'Reacción', lo: 'Suave', hi: 'Rápida', hint: 'Qué tan pronto obedece el volante. Suave es más estable a fondo', fx: [['Rapidez', (d) => d.response]] },
  { id: 'brakes', t: 'Freno', lo: 'Atrás', hi: 'Adelante', hint: 'Reparto: atrás gira más al frenar, pero necesita más metros', fx: [['Freno adelante', (d) => d.brakeFront]] },
  { id: 'drift', t: 'Derrape', lo: 'Corto', hi: 'Amplio', hint: 'Amplio abre más el ángulo y pierde más velocidad', fx: [['Ángulo', (d) => d.driftAngle]] },
  { id: 'suspension', t: 'Suspensión', lo: 'Blanda', hi: 'Firme', hint: 'Firme reacciona antes y se inclina menos; blanda agarra mejor con lluvia y fuera del asfalto', fx: [['Firmeza', (d) => d.spring], ['Pérdida con lluvia y tierra', (d) => d.rough]] },
  { id: 'gearing', t: 'Marchas', lo: 'Cortas', hi: 'Largas', hint: 'Cortas empujan más a media velocidad; largas corren más', fx: [['Empuje', (d) => d.power], PUNTA] },
  { id: 'aero', t: 'Aerodinámica', lo: 'Baja carga', hi: 'Alta carga', hint: 'Alta carga pega más el auto en curva rápida y resta punta', fx: [['Carga', (d) => d.downforce], PUNTA] },
  { id: 'nitro', t: 'Nitro', lo: 'Largo', hi: 'Fuerte', hint: 'Fuerte empuja más y se acaba antes', fx: [['Empuje', (d) => d.nitroPush ?? 1], ['Duración', (d) => d.nitro]] },
  { id: 'turbo', t: 'Turbo', lo: 'Abajo', hi: 'Arriba', hint: 'Abajo sale mejor de las curvas; arriba rinde más cerca de la zona roja', fx: [['Régimen de mayor fuerza', (d) => d.torquePeak]] },
];
const HANDLING: { v: VehicleBuild['handling']; t: string }[] = [{ v: 'grip', t: 'Agarre' }, { v: 'drift', t: 'Drift' }];
function Setup({ id, build }: { id: string; build: VehicleBuild }) {
  const s = build.setup, set = (patch: Partial<CarSetup>): void => game().setBuild(id, { setup: { ...s, ...patch } }), stock = SETUP.every((q) => s[q.id] === 0), owned = useUi((u) => u.profile?.owned.length ?? 0), base = DRIVE.get(id)!, clean = { ...build, setup: STOCK_SETUP }, was = tuned(base, clean);
  const effect = (q: (typeof SETUP)[number]): string => { if (!s[q.id]) return ''; const now = tuned(base, { ...clean, setup: { ...STOCK_SETUP, [q.id]: s[q.id] } }); return q.fx.map(([t, f]) => { const d = Math.round((f(now) / f(was) - 1) * 100); return `${t} ${d < 0 ? '−' : '+'}${Math.abs(d)} %`; }).join(', '); };
  return (
    <>
      <Stepper label="Preparación" value={build.handling} options={HANDLING} onChange={(handling) => game().setBuild(id, { handling })} />
      <p className="fine">{build.handling === 'drift' ? 'Drift: tracción atrás y más giro de ruedas. La cola se va con gas a fondo y volante, o tocando el freno al entrar; cambia de lado sin soltar el gas para enlazar. Agarra menos y corre 6 % menos.' : 'Agarre: para correr. Se derrapa con el freno de mano y el auto se endereza solo al soltar el volante.'}</p>
      <p className="fine">Se guardan solo para este auto. En salas con rendimiento igualado solo cuenta la preparación.</p>
      {SETUP.map((q) => <div className="tune" key={q.id}><Slider label={q.t} value={s[q.id]} min={-1} max={1} step={0.1} format={(v) => (v === 0 ? 'De fábrica' : `${v > 0 ? q.hi : q.lo} ${Math.round(Math.abs(v) * 100)} %`)} onChange={(v) => set({ [q.id]: v })} />{s[q.id] !== 0 && <p className="tune-fx">{effect(q)}</p>}<p className="fine">{q.hint}.</p></div>)}
      <Btn locked={stock} onClick={() => set(STOCK_SETUP)}>Volver a los de fábrica</Btn>
      {owned > 1 && <Btn onClick={() => game().setupAll(id)}>Usar en todos mis autos</Btn>}
    </>
  );
}

/** Clase y desempeño con las mejoras puestas. */
function Rated({ id, v, build }: { id: string; v: VehicleInfo; build?: VehicleBuild }) {
  const d = DRIVE.get(id), n = d && build ? performanceOf(tuned(d, build)) : v.performance;
  return <ClassBadge v={{ cls: classOf(n), performance: n }} />;
}
/** Lo que cambia con una pieza, en cifras del juego. */
const EFFECT: Record<UpgradeId, { t: string; f: (d: DriveSpec) => number; u: string; less?: boolean }[]> = {
  engine: [{ t: 'Potencia', f: (d) => d.power / 745.7, u: 'hp' }, { t: 'Punta', f: (d) => d.topSpeed * 3.6, u: 'km/h' }],
  transmission: [{ t: 'Cambio', f: (d) => d.shiftTime * 1000, u: 'ms', less: true }, { t: 'Punta', f: (d) => d.topSpeed * 3.6, u: 'km/h' }],
  tires: [{ t: 'Agarre', f: (d) => d.grip * 100, u: '' }],
  brakes: [{ t: 'Frenado', f: (d) => d.brake * 100, u: '' }],
  suspension: [{ t: 'Firmeza', f: (d) => d.spring * 100, u: '' }, { t: 'Apoyo', f: (d) => d.downforce * 100, u: '' }],
  nitro: [{ t: 'Duración', f: (d) => d.nitro * 100, u: '%' }, { t: 'Empuje', f: (d) => (d.nitroPush ?? 1) * 100, u: '%' }],
};
function Workshop({ id, build, credits }: { id: string; build: VehicleBuild; credits: number }) {
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const buy = (u: UpgradeId, cost: number | null): void => {
    if (cost === null) { snd('error'); setMsg({ t: `${UPGRADE[u].name} ya está en la etapa máxima.`, bad: true }); return; }
    if (cost > credits) { snd('error'); setMsg({ t: `Te faltan ${fmtCredits(cost - credits)} para mejorar ${UPGRADE[u].name.toLowerCase()}.`, bad: true }); return; }
    const ok = game().buyUpgrade(id, u);
    snd(ok ? 'purchase' : 'error');
    setMsg(ok ? { t: `${UPGRADE[u].name} mejorado.`, bad: false } : { t: 'No se pudo completar la compra.', bad: true });
  };
  const base = DRIVE.get(id), now = base && tuned(base, build), pi = now ? performanceOf(now) : 0;
  return (
    <>
      <div className="shop-head"><span>Desempeño</span><b>{pi}</b><small>Clase {classOf(pi)}</small><em>{Object.values(build.upgrades).reduce<number>((a, b) => a + b, 0)} de {18 - (base?.gears.length === 1 ? 3 : 0)} etapas</em></div>
      <ul className="shop">
        {UPGRADE_IDS.map((u) => {
          const lv = build.upgrades[u], cost = lv >= 3 ? null : game().upgradeCost(id, u), next = base && cost !== null ? tuned(base, { ...build, upgrades: { ...build.upgrades, [u]: (lv + 1) as 1 | 2 | 3 } }) : null, gain = next ? performanceOf(next) - pi : 0;
          return (
            <li key={u}><button type="button" data-snd="none" aria-disabled={cost === null || cost > credits || undefined} onClick={() => buy(u, cost)}>
              <b>{UPGRADE[u].name}</b><small>{UPGRADE[u].effect}</small>
              {now && <span className="fx">{EFFECT[u].map((q) => { const a = Math.round(q.f(now)), b = next && Math.round(q.f(next)); return <span key={q.t}>{q.t} <b>{fmtInt(a)}</b>{b !== null && b !== a && <> → <b className="up">{fmtInt(b)}</b></>}{q.u && ` ${q.u}`}</span>; })}{gain > 0 && <span className="pi">+{gain}</span>}</span>}
              <span className="stages" role="img" aria-label={STAGE[lv]}>{[1, 2, 3].map((n) => <i key={n} className={n <= lv ? 'on' : ''} />)}</span>
              <span className="cost">{cost === null ? 'Al máximo' : fmtCredits(cost)}</span>
            </button></li>
          );
        })}
      </ul>
      <p className={cx('inline-msg', msg?.bad && 'bad')} role="status">{msg?.t ?? 'Cada pieza tiene tres etapas y se nota al instante. En los autos modestos rinden más y cuestan menos.'}</p>
    </>
  );
}
const NotOwned = ({ what }: { what: string }) => <p className="empty">Compra este vehículo para {what}.</p>;

function Buy({ v, p }: { v: VehicleInfo; p: Profile }) {
  const [fail, setFail] = useState(false);
  const rep = v.requiredReputation - p.reputation, money = v.price - p.credits;
  const why = rep > 0 ? `Te faltan ${fmtInt(rep)} puntos de reputación.` : money > 0 ? `Te faltan ${fmtCredits(money)}.` : fail ? 'No se pudo completar la compra.' : 'Se agrega a tu garaje de inmediato.';
  useEffect(() => { setFail(false); }, [p.credits]);
  return (
    <div className="buy">
      <p role="status">{why}</p>
      <Btn kind="primary" snd="none" locked={rep > 0 || money > 0} onClick={() => { const ok = game().buyVehicle(v.id); snd(ok ? 'purchase' : 'error'); setFail(!ok); }}>Comprar por {fmtCredits(v.price)}</Btn>
    </div>
  );
}
