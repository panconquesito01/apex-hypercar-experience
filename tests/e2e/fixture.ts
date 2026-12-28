import { expect, test as base, type Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { __apex: any } }
/** Falla si hay errores de consola, excepciones o recursos rotos. */
export const test = base.extend<{ game: Page }>({
  game: async ({ page }, use) => { const bad: string[] = []; page.on('pageerror', (e) => bad.push(`excepción: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') bad.push(`consola: ${m.text().slice(0, 300)}`); }); page.on('requestfailed', (r) => bad.push(`red: ${r.url()} ${r.failure()?.errorText}`)); page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()}: ${r.url()}`); }); page.on('request', (r) => { const h = new URL(r.url()); if (h.protocol.startsWith('http') && h.hostname !== '127.0.0.1') bad.push(`externo: ${r.url()}`); }); await page.goto('/?apexdebug'); await screen(page, 'menu'); await use(page); expect(bad).toEqual([]); },
});
export const screen = (p: Page, s: string, timeout = 30_000): Promise<unknown> => p.waitForFunction((x) => window.__apex?.ui.getState().screen === x, s, { timeout });
export const roam = async (p: Page): Promise<void> => { await p.evaluate(() => window.__apex.game.startFreeRoam()); await screen(p, 'driving'); };
export { expect };
