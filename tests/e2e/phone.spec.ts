import type { CDPSession, Page } from '@playwright/test';
import { expect, roam, screen, test } from './fixture';
test.use({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
type P = { x: number; y: number };
/** Dedos de verdad para el navegador (CDP): Playwright solo simula toques sueltos. */
class Fingers {
  private readonly on = new Map<number, P>(); constructor(private readonly c: CDPSession) {}
  private send(type: 'touchStart' | 'touchMove' | 'touchEnd'): Promise<unknown> { return this.c.send('Input.dispatchTouchEvent', { type, touchPoints: [...this.on].map(([id, p]) => ({ id, ...p })) }); }
  async down(id: number, p: P): Promise<void> { this.on.set(id, p); await this.send('touchStart'); }
  async move(id: number, p: P): Promise<void> { this.on.set(id, p); await this.send('touchMove'); }
  /** En Chrome, «touchEnd» lista los dedos que se levantan. */
  async up(id: number): Promise<void> { const p = this.on.get(id)!; this.on.delete(id); await this.c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, ...p }] }); }
}
const mid = async (p: Page, q: string): Promise<P> => { const b = (await p.locator(q).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const input = (p: Page): Promise<{ t: number; b: number; s: number; h: boolean; n: boolean; v: number }> => p.evaluate(() => { const i = window.__apex.game.input, b = window.__apex.game.player.body; return { t: i.throttle, b: i.brake, s: i.steer, h: i.handbrake, n: i.nitro, v: b.speed }; });

test('con los dedos: acelerar y girar a la vez, rodar el pulgar entre pedales y frenar', async ({ game: p }) => {
  await p.evaluate(() => { const g = window.__apex.game; g.profile.builds['vw-beetle'].upgrades.nitro = 1; g.publish(); }); await roam(p); const f = new Fingers(await p.context().newCDPSession(p)), gas = await mid(p, '.t-throttle'), hand = await mid(p, '.t-handbrake'), brake = await mid(p, '.t-brake'), nitro = await mid(p, '.t-nitro'), wheel = await mid(p, '.t-slide');
  await f.down(1, gas); await p.waitForTimeout(1500); let i = await input(p); expect(i.t).toBe(1); expect(i.v).toBeGreaterThan(4);
  await f.down(2, wheel); await f.move(2, { x: wheel.x + 60, y: wheel.y }); await p.waitForTimeout(250); i = await input(p); expect(i.s).toBeLessThan(-0.8); expect(i.t).toBe(1); // derecha = negativo
  await f.move(2, { x: wheel.x - 60, y: wheel.y }); await p.waitForTimeout(120); expect((await input(p)).s).toBeGreaterThan(0.8);
  await f.up(2); await p.waitForTimeout(350); expect(Math.abs((await input(p)).s)).toBeLessThan(0.05);
  await f.move(1, hand); await p.waitForTimeout(100); i = await input(p); expect(i.h).toBe(true); expect(i.t).toBe(1); // el gas no se pierde al tirar del freno de mano
  await f.move(1, nitro); await p.waitForTimeout(100); i = await input(p); expect(i.h).toBe(false); expect(i.n).toBe(true); expect(i.t).toBe(1);
  await f.move(1, brake); await p.waitForTimeout(250); i = await input(p); expect(i.b).toBe(1); expect(i.t).toBe(0); await f.up(1); await p.waitForTimeout(100); expect((await input(p)).b).toBe(0);
});
test('botones de un toque: cámara, mapa desde el minimapa y pausa; nada queda pisado', async ({ game: p }) => {
  await roam(p); const f = new Fingers(await p.context().newCDPSession(p)); await f.down(1, await mid(p, '.t-throttle')); await p.waitForTimeout(150); expect((await input(p)).t).toBe(1);
  const cam = await p.evaluate(() => window.__apex.game.rig.mode as string); await p.locator('.t-camera').tap(); expect(await p.evaluate(() => window.__apex.game.rig.mode as string)).not.toBe(cam);
  await f.down(1, await mid(p, '.t-throttle')); await p.locator('.h-mini').tap(); await expect(p.getByRole('button', { name: 'Cerrar mapa' })).toBeVisible(); await p.waitForTimeout(120); expect((await input(p)).t).toBe(0); await p.getByRole('button', { name: 'Cerrar mapa' }).tap();
  await p.locator('.t-pause').tap(); await screen(p, 'paused'); await p.getByRole('button', { name: 'Reanudar' }).tap(); await screen(p, 'driving'); expect((await input(p)).t).toBe(0);
});
test('elegir inclinar o botones; sin sensor vuelve a deslizar', async ({ game: p }) => {
  const steer = (v: string): Promise<void> => p.evaluate((s) => window.__apex.game.updateSettings({ touch: { steering: s } }), v); await steer('tilt'); await roam(p);
  const lean = (beta: number): Promise<number> => p.evaluate(async (b) => { Object.defineProperty(window.screen.orientation, 'angle', { value: 90, configurable: true }); dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: -80 })); await new Promise((r) => setTimeout(r, 120)); return window.__apex.game.input.steer as number; }, beta);
  const a = await lean(20), b = await lean(-20); expect(Math.abs(a)).toBeGreaterThan(0.5); expect(Math.sign(a)).toBe(-Math.sign(b));
  await steer('buttons'); const f = new Fingers(await p.context().newCDPSession(p)); await f.down(1, await mid(p, '.t-left')); await p.waitForTimeout(300); expect((await input(p)).s).toBeGreaterThan(0.5); await f.up(1);
  await steer('tilt'); await expect(p.getByText('Sin sensor de inclinación')).toBeVisible({ timeout: 5000 }); await expect(p.locator('.t-slide')).toBeVisible();
});
test('menús y HUD caben en teléfonos de varios tamaños, y en vertical pide girar', async ({ game: p }) => {
  const sizes = [[667, 375], [740, 360], [844, 390], [932, 430]] as const, out: string[] = [];
  const wide = (tag: string): Promise<string[]> => p.evaluate((t) => { const bad: string[] = []; for (const e of document.querySelectorAll<HTMLElement>('main button, main h1, main h2, main .row')) { const b = e.getBoundingClientRect(); if (!b.width || e.closest('.seg, .tabs:not(.tabs-v)')) continue; if (b.left < -3 || b.right > innerWidth + 1) bad.push(`${t}: «${e.textContent?.slice(0, 24)}» se sale (${Math.round(b.left)}–${Math.round(b.right)} de ${innerWidth})`); } return bad.slice(0, 6); }, tag);
  for (const s of ['menu', 'garage', 'career', 'map', 'stats', 'settings', 'online', 'credits']) { await p.evaluate((x) => window.__apex.ui.setState({ screen: x }), s); for (const [width, height] of sizes) { await p.setViewportSize({ width, height }); await p.waitForTimeout(120); out.push(...await wide(`${s} ${width}×${height}`)); if (s === 'menu') for (const b of await p.locator('.menu-row').all()) { const r = (await b.boundingBox())!; if (r.y < 0 || r.y + r.height > height) out.push(`menu ${width}: fila fuera`); if (r.height < 38) out.push(`menu ${width}: fila baja`); } } }
  expect(out).toEqual([]); await p.evaluate(() => window.__apex.ui.setState({ screen: 'menu' }));
  await p.evaluate(() => window.__apex.game.startEvent('primer-pulso')); await p.waitForFunction(() => window.__apex.game.race?.phase === 'running', null, { timeout: 25_000 }); await p.evaluate(() => { const g = window.__apex.game; g.police.start(2, g.player.pos.x, g.player.pos.z); }); await p.waitForTimeout(700);
  for (const [width, height] of sizes) for (const [steering, swap, autoThrottle] of [['slide', false, false], ['buttons', false, false], ['slide', true, false], ['buttons', true, true], ['slide', false, true]] as const) {
    await p.setViewportSize({ width, height }); await p.evaluate((touch) => window.__apex.game.updateSettings({ touch, gameplay: { autoShift: false } }), { steering, swap, autoThrottle }); await p.waitForTimeout(400);
    expect(await p.evaluate(() => { const bad: string[] = [], B = [...document.querySelectorAll<HTMLElement>('.touchpad > .t-key, .t-slide span, .t-slide i, .h-map, .h-tower, .h-time, .h-pursuit, .h-cluster')].filter((e) => e.offsetParent && getComputedStyle(e).display !== 'none').map((e) => { const b = e.getBoundingClientRect(); return { n: e.className || (e.tagName === 'I' ? 'volante' : 'volante-riel'), disc: getComputedStyle(e).borderRadius === '50%', l: b.left, t: b.top, r: b.right, b: b.bottom }; });
      type Q = (typeof B)[number]; const near = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)), hit = (a: Q, c: Q): boolean => { const ax = (a.l + a.r) / 2, ay = (a.t + a.b) / 2, cx = (c.l + c.r) / 2, cy = (c.t + c.b) / 2; if (a.disc && c.disc) return Math.hypot(ax - cx, ay - cy) < (a.r - a.l + c.r - c.l) / 2 - 1; if (c.disc) return hit(c, a); if (a.disc) return Math.hypot(ax - near(ax, c.l, c.r), ay - near(ay, c.t, c.b)) < (a.r - a.l) / 2 - 1; return a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1; }; // los discos se miden como discos
      for (const a of B) if (a.n.includes('t-key') && Math.min(a.r - a.l, a.b - a.t) < 40) bad.push(`${a.n} mide menos de 40 px`); for (const a of B) { if (a.l < -1 || a.t < -1 || a.r > innerWidth + 1 || a.b > innerHeight + 1) bad.push(`${a.n} se sale`); for (const c of B) if (a !== c && a.n < c.n && !(a.n.startsWith('volante') && c.n.startsWith('volante')) && hit(a, c)) bad.push(`${a.n} pisa ${c.n}`); } return bad; }), `${width}×${height} ${steering}${swap ? ' zurdo' : ''}${autoThrottle ? ' gas automático' : ''}`).toEqual([]);
  }
  await p.evaluate(() => window.__apex.game.updateSettings({ touch: { steering: 'slide', swap: false, autoThrottle: false } })); await p.waitForTimeout(400); await p.screenshot({ path: 'reports/visual/telefono-carrera.png' }); await p.setViewportSize({ width: 390, height: 844 }); await expect(p.getByText('Gira el teléfono')).toBeVisible(); await screen(p, 'paused');
});
test('se puede instalar como app', async ({ game: p }) => {
  const m = await p.evaluate(async () => { const h = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href, j = await (await fetch(h)).json() as { display: string; orientation: string; icons: { src: string; sizes: string }[] }; const ok = await Promise.all(j.icons.map(async (i) => { const g = new Image(); g.src = i.src; await g.decode(); return `${g.naturalWidth}x${g.naturalHeight}` === i.sizes; })); return { ...j, ok }; });
  expect(m).toMatchObject({ display: 'fullscreen', orientation: 'landscape', ok: [true, true, true] });
});
