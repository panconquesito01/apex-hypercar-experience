import { useEffect, useRef, useState } from 'react';
import type { ActionId, AudioSettings, GameplaySettings, GamepadSettings, GraphicsSettings, HudPart, KeyBindings, QualityPreset, Settings as S, TouchSettings } from '@/shared/contracts';
import { Btn, Confirm, H_BACK, H_MOVE, H_TABS, Page, Row, Slider, Stepper, Tabs, Toggle, cx } from '../components';
import { fmtDec, fmtInt } from '../format';
import { ACTION, ACTION_GROUPS, PRESET } from '../labels';
import { allConflicts, findConflict, isReserved, keyLabel, rebind, unbind } from '../keys';
import { keyCapture, snd } from '../nav';
import { cleanGpuName, gpuKind, type GpuKind } from '@/shared/gpu';
import { canGuideGpu, chooseGpu, GPU_FLAG, gpuMode } from '../gpu';
import { askTilt, canFullscreen, goFullscreen, tiltFailed } from '../phone';
import { PHONE } from '@/shared/device';
import { game, useUi } from '../store';

type Tab = 'graphics' | 'touch' | 'audio' | 'gameplay' | 'keys' | 'gamepad' | 'data';
const TABS: { id: Tab; label: string }[] = [{ id: 'graphics', label: 'Gráficos' }, { id: 'audio', label: 'Audio' }, { id: 'gameplay', label: 'Jugabilidad' }, ...(PHONE ? [] : [{ id: 'keys' as const, label: 'Teclado' }]), { id: 'touch', label: 'Táctil' }, { id: 'gamepad', label: 'Mando' }, { id: 'data', label: 'Partida guardada' }];
const LEVEL = [{ v: 0, t: 'No' }, { v: 1, t: 'Baja' }, { v: 2, t: 'Media' }, { v: 3, t: 'Alta' }] as const;

export function Settings({ onBack }: { onBack: () => void }) {
  const settings = useUi((s) => s.settings);
  const [tab, setTab] = useState<Tab>('graphics');
  const [ask, setAsk] = useState(false);
  if (!settings) return <Page title="Configuración" onBack={onBack} hints={[H_BACK]}><p className="empty">La configuración todavía no está disponible.</p></Page>;
  return (
    <>
      <Page title="Configuración" note="Los cambios se aplican y se guardan al instante." onBack={onBack} hints={[H_MOVE, { k: '← →', pad: 'Stick izq.', t: 'Ajustar' }, H_TABS, H_BACK]} className="settings">
        <div className="set-nav"><Tabs items={TABS} value={tab} onChange={setTab} label="Secciones" vertical auto /><Btn onClick={() => setAsk(true)}>Restablecer ajustes</Btn></div>
        <div className="set-body" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label} key={tab}>
          {tab === 'graphics' && <Graphics g={settings.graphics} />}
          {tab === 'audio' && <Audio a={settings.audio} />}
          {tab === 'gameplay' && <Gameplay g={settings.gameplay} />}
          {tab === 'keys' && <Keys keys={settings.keys} />}
          {tab === 'touch' && <Touch t={settings.touch} />}
          {tab === 'gamepad' && <Pad g={settings.gamepad} />}
          {tab === 'data' && <Data />}
        </div>
      </Page>
      {ask && <Confirm title="¿Restablecer los ajustes?" body="Gráficos, audio, controles y jugabilidad vuelven a sus valores iniciales. Tu partida no se toca." ok="Restablecer" onCancel={() => setAsk(false)} onOk={() => { game().resetSettings(); setAsk(false); }} />}
    </>
  );
}
const patch = <K extends keyof S>(k: K, v: Partial<S[K]>): void => game().updateSettings({ [k]: v } as { [P in K]: Partial<S[P]> });

function Graphics({ g }: { g: GraphicsSettings }) {
  const warn = useUi((s) => s.gpuWarning);
  // Tocar un valor suelto deja de ser un perfil predefinido.
  const set = (v: Partial<GraphicsSettings>): void => patch('graphics', { ...v, preset: 'custom' });
  return (
    <div className="cols">
      {warn && <p className="note-bad">{warn}</p>}
      <section><Gpu /><h2>Imagen</h2>
        <Stepper label="Perfil" value={g.preset} options={(Object.keys(PRESET) as QualityPreset[]).map((v) => ({ v, t: PRESET[v] }))} onChange={(preset) => patch('graphics', { preset })} />
        <Slider label="Escala de resolución" value={g.renderScale} min={0.5} max={1} step={0.05} onChange={(renderScale) => set({ renderScale })} />
        <Toggle label="Resolución dinámica" hint="Baja la resolución si caen los FPS" value={g.dynamicResolution} onChange={(dynamicResolution) => set({ dynamicResolution })} />
        <Stepper label="Límite de FPS" value={g.maxFps} options={([0, 30, 60, 120, 144] as const).map((v) => ({ v, t: v === 0 ? 'Sin límite' : String(v) }))} onChange={(maxFps) => set({ maxFps })} />
        <Stepper label="Suavizado de bordes" value={g.antialias} options={[{ v: 'off', t: 'No' }, { v: 'fxaa', t: 'FXAA' }, { v: 'msaa2', t: 'MSAA 2×' }, { v: 'msaa4', t: 'MSAA 4×' }]} onChange={(antialias) => set({ antialias })} />
        <Stepper label="Filtro anisotrópico" value={g.anisotropy} options={([1, 4, 8, 16] as const).map((v) => ({ v, t: v === 1 ? 'No' : `${v}×` }))} onChange={(anisotropy) => set({ anisotropy })} />
        <h2>Efectos</h2>
        <Slider label="Desenfoque de movimiento" value={g.motionBlur} min={0} max={1} step={0.05} onChange={(motionBlur) => set({ motionBlur })} />
        <Slider label="Resplandor" value={g.bloom} min={0} max={1} step={0.05} onChange={(bloom) => set({ bloom })} />
      </section>
      <section><h2>Mundo</h2>
        <Slider label="Distancia de dibujado" value={g.drawDistance} min={600} max={2400} step={100} format={(v) => `${fmtInt(v)} m`} onChange={(drawDistance) => set({ drawDistance })} />
        <Slider label="Tráfico" value={g.traffic} min={0} max={1} step={0.05} onChange={(traffic) => set({ traffic })} />
        <Slider label="Vegetación" value={g.vegetation} min={0} max={1} step={0.05} onChange={(vegetation) => set({ vegetation })} />
        <Slider label="Partículas" value={g.particles} min={0} max={1} step={0.05} onChange={(particles) => set({ particles })} />
        <Stepper label="Detalle de vehículos" value={g.vehicleDetail} options={[{ v: 0, t: 'Bajo' }, { v: 1, t: 'Medio' }, { v: 2, t: 'Alto' }]} onChange={(vehicleDetail) => set({ vehicleDetail })} />
        <h2>Iluminación</h2>
        <Stepper label="Sombras" value={g.shadows} options={[...LEVEL]} onChange={(shadows) => set({ shadows })} />
        <Stepper label="Reflejos" value={g.reflections} options={[{ v: 0, t: 'No' }, { v: 1, t: 'Media' }, { v: 2, t: 'Alta' }]} onChange={(reflections) => set({ reflections })} />
        <Toggle label="Oclusión ambiental" value={g.ambientOcclusion} onChange={(ambientOcclusion) => set({ ambientOcclusion })} />
        <Toggle label="Luz volumétrica" value={g.volumetrics} onChange={(volumetrics) => set({ volumetrics })} />
      </section>
    </div>
  );
}
const KIND_GPU: Record<GpuKind, string> = { dedicated: 'Dedicada', integrated: 'Integrada' };
function Gpu() {
  const gpu = useUi((s) => s.gpu), adapter = useUi((s) => s.adapter);
  const [ask, setAsk] = useState<GpuKind | null>(null);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const used = gpuKind(adapter), name = (k: GpuKind): string => gpu?.options.find((o) => o.kind === k)?.name ?? '';
  const apply = async (k: GpuKind): Promise<void> => {
    const tab = gpuMode() === 'tab';
    setAsk(null); setMsg({ t: tab ? 'Abriendo la ventana de APEX…' : 'Reabriendo el juego…' });
    try {
      await chooseGpu(k);
      if (tab) setMsg({ t: 'La ventana de APEX se está abriendo. Ya puedes cerrar esta pestaña.' });
      else setTimeout(() => setMsg({ t: 'El juego no se reabrió solo. Ciérralo y ábrelo con Iniciar-APEX.ps1.', bad: true }), 35_000);
    } catch (e) { console.warn('[gpu]', e); setMsg({ t: 'No se pudo cambiar la gráfica. Comprueba que el servidor del juego siga abierto.', bad: true }); snd('error'); }
  };
  const body = (k: GpuKind): string => `${gpuMode() === 'tab'
    ? `Chrome elige la gráfica al arrancar, así que se abrirá una ventana de APEX con la ${KIND_GPU[k].toLowerCase()}. Esa ventana tiene su propia partida: para seguir con esta, expórtala en «Partida guardada» e impórtala allí.`
    : `El juego se cerrará y volverá a abrirse con la gráfica ${KIND_GPU[k].toLowerCase()}. Tu progreso se guarda, pero una carrera en curso se pierde.`}${k === 'integrated' ? ' La integrada suele dar menos FPS.' : ''}`;
  return (
    <><h2>Tarjeta gráfica</h2>
      {gpu && gpu.options.length > 1
        ? <Stepper label="Gráfica" hint={`En uso: ${cleanGpuName(adapter)}`} value={used} options={gpu.options.map((o) => ({ v: o.kind, t: `${o.name} (${KIND_GPU[o.kind].toLowerCase()})` }))} onChange={setAsk} />
        : <Row label="Gráfica" hint={`${KIND_GPU[used]}, la única que ofrece este navegador`}><output className="gpu-one">{cleanGpuName(adapter)}</output></Row>}
      {gpu && gpu.options.length < 2 && canGuideGpu() && <GpuGuide used={used} />}
      <p className={cx('inline-msg', msg?.bad && 'bad')} role="status">{msg?.t}</p>
      {ask && <Confirm title={`¿Usar ${name(ask)}?`} body={body(ask)} ok={gpuMode() === 'tab' ? 'Abrir ventana' : 'Cambiar y reabrir'} onCancel={() => setAsk(null)} onOk={() => void apply(ask)} />}
    </>
  );
}
/** En la web publicada la gráfica la decide el navegador al arrancar: se explica cómo cambiarla allí. */
function GpuGuide({ used }: { used: GpuKind }) {
  const [msg, setMsg] = useState(''); const other = used === 'integrated' ? 'dedicated' : 'integrated';
  const copy = (): void => { navigator.clipboard.writeText(GPU_FLAG).then(() => setMsg('Dirección copiada.'), () => setMsg('No se pudo copiar. Selecciona la dirección y cópiala a mano.')); };
  return (
    <div className="gpu-guide"><p>Si tu equipo tiene gráfica {KIND_GPU[other].toLowerCase()}, puedes cambiar a ella desde el navegador:</p>
      <ol><li>Copia esta dirección y ábrela en una pestaña nueva: <code>{GPU_FLAG}</code></li>
        <li>En «Force High Performance GPU» elige <b>{used === 'integrated' ? 'Habilitado (Enabled)' : 'Inhabilitado (Disabled)'}</b>.</li>
        <li>Pulsa el botón para reiniciar el navegador y vuelve a entrar. Tu partida se conserva.</li></ol>
      <Btn onClick={copy}>Copiar dirección</Btn><p className="inline-msg" role="status">{msg}</p>
      <p>El cambio vale para todas las páginas{used === 'integrated' ? ' y gasta más batería' : ''}.</p></div>
  );
}
const VOL: { id: keyof AudioSettings; t: string }[] = [{ id: 'master', t: 'General' }, { id: 'engine', t: 'Motores' }, { id: 'effects', t: 'Efectos' }, { id: 'ambient', t: 'Ambiente' }, { id: 'music', t: 'Música' }, { id: 'ui', t: 'Interfaz' }];
const Audio = ({ a }: { a: AudioSettings }) => <div className="cols"><section><h2>Volumen</h2>{VOL.map((v) => <Slider key={v.id} label={v.t} value={a[v.id]} min={0} max={1} step={0.05} onChange={(x) => patch('audio', { [v.id]: x })} />)}</section></div>;

const HUD: { id: HudPart; t: string }[] = [{ id: 'map', t: 'Mostrar minimapa' }, { id: 'tower', t: 'Mostrar tabla de carrera' }, { id: 'tach', t: 'Mostrar cuentavueltas' }, { id: 'gps', t: 'Mostrar indicaciones del GPS' }, { id: 'chain', t: 'Mostrar puntos de derrape' }, { id: 'radio', t: 'Mostrar subtítulos de la policía' }, { id: 'tags', t: 'Mostrar nombres de jugadores' }];
function Gameplay({ g }: { g: GameplaySettings }) {
  const set = (v: Partial<GameplaySettings>): void => patch('gameplay', v);
  return (
    <div className="cols">
      <section><h2>Conducción</h2>
        <Stepper label="Dificultad" value={g.difficulty} options={[{ v: 'easy', t: 'Fácil' }, { v: 'normal', t: 'Normal' }, { v: 'hard', t: 'Difícil' }]} onChange={(difficulty) => set({ difficulty })} />
        <Toggle label="Cambios automáticos" value={g.autoShift} onChange={(autoShift) => set({ autoShift })} />
        <Toggle label="Control de tracción" value={g.tractionControl} onChange={(tractionControl) => set({ tractionControl })} />
        <Toggle label="Frenos ABS" value={g.abs} onChange={(abs) => set({ abs })} />
        <Slider label="Ayuda de estabilidad" value={g.stability} min={0} max={1} step={0.05} onChange={(stability) => set({ stability })} />
        <Toggle label="Avance del tiempo" hint="El día transcurre en conducción libre" value={g.timeFlow} onChange={(timeFlow) => set({ timeFlow })} />
      </section>
      <section><h2>Pantalla y accesibilidad</h2>
        <Stepper label="Unidades" value={g.units} options={[{ v: 'kmh', t: 'km/h' }, { v: 'mph', t: 'mph' }]} onChange={(units) => set({ units })} />
        <Slider label="Tamaño del HUD" value={g.hudScale} min={0.7} max={1.4} step={0.05} onChange={(hudScale) => set({ hudScale })} />
        <Slider label="Opacidad del HUD" value={g.hudOpacity} min={0.4} max={1} step={0.05} onChange={(hudOpacity) => set({ hudOpacity })} />
        {HUD.map((h) => <Toggle key={h.id} label={h.t} value={!g.hudHide.includes(h.id)} onChange={(on) => set({ hudHide: on ? g.hudHide.filter((x) => x !== h.id) : [...g.hudHide, h.id] })} />)}
        <Slider label="Vibración de cámara" value={g.cameraShake} min={0} max={1} step={0.05} onChange={(cameraShake) => set({ cameraShake })} />
        <Toggle label="Reducir movimiento" hint="Quita animaciones y destellos" value={g.reducedMotion} onChange={(reducedMotion) => set({ reducedMotion })} />
        <Toggle label="Alto contraste" hint="Fondos sólidos y texto más claro" value={g.highContrast} onChange={(highContrast) => set({ highContrast })} />
      </section>
    </div>
  );
}

function Keys({ keys }: { keys: KeyBindings }) {
  const [wait, setWait] = useState<{ id: ActionId; slot: number } | null>(null);
  const [clash, setClash] = useState<{ id: ActionId; slot: number; code: string; with: ActionId } | null>(null);
  const [msg, setMsg] = useState('');
  const dup = allConflicts(keys);
  useEffect(() => {
    if (!wait) return;
    keyCapture.current = (e) => {
      if (e.repeat) return;
      const code = e.code;
      if (code === 'Escape' && wait.id !== 'pause') { setWait(null); setMsg('Sin cambios.'); snd('back'); return; }
      if (isReserved(code)) { setMsg('El navegador reserva esa tecla. Prueba con otra.'); snd('error'); return; }
      const other = findConflict(keys, wait.id, code);
      setWait(null);
      if (other) { snd('error'); setClash({ ...wait, code, with: other }); return; }
      patch('keys', rebind(keys, wait.id, wait.slot, code)); snd('select'); setMsg(`${ACTION[wait.id]}: ${keyLabel(code)}`);
    };
    return () => { keyCapture.current = null; };
  }, [wait, keys]);
  return (
    <>
      <p className="keys-msg" role="status">{wait ? `Presiona una tecla para «${ACTION[wait.id]}»${wait.id === 'pause' ? '' : '. Esc cancela'}` : dup.size ? 'Hay teclas asignadas a más de una acción.' : msg || 'Elige una casilla y presiona la tecla nueva.'}</p>
      <div className="cols">
        {ACTION_GROUPS.map((g) => (
          <section key={g.title}><h2>{g.title}</h2>
            {g.ids.map((id) => (
              <div className="row key-row" key={id}><div className="row-l"><span>{ACTION[id]}</span>{keys[id].length === 0 && <small className="bad">Sin tecla</small>}</div>
                <div className="row-c">
                  {[0, 1].map((slot) => {
                    const code = keys[id][slot], on = wait?.id === id && wait.slot === slot;
                    return <button key={slot} type="button" className={cx('keycap', on && 'is-wait', code && dup.has(code) && 'is-dup', !code && 'is-empty')} aria-label={`${ACTION[id]}, tecla ${slot + 1}: ${code ? keyLabel(code) : 'sin asignar'}`}
                      onClick={() => setWait({ id, slot })} onKeyDown={(e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (code && keys[id].length > 1) patch('keys', unbind(keys, id, slot)); else snd('error'); } }}>{on ? '…' : code ? keyLabel(code) : '+'}</button>;
                  })}
                </div></div>
            ))}
          </section>
        ))}
      </div>
      <p className="fine">Supr borra una tecla si la acción conserva otra.</p>
      {clash && <Confirm title={`${keyLabel(clash.code)} ya está en uso`} body={`Ahora controla «${ACTION[clash.with]}». Si la asignas a «${ACTION[clash.id]}», ${keys[clash.with].length > 1 ? 'la otra acción conserva su tecla alterna' : 'la otra acción queda sin tecla'}.`} ok="Reasignar"
        onCancel={() => setClash(null)} onOk={() => { patch('keys', rebind(keys, clash.id, clash.slot, clash.code)); setMsg(`${ACTION[clash.id]}: ${keyLabel(clash.code)}`); setClash(null); }} />}
    </>
  );
}

function Touch({ t }: { t: TouchSettings }) {
  const set = (v: Partial<TouchSettings>): void => patch('touch', v);
  const steer = (steering: TouchSettings['steering']): void => { set({ steering }); if (steering === 'tilt') void askTilt().then((ok) => { if (!ok) tiltFailed(); }); };
  return (
    <div className="cols">
      <section><h2>Dirección</h2>
        <Stepper label="Cómo se gira" hint={{ slide: 'Desliza el pulgar a los lados', buttons: 'Un botón para cada lado', tilt: 'Rota el teléfono como un volante' }[t.steering]} value={t.steering} options={[{ v: 'slide', t: 'Deslizar' }, { v: 'buttons', t: 'Botones' }, { v: 'tilt', t: 'Inclinar' }]} onChange={steer} />
        <Slider label="Sensibilidad" hint="No afecta a los botones" value={t.sensitivity} min={0.5} max={1.6} step={0.05} onChange={(sensitivity) => set({ sensitivity })} />
        <Toggle label="Acelerador automático" hint="El auto avanza solo; frenas tú" value={t.autoThrottle} onChange={(autoThrottle) => set({ autoThrottle })} />
      </section>
      <section><h2>Pantalla</h2>
        <Stepper label="Controles en pantalla" value={t.show} options={[{ v: 'auto', t: 'Automático' }, { v: 'on', t: 'Siempre' }, { v: 'off', t: 'Nunca' }]} onChange={(show) => set({ show })} />
        <Slider label="Tamaño de los botones" value={t.size} min={0.8} max={1.25} step={0.05} onChange={(size) => set({ size })} />
        <Slider label="Separación del borde" value={t.inset} min={0} max={8} step={0.5} format={(v) => (v ? fmtDec(v) : 'Junto al borde')} onChange={(inset) => set({ inset })} />
        <Slider label="Altura de los botones" value={t.lift} min={0} max={8} step={0.5} format={(v) => (v ? fmtDec(v) : 'Abajo')} onChange={(lift) => set({ lift })} />
        <Toggle label="Pedales a la izquierda" value={t.swap} onChange={(swap) => set({ swap })} />
        <Toggle label="Vibración" hint="No disponible en iPhone" value={t.vibration} onChange={(vibration) => set({ vibration })} />
        {PHONE && canFullscreen() && <Row label="Pantalla completa"><Btn onClick={() => void goFullscreen()}>Activar</Btn></Row>}
        {PHONE && <p className="fine install">Para abrirlo como una app: en Android, menú del navegador › «Agregar a la pantalla principal»; en iPhone, Compartir › «Agregar a inicio».</p>}
      </section>
    </div>
  );
}

function Pad({ g }: { g: GamepadSettings }) {
  const dot = useRef<SVGCircleElement>(null);
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let raf = 0, last: string | null = null;
    const tick = (): void => {
      raf = requestAnimationFrame(tick);
      const pad = [...navigator.getGamepads()].find((p) => p?.connected) ?? null, id = pad?.id ?? null;
      if (id !== last) { last = id; setName(id); }
      dot.current?.setAttribute('transform', `translate(${(pad?.axes[0] ?? 0) * 44} ${(pad?.axes[1] ?? 0) * 44})`);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const set = (v: Partial<GamepadSettings>): void => patch('gamepad', v);
  return (
    <div className="cols">
      <section><h2>Respuesta</h2>
        <Slider label="Zona muerta" hint="Ignora el movimiento cerca del centro" value={g.deadzone} min={0} max={0.4} step={0.01} onChange={(deadzone) => set({ deadzone })} />
        <Slider label="Curva de dirección" hint="Más alta: más precisión al centro" value={g.steerCurve} min={1} max={3} step={0.1} format={fmtDec} onChange={(steerCurve) => set({ steerCurve })} />
        <Slider label="Vibración" value={g.vibration} min={0} max={1} step={0.05} onChange={(vibration) => set({ vibration })} />
      </section>
      <section><h2>Stick izquierdo</h2>
        <div className="stick"><svg viewBox="-50 -50 100 100" role="img" aria-label="Posición del stick y zona muerta"><circle r="48" className="s-out" /><circle r={g.deadzone * 44} className="s-dead" /><path d="M-48 0H48M0-48V48" className="s-ax" /><circle r="5" ref={dot} className="s-dot" /></svg>
          <p>{name ? <><b>Conectado</b><br />{name}</> : <><b>Sin mando</b><br />Conéctalo y presiona cualquier botón.</>}</p></div>
      </section>
    </div>
  );
}

function Data() {
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const run = async (job: () => Promise<{ t: string; bad?: boolean }>): Promise<void> => {
    setBusy(true);
    try { const m = await job(); setMsg(m); snd(m.bad ? 'error' : 'select'); } catch (e) { setMsg({ t: `No se pudo completar: ${e instanceof Error ? e.message : String(e)}`, bad: true }); snd('error'); } finally { setBusy(false); }
  };
  const save = (): Promise<void> => run(async () => {
    const url = URL.createObjectURL(await game().exportSave()), a = document.createElement('a');
    a.href = url; a.download = `apex-partida-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { t: `Copia descargada: ${a.download}` };
  });
  return (
    <div className="cols"><section className="data"><h2>Tu progreso</h2>
      <div className="row"><div className="row-l"><span>Exportar</span><small>Descarga una copia de tu partida</small></div><div className="row-c"><Btn locked={busy} onClick={() => void save()}>Exportar partida</Btn></div></div>
      <div className="row"><div className="row-l"><span>Importar</span><small>Reemplaza la partida actual por una copia</small></div><div className="row-c"><Btn locked={busy} onClick={() => input.current?.click()}>Importar partida</Btn></div></div>
      <div className="row"><div className="row-l"><span>Borrar</span><small>Vuelve a empezar desde cero</small></div><div className="row-c"><Btn kind="danger" locked={busy} onClick={() => setAsk(true)}>Borrar partida</Btn></div></div>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <p className={cx('inline-msg', msg?.bad && 'bad')} role="status">{busy ? 'Trabajando…' : msg?.t}</p>
      {file && <Confirm title="¿Reemplazar tu partida?" body={`Se cargará «${file.name}» y se perderá el progreso actual. Exporta una copia antes si quieres conservarlo.`} ok="Reemplazar" danger onCancel={() => setFile(null)}
        onOk={() => { const f = file; setFile(null); void run(async () => { const r = await game().importSave(f); return r.ok ? { t: 'Partida importada.' } : { t: r.error ?? 'El archivo no es una partida válida.', bad: true }; }); }} />}
      {ask && <Confirm title="¿Borrar tu partida?" body="Se eliminan vehículos, créditos, reputación y récords. No se puede deshacer." ok="Borrar todo" danger onCancel={() => setAsk(false)} onOk={() => { setAsk(false); void run(async () => { await game().resetProfile(); return { t: 'Partida borrada.' }; }); }} />}
    </section></div>
  );
}
