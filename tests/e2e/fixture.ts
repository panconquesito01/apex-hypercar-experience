import { expect, test as base, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { __apex: any } }
/** Falla si hay errores de consola, excepciones o recursos rotos. */
export const test = base.extend<{ game: Page }>({
  game: async ({ page }, use) => { const bad: string[] = []; page.on('pageerror', (e) => bad.push(`excepción: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') bad.push(`consola: ${m.text().slice(0, 300)}`); }); page.on('requestfailed', (r) => bad.push(`red: ${r.url()} ${r.failure()?.errorText}`)); page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()}: ${r.url()}`); }); page.on('request', (r) => { const h = new URL(r.url()); if (h.protocol.startsWith('http') && h.hostname !== '127.0.0.1') bad.push(`externo: ${r.url()}`); }); await page.goto('/?apexdebug'); await screen(page, 'menu'); await use(page); expect(bad).toEqual([]); },
});
export const screen = (p: Page, s: string, timeout = 30_000): Promise<unknown> => p.waitForFunction((x) => window.__apex?.ui.getState().screen === x, s, { timeout });
export const roam = async (p: Page): Promise<void> => { await p.evaluate(() => window.__apex.game.startFreeRoam()); await screen(p, 'driving'); await settled(p); };
/** Espera 40 cuadros seguidos sin tirones: al empezar a conducir hay uno de décimas de segundo y las teclas de la prueba caerían dentro. */
export const settled = (p: Page): Promise<void> => p.evaluate(() => new Promise<void>((ok, no) => { const t0 = performance.now(); let l = t0, n = 0; const f = (): void => { const t = performance.now(); n = t - l < 45 ? n + 1 : 0; l = t; if (n >= 40) ok(); else if (t - t0 > 15_000) no(new Error('el juego no se estabiliza en 15 s')); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
export { expect };
