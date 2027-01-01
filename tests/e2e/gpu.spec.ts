import type { Page } from '@playwright/test';
import { expect, screen, test, begin } from './fixture';
const D = { kind: 'dedicated', name: 'NVIDIA GeForce GTX 1650' }, I = { kind: 'integrated', name: 'Intel UHD Graphics' };
/** El servidor se simula: el real cerraría y abriría ventanas durante la prueba. */
async function open(p: Page, options: unknown[], query: string): Promise<unknown[]> {
  const posts: unknown[] = []; let choice = 'dedicated';
  await p.route('**/__apex/gpu', (r) => { if (r.request().method() === 'POST') { const b = r.request().postDataJSON() as { choice: string }; posts.push(b); choice = b.choice; } return r.fulfill({ json: { options, choice } }); });
  await p.goto(`/?apexdebug${query}`); await screen(p, 'menu'); await begin(p); await p.getByRole('button', { name: /Configuración/i }).click(); await expect(p.getByRole('heading', { name: 'Tarjeta gráfica' })).toBeVisible(); return posts;
}
test('en la ventana del lanzador, cambiar de gráfica pide confirmación y reabre', async ({ game: p }) => {
  const posts = await open(p, [D, I], '&ventana'), s = p.getByRole('spinbutton', { name: 'Gráfica', exact: true }); await expect(s).toHaveAttribute('aria-valuetext', /GTX 1650 \(dedicada\)/);
  await s.press('ArrowRight'); await p.getByRole('button', { name: 'Cancelar' }).click(); expect(posts).toEqual([]);
  await s.press('ArrowRight'); await p.getByRole('button', { name: 'Cambiar y reabrir' }).click(); await expect(p.getByText('Reabriendo el juego…')).toBeVisible(); expect(posts).toEqual([{ choice: 'integrated' }]);
});
test('en una pestaña normal, abre la ventana de APEX con la otra gráfica', async ({ game: p }) => {
  const posts = await open(p, [D, I], ''); await p.getByRole('spinbutton', { name: 'Gráfica', exact: true }).press('ArrowRight'); await expect(p.getByText(/tiene su propia partida/)).toBeVisible(); await p.getByRole('button', { name: 'Abrir ventana' }).click(); await expect(p.getByText(/Ya puedes cerrar esta pestaña/)).toBeVisible(); expect(posts).toEqual([{ choice: 'integrated' }]);
});
test('sin servidor, un navegador que respeta la preferencia cambia al recargar', async ({ game: p }) => {
  // Chrome en Windows ignora powerPreference: se simula un navegador que sí la respeta.
  await p.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext, low = new WeakSet<object>(); HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, o?: { powerPreference?: string }) { const c = get.call(this, t, o); if (c && o?.powerPreference === 'low-power') low.add(c); return c; } as typeof get; const par = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (n: number) { return n === 37446 ? (low.has(this) ? 'Intel(R) UHD Graphics' : 'NVIDIA GeForce GTX 1650') : par.call(this, n) as unknown; }; });
  await open(p, [], ''); const s = p.getByRole('spinbutton', { name: 'Gráfica', exact: true }); await expect(s).toHaveAttribute('aria-valuetext', /GTX 1650/); await s.press('ArrowRight'); await Promise.all([p.waitForEvent('load'), p.getByRole('button', { name: 'Cambiar y reabrir' }).click()]); await screen(p, 'menu');
  await p.getByRole('button', { name: /Configuración/i }).click(); await expect(s).toHaveAttribute('aria-valuetext', /UHD Graphics \(integrada\)/);
});
test('en la web publicada, con una gráfica visible, explica cómo cambiarla en el navegador', async ({ game: p }) => {
  await open(p, [], ''); await expect(p.getByText('chrome://flags/#force-high-performance-gpu')).toBeVisible(); await expect(p.getByText('Inhabilitado (Disabled)')).toBeVisible();
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']); await p.getByRole('button', { name: 'Copiar dirección' }).click(); await expect(p.getByText('Dirección copiada.')).toBeVisible(); await p.screenshot({ path: 'reports/visual/grafica-guia.png' });
});
test('con una sola gráfica no hay selector', async ({ game: p }) => {
  await open(p, [I], '&ventana'); await expect(p.getByText(/la única que ofrece/)).toBeVisible(); await expect(p.getByRole('spinbutton', { name: 'Gráfica', exact: true })).toHaveCount(0); await expect(p.getByText(/chrome:\/\/flags/)).toHaveCount(0);
});
