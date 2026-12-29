import { useCallback, useEffect, useRef, useState, type KeyboardEvent as RKey, type PointerEvent as RPointer } from 'react';
import type { EventInfo } from '@/shared/contracts';
import { Btn, H_BACK, Hints, Lock, cx } from '../components';
import { clamp, fmtCredits, fmtDec, fmtDistance, fmtInt } from '../format';
import { KIND, eventGate } from '../labels';
import { snd, useBack } from '../nav';
import { closeSub, openedFromPause } from '../route';
import { game, hudFrame, useUi } from '../store';
import { COL, drawArrow, drawBlip, paintBase, playerAngle, strokeRoute } from '../mapDraw';

const MAX_SCALE = 1.6;
/** Quién conserva su nombre cuando dos se enciman al alejar. */
const RANK: readonly string[] = ['central', 'brumal', 'highlands', 'oldtown', 'valley', 'lakeside', 'ridge', 'heights', 'harbor', 'foundry', 'campus', 'oceanfront', 'expressway'];

/** Mapa completo. `overlay`: abierto sobre la conducción; no toma el teclado. */
export function MapView({ overlay = false }: { overlay?: boolean }) {
  const { map, events, rivals, profile } = useUi();
  const contrast = useUi((s) => s.settings?.gameplay.highContrast ?? false);
  const base = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: 0, z: 0, k: 0.1, min: 0.05, dirty: true });
  const [sel, setSel] = useState<EventInfo | null>(null);
  const [marked, setMarked] = useState(() => hudFrame.waypoint !== null);
  const rep = profile?.reputation ?? 0, trip = useRef<HTMLParagraphElement>(null), units = useUi((s) => s.settings?.gameplay.units ?? 'kmh');
  const close = useCallback((): void => { if (overlay) useUi.setState({ mapOpen: false }); else closeSub(); }, [overlay]);

  useEffect(() => {
    const b = base.current, t = top.current;
    if (!b || !t || !map) return;
    const bx = b.getContext('2d', { alpha: false })!, tx = t.getContext('2d')!, v = view.current;
    let w = 0, h = 0, dpr = 1, raf = 0, last = 0;
    const size = (): void => {
      dpr = Math.min(2, devicePixelRatio || 1);
      w = b.clientWidth; h = b.clientHeight;
      for (const c of [b, t]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const bw = map.bounds.maxX - map.bounds.minX, bh = map.bounds.maxZ - map.bounds.minZ, first = v.min === 0.05;
      v.min = Math.min(w / bw, h / bh) * 0.94;
      if (first) { v.k = overlay ? Math.max(v.min, 0.28) : v.min; v.x = overlay ? hudFrame.telemetry.x : (map.bounds.minX + map.bounds.maxX) / 2; v.z = overlay ? hudFrame.telemetry.z : (map.bounds.minZ + map.bounds.maxZ) / 2; }
      v.dirty = true;
    };
    const ro = new ResizeObserver(size);
    ro.observe(b); size();
    void document.fonts.ready.then(() => { v.dirty = true; });
    const draw = (now: number): void => {
      raf = requestAnimationFrame(draw);
      if (!v.dirty && now - last < 100) return;
      const k = v.k * dpr, ox = (w / 2) * dpr - v.x * k, oy = (h / 2) * dpr - v.z * k, em = parseFloat(getComputedStyle(document.documentElement).fontSize) * dpr;
      if (v.dirty) {
        bx.setTransform(1, 0, 0, 1, 0, 0); bx.fillStyle = COL.ink; bx.fillRect(0, 0, b.width, b.height);
        bx.setTransform(k, 0, 0, k, ox, oy);
        const { minX, minZ, maxX, maxZ } = map.bounds;
        bx.fillStyle = COL.land; bx.fillRect(minX, minZ, maxX - minX, maxZ - minZ);
        paintBase(bx, map, v.k, dpr);
        bx.setTransform(1, 0, 0, 1, 0, 0);
        bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.lineJoin = 'round';
        bx.font = `italic 800 ${Math.round(em * 1.7)}px "Saira Variable"`; bx.fontStretch = 'condensed';
        bx.lineWidth = em * 0.4; bx.strokeStyle = COL.land;
        const used: [number, number, number][] = []; for (const d of [...map.districts].sort((a, b) => RANK.indexOf(a.id) - RANK.indexOf(b.id))) { const n = d.name.toUpperCase(), x = d.x * k + ox, y = d.z * k + oy, hw = bx.measureText(n).width / 2 + em * 0.4; if (used.some((u) => Math.abs(u[0] - x) < u[2] + hw && Math.abs(u[1] - y) < em * 2)) continue; used.push([x, y, hw]); bx.strokeText(n, x, y); bx.fillStyle = contrast ? '#fff' : 'rgba(243,239,228,.86)'; bx.fillText(n, x, y); }
      }
      v.dirty = false; last = now;
      tx.clearRect(0, 0, t.width, t.height);
      if (hudFrame.route) {
        strokeRoute(tx, hudFrame.route, k, ox, oy);
        tx.lineWidth = 8 * dpr; tx.strokeStyle = COL.ink; tx.stroke(); tx.lineWidth = 4.5 * dpr; tx.strokeStyle = hudFrame.race ? COL.amber : COL.gps; tx.stroke();
      }
      for (const e of events) { tx.globalAlpha = rep >= eventGate(e, rivals) ? 1 : 0.45; drawBlip(tx, 'event', e.x * k + ox, e.z * k + oy, (sel?.id === e.id ? 11 : 7.5) * dpr, false); }
      tx.globalAlpha = 1;
      for (const p of hudFrame.blips) if (p.kind !== 'event' && p.kind !== 'waypoint' && (p.kind !== 'breaker' || k > 0.14 * dpr)) drawBlip(tx, p.kind, p.x * k + ox, p.z * k + oy, 7 * dpr, false);
      const pin = hudFrame.waypoint, info = trip.current, g = hudFrame.gps; if (pin) drawBlip(tx, 'waypoint', pin.x * k + ox, pin.z * k + oy, 11 * dpr, false);
      if (info) { const s = !pin ? '' : g ? `A ${fmtDistance(g.total, units)} por la ruta` : 'La guía empieza al conducir'; if (info.textContent !== s) info.textContent = s; }
      const tel = hudFrame.telemetry;
      drawArrow(tx, tel.x * k + ox, tel.z * k + oy, playerAngle(tel.heading), 13 * dpr, COL.paint);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [map, events, rivals, rep, sel, overlay, contrast, units]);

  const zoom = useCallback((f: number, px?: number, py?: number): void => {
    const v = view.current, el = top.current;
    if (!el) return;
    const k = clamp(v.k * f, v.min, MAX_SCALE), dx = (px ?? el.clientWidth / 2) - el.clientWidth / 2, dy = (py ?? el.clientHeight / 2) - el.clientHeight / 2;
    v.x += dx / v.k - dx / k; v.z += dy / v.k - dy / k; v.k = k; v.dirty = true;
    if (map) { const b = map.bounds, fit = (c: number, lo: number, hi: number, half: number): number => (hi - lo <= half * 2 ? (lo + hi) / 2 : clamp(c, lo + half * 0.6, hi - half * 0.6)); v.x = fit(v.x, b.minX, b.maxX, el.clientWidth / 2 / k); v.z = fit(v.z, b.minZ, b.maxZ, el.clientHeight / 2 / k); }
  }, [map]);
  useEffect(() => {
    const el = top.current;
    if (!el) return;
    const wheel = (e: WheelEvent): void => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * 0.0014), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom, map]);

  const mark = (x: number, z: number): void => { game().setWaypoint(x, z); setMarked(true); snd('select'); };
  /** Elige un evento cercano al punto o, si no hay, marca destino. */
  const act = (px: number, py: number): void => {
    const el = top.current, v = view.current;
    if (!el || !map) return;
    const x = v.x + (px - el.clientWidth / 2) / v.k, z = v.z + (py - el.clientHeight / 2) / v.k;
    const pin = hudFrame.waypoint; if (pin && Math.hypot(pin.x - x, pin.z - z) < 14 / v.k) { game().clearWaypoint(); setMarked(false); snd('back'); return; }
    let hit: EventInfo | null = null, d = 18 / v.k;
    for (const e of events) { const q = Math.hypot(e.x - x, e.z - z); if (q < d) { d = q; hit = e; } }
    setSel(hit);
    if (hit && !overlay) snd('select'); else mark(hit?.x ?? x, hit?.z ?? z);
  };
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pointer = (e: RPointer<HTMLCanvasElement>): void => {
    const d = drag.current, v = view.current;
    if (e.type === 'pointerdown') { if (overlay) e.preventDefault(); if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, moved: false }; } }
    else if (e.type === 'pointermove' && d) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (d.moved || Math.hypot(dx, dy) > 5) { d.moved = true; v.x -= dx / v.k; v.z -= dy / v.k; d.x = e.clientX; d.y = e.clientY; keep(); }
    } else if (e.type === 'pointerup' && d) { drag.current = null; if (!d.moved) { const r = e.currentTarget.getBoundingClientRect(); act(e.clientX - r.left, e.clientY - r.top); } }
    else if (e.type === 'pointercancel') drag.current = null;
  };
  const keep = (): void => { const v = view.current; if (map) { v.x = clamp(v.x, map.bounds.minX, map.bounds.maxX); v.z = clamp(v.z, map.bounds.minZ, map.bounds.maxZ); } v.dirty = true; };
  const key = (e: RKey): void => {
    const v = view.current, s = 60 / v.k, c = top.current;
    if (!c) return;
    if (e.key === 'ArrowLeft') v.x -= s; else if (e.key === 'ArrowRight') v.x += s; else if (e.key === 'ArrowUp') v.z -= s; else if (e.key === 'ArrowDown') v.z += s;
    else if (e.key === '+' || e.key === '=') zoom(1.25); else if (e.key === '-') zoom(0.8);
    else if (e.key === 'Enter') act(c.clientWidth / 2, c.clientHeight / 2); else return;
    e.preventDefault(); keep();
  };
  const center = (): void => { const v = view.current; v.x = hudFrame.telemetry.x; v.z = hudFrame.telemetry.z; v.k = Math.max(v.k, 0.35); keep(); };
  const gate = sel ? eventGate(sel, rivals) : 0;
  // Sobre la conducción los botones no toman el foco: Espacio y Enter siguen siendo del auto.
  const hold = overlay ? { onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() } : {};
  const Root = overlay ? 'div' : 'main';
  return (
    <Root className={cx('mapview', overlay && 'is-overlay')} data-layer={overlay ? undefined : true} aria-label="Mapa" {...hold}>
      {!overlay && <BackKey fn={close} />}
      <canvas ref={base} aria-hidden="true" />
      <canvas ref={top} className="map-top" tabIndex={overlay ? -1 : 0} data-autofocus={!overlay || undefined} role="application" aria-label="Mapa de la ciudad. Flechas para desplazar, Enter para marcar destino en el centro, Q y E para acercar o alejar." onPointerDown={pointer} onPointerMove={pointer} onPointerUp={pointer} onPointerCancel={pointer} onKeyDown={key} />
      {!overlay && <i className="reticle" aria-hidden="true" />}
      {!map && <p className="empty map-empty">El mapa todavía no está disponible.</p>}
      <aside className="map-side">
        <h1>Mapa</h1>
        <ul className="map-key" aria-label="Leyenda"><li><i className="l-you" />Tú</li><li><i className="l-event" />Evento</li><li><i className="l-garage" />Garaje</li><li><i className="l-police" />Policía</li><li><i className="l-pin" />Destino</li><li><i className="l-route" />Ruta</li></ul>
        {sel ? (
          <section className="map-sel" aria-live="polite">
            <h2>{sel.name}</h2><p>{KIND[sel.kind]}, {fmtDec(sel.lengthKm)} km{sel.laps > 1 ? ` × ${sel.laps} vueltas` : ''}. Premio de {fmtCredits(sel.reward)}.</p>
            {rep < gate && <p className="lock"><Lock /> Requiere {fmtInt(gate)} de reputación</p>}
            {!overlay && <Btn onClick={() => mark(sel.x, sel.z)} snd="none">Marcar ruta</Btn>}
            {!overlay && <Btn kind="primary" locked={rep < gate} onClick={() => game().startEvent(sel.id)}>Iniciar evento</Btn>}
          </section>
        ) : <p className="fine">Haz clic en cualquier punto y el GPS te guía hasta ahí. Otro clic en el marcador lo quita.</p>}
        <p className="map-trip" ref={trip} role="status" />
        <div className="map-act">
          <div className="map-zoom"><button type="button" data-lb onClick={() => zoom(0.75)} aria-label="Alejar">−</button><button type="button" data-rb onClick={() => zoom(1.33)} aria-label="Acercar">+</button><Btn onClick={center}>Centrar en mi auto</Btn></div>
          {marked && <Btn onClick={() => { game().clearWaypoint(); setMarked(false); }}>Quitar destino</Btn>}
          {!overlay && !openedFromPause() && <Btn onClick={() => game().startFreeRoam()}>Conducir</Btn>}
          <Btn onClick={close} snd="back" className="btn-back">{overlay ? 'Cerrar mapa' : 'Volver'}</Btn>
        </div>
      </aside>
      {!overlay && <span data-y tabIndex={-1} onFocus={(e) => e.currentTarget.parentElement?.querySelector<HTMLElement>('.map-act .btn')?.focus()} />}
      <Hints items={overlay ? [{ k: 'Clic', pad: 'Clic', t: 'Marcar destino' }, { k: 'Rueda', pad: 'Rueda', t: 'Zoom' }, { ...H_BACK, pad: 'Mapa', t: 'Cerrar' }] : [{ k: '↑ ↓ ← →', pad: 'Stick izq.', t: 'Desplazar' }, { k: 'Enter', pad: 'A', t: 'Marcar' }, { k: 'Q / E', pad: 'LB / RB', t: 'Zoom' }, { k: 'Tab', pad: 'Y', t: 'Ir al panel' }, H_BACK]} />
    </Root>
  );
}
function BackKey({ fn }: { fn: () => void }) { useBack(fn); return null; }
