import { expect, test as base, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { __apex: any } }
/** Falla si hay errores de consola, excepciones o recursos rotos. */
export const test = base.extend<{ game: Page }>({
  game: async ({ page }, use) => { const bad: string[] = []; page.on('pageerror', (e) => bad.push(`excepción: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') bad.push(`consola: ${m.text().slice(0, 300)}`); }); page.on('requestfailed', (r) => bad.push(`red: ${r.url()} ${r.failure()?.errorText}`)); page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()}: ${r.url()}`); }); page.on('request', (r) => { const h = new URL(r.url()); if (h.protocol.startsWith('http') && h.hostname !== '127.0.0.1') bad.push(`externo: ${r.url()}`); }); await page.goto('/?apexdebug'); await screen(page, 'menu'); await begin(page); await use(page); expect(bad).toEqual([]); },
});
export const screen = (p: Page, s: string, timeout = 30_000): Promise<unknown> => p.waitForFunction((x) => window.__apex?.ui.getState().screen === x, s, { timeout });
/** Partida ya empezada: primer auto elegido y sin escenas pendientes. */
export const begin = (p: Page): Promise<void> => p.evaluate(() => { const g = window.__apex.game; g.chooseStarter('vw-beetle'); for (let i = 0; i < 20 && window.__apex.ui.getState().scene; i++) g.sceneDone(); });
/** Deja la campaña en una etapa (15 a 1; 0 = coronado), con todo lo anterior hecho. */
export const stage = (p: Page, n: number): Promise<void> => p.evaluate((k) => { const g = window.__apex.game; g.profile.career.stage = k; g.publish(); }, n);
/** Cumple lo que pide el rival de una etapa, sin correr sus duelos. */
export const ready = (p: Page, n: number): Promise<void> => p.evaluate((k) => { const g = window.__apex.game; g.profile.career.stage = k; g.profile.reputation = 1e5; g.profile.career.log[k] = { wins: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'], challenges: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], duels: [] }; g.publish(); }, n);
export const roam = async (p: Page): Promise<void> => { await p.evaluate(() => window.__apex.game.startFreeRoam()); await screen(p, 'driving'); await settled(p); };
/** Espera 40 cuadros seguidos sin tirones: al empezar a conducir hay uno de décimas de segundo y las teclas de la prueba caerían dentro. */
export const settled = (p: Page): Promise<void> => p.evaluate(() => new Promise<void>((ok, no) => { const t0 = performance.now(); let l = t0, n = 0; const f = (): void => { const t = performance.now(); n = t - l < 45 ? n + 1 : 0; l = t; if (n >= 40) ok(); else if (t - t0 > 15_000) no(new Error('el juego no se estabiliza en 15 s')); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
export { expect };
