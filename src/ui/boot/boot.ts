import { useUi } from '../store';

/** Mueve la pantalla de arranque incrustada en index.html: avanza por la ruta lo que ya se cargó de verdad. */
export function installBoot(): () => void {
  const el = document.getElementById('boot'); if (!el) return () => undefined;
  const q = <T extends Element>(s: string): T => el.querySelector<T>(s)!, run = q<SVGPathElement>('.run'), halo = q<SVGPathElement>('.halo'), car = q<SVGPathElement>('.car'), num = q<HTMLElement>('.prog i'), text = q<HTMLElement>('.prog span'), total = run.getTotalLength();
  let shown = 0, target = 0, raf = 0, last = 0, pct = -1;
  const draw = (): void => {
    const off = String(1 - shown); run.style.strokeDashoffset = off; halo.style.strokeDashoffset = off; const s = shown * total, a = run.getPointAtLength(s), b = run.getPointAtLength(Math.min(total, s + 5)), c = run.getPointAtLength(Math.max(0, s - 5));
    car.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${((Math.atan2(b.y - c.y, b.x - c.x) * 180) / Math.PI).toFixed(0)})`); const n = Math.floor(shown * 100 + 0.001); if (n !== pct) num.textContent = String((pct = n));
  };
  /** Suaviza el paso entre un avance real y el siguiente; nunca se adelanta a él. */
  const step = (t: number): void => { const dt = Math.min(0.05, (t - last) / 1000); last = t; shown += (target - shown) * (1 - Math.exp(-7 * dt)); if (target - shown < 0.002) shown = target; draw(); raf = shown < target ? requestAnimationFrame(step) : 0; };
  const sync = (): void => {
    const { screen, loading, settings } = useUi.getState(), on = screen === 'loading'; el.classList.toggle('calm', !!settings?.gameplay.reducedMotion); el.classList.toggle('bad', !!loading.error);
    if (!on) { if (!el.classList.contains('off')) { shown = target = 1; cancelAnimationFrame(raf); raf = 0; draw(); el.classList.add('off'); } return; }
    const p = Math.min(1, Math.max(0, loading.progress)); if (el.classList.contains('off')) { shown = 0; el.classList.remove('off'); draw(); } if (p < shown) shown = p; target = p; if (text.textContent !== loading.label) text.textContent = loading.label; if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  };
  sync(); const stop = useUi.subscribe(sync); return () => { stop(); cancelAnimationFrame(raf); };
}
