import { expect, test } from './fixture';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('garaje: la lista se desplaza con la rueda y el M3 GTR conserva su librea al pintarlo', async ({ game: p }) => {
  await p.getByRole('button', { name: /^Garaje/ }).click(); const list = p.locator('.car-list'); await expect(list.getByRole('button')).toHaveCount(29);
  const h = p.viewportSize()!.height; expect(await p.locator('.g-left > .btn-back').evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(h);
  await list.hover(); await p.mouse.wheel(0, 5000); await expect.poll(() => list.evaluate((e) => Math.round(e.scrollTop + e.clientHeight - e.scrollHeight))).toBeGreaterThanOrEqual(-1); expect(await list.evaluate((e) => e.scrollTop)).toBeGreaterThan(100); await expect(list.getByRole('button').last()).toBeInViewport();
  await list.getByRole('button', { name: /M3 GTR/ }).click(); await expect(p.getByRole('heading', { name: 'BMW M3 GTR (E46)' })).toBeVisible();
  const paint = (): Promise<{ maps: number; color: string } | null> => p.evaluate(() => { let r: any = null; window.__apex.game.showroom.scene.traverse((o: any) => { const m = o.material; if (m?.userData?.role === 'paint' && m.userData.livery) r = { maps: m.map ? 1 : 0, color: m.color.getHexString() }; }); return r; });
  await expect.poll(paint, { timeout: 15_000 }).toEqual({ maps: 1, color: 'c3c7cb' });
});
test('garaje: el botón de comprar se ve, explica lo que falta y compra con un clic', async ({ game: p }) => {
  await p.getByRole('button', { name: /^Garaje/ }).click(); await p.locator('.car-list').getByRole('button', { name: /Sport Evolution/ }).click(); const buy = p.getByRole('button', { name: /^Comprar por/ });
  await expect(buy).toBeInViewport({ ratio: 1 }); await expect(p.getByText(/^Te faltan 10,000\sCR/)).toBeVisible(); await expect(buy).toHaveAttribute('aria-disabled', 'true');
  await p.evaluate(() => { const g = window.__apex.game; g.profile.credits = 20_000; g.publish(); }); await expect(buy).not.toHaveAttribute('aria-disabled', 'true'); const b = (await buy.boundingBox())!; await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect.poll(() => p.evaluate(() => { const q = window.__apex.ui.getState().profile; return [q.vehicle, q.owned.includes('bmw-m3-e30'), q.credits]; })).toEqual(['bmw-m3-e30', true, 4000]);
});
