import { useEffect, useRef, useState } from 'react';
import type { Diagnostics as D } from '@/shared/contracts';
import { fmtInt } from './format';
import { DEBUG_VIEWS, type DebugViewId } from '@/shared/contracts';
import { diagnostics, game } from './store';
/** La vista de rutas es una herramienta de desarrollo: en la web publicada solo con `?apexdebug`. */
const VIEWS = DEBUG_VIEWS.filter((v) => v.id !== 'route' || import.meta.env.DEV || new URLSearchParams(location.search).has('apexdebug'));

const ms = (n: number): string => `${n.toFixed(2)} ms`;
const fps = (n: number): string => n.toFixed(1);
type Line = [string, (d: D) => string];
const GROUPS: { t: string; rows: Line[] }[] = [
  { t: 'Fotograma', rows: [['FPS', (d) => fps(d.fps)], ['FPS promedio', (d) => fps(d.fpsAvg)], ['1 % bajo', (d) => fps(d.low1)], ['Tiempo', (d) => ms(d.frameMs)], ['P95', (d) => ms(d.p95)], ['P99', (d) => ms(d.p99)]] },
  { t: 'Costo', rows: [['CPU', (d) => ms(d.cpuMs)], ['GPU', (d) => (d.gpuMs === null ? 'n/d' : ms(d.gpuMs))], ['Física', (d) => ms(d.physicsMs)], ['IA', (d) => ms(d.aiMs)], ['Streaming', (d) => ms(d.streamingMs)], ['Visibilidad', (d) => ms(d.visibilityMs)]] },
  { t: 'Dibujo', rows: [['Draw calls', (d) => fmtInt(d.drawCalls)], ['Triángulos', (d) => fmtInt(d.triangles)], ['Texturas', (d) => fmtInt(d.textures)], ['Geometrías', (d) => fmtInt(d.geometries)], ['Programas', (d) => fmtInt(d.programs)], ['Luces', (d) => fmtInt(d.lights)], ['Mapas de sombra', (d) => fmtInt(d.shadowMaps)]] },
  { t: 'Visibilidad', rows: [['Objetos visibles', (d) => fmtInt(d.objectsVisible)], ['Desc. frustum', (d) => fmtInt(d.culledFrustum)], ['Desc. oclusión', (d) => fmtInt(d.culledOcclusion)], ['Desc. distancia', (d) => fmtInt(d.culledDistance)]] },
  { t: 'Mundo', rows: [['Sectores cargados', (d) => fmtInt(d.sectorsLoaded)], ['Sectores activos', (d) => fmtInt(d.sectorsActive)], ['Sectores pendientes', (d) => fmtInt(d.sectorsPending)], ['Vehículos activos', (d) => fmtInt(d.vehiclesActive)], ['Cuerpos físicos', (d) => fmtInt(d.bodies)]] },
  { t: 'Sistema', rows: [['Memoria GPU (est.)', (d) => `${fmtInt(d.estimatedGpuMB)} MB est.`], ['Memoria JS', (d) => (d.jsHeapMB === null ? 'n/d' : `${fmtInt(d.jsHeapMB)} MB`)], ['Resolución interna', (d) => `${d.renderWidth} × ${d.renderHeight}`], ['Escala', (d) => `${Math.round(d.renderScale * 100)} %`], ['Perfil', (d) => d.preset], ['Renderer', (d) => d.renderer]] },
];

/** Se refresca a 4 Hz escribiendo nodos; no pasa por el estado de React. */
export function Diagnostics() {
  const ref = useRef<HTMLElement>(null);
  const [views, setViews] = useState<ReadonlySet<DebugViewId>>(new Set());
  const flip = (id: DebugViewId): void => { const on = !views.has(id), n = new Set(views); if (on) n.add(id); else n.delete(id); setViews(n); game().setDebugView(id, on); };
  useEffect(() => () => DEBUG_VIEWS.forEach((v) => game().setDebugView(v.id, false)), []);
  useEffect(() => {
    const cells = [...(ref.current?.querySelectorAll('dd') ?? [])], fns = GROUPS.flatMap((g) => g.rows.map((r) => r[1]));
    const tick = (): void => { const d = diagnostics.current; ref.current?.classList.toggle('is-empty', !d); if (d) fns.forEach((f, i) => { const c = cells[i], s = f(d); if (c && c.textContent !== s) c.textContent = s; }); };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);
  return (
    <aside className="diag" ref={ref} aria-label="Diagnóstico">
      <p className="diag-none">Sin datos de diagnóstico todavía.</p>
      {GROUPS.map((g) => <section key={g.t}><h2>{g.t}</h2><dl>{g.rows.map(([t]) => <div key={t}><dt>{t}</dt><dd>—</dd></div>)}</dl></section>)}
      {/* Con el ratón: el teclado sigue conduciendo. */}
      <div className="diag-views" role="group" aria-label="Vistas de depuración">{VIEWS.map((v) => <button key={v.id} type="button" tabIndex={-1} aria-pressed={views.has(v.id)} onMouseDown={(e) => e.preventDefault()} onClick={() => flip(v.id)}>{v.label}</button>)}</div>
    </aside>
  );
}
