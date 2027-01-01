import { expect, test } from './fixture';
/* eslint-disable @typescript-eslint/no-explicit-any */
test('garaje: la lista se desplaza con la rueda y el M3 GTR conserva su librea al pintarlo', async ({ game: p }) => {
  await p.getByRole('button', { name: /^Garaje/ }).click(); await p.getByRole('tab', { name: 'Concesionario' }).click(); const list = p.locator('.car-list'); await expect(list.getByRole('button')).toHaveCount(163);
  const h = p.viewportSize()!.height; expect(await p.locator('.gx-side > .btn-back').evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(h);
  const roll = p.locator('.gx-scroll .car-list'); await roll.hover(); await p.mouse.wheel(0, 40000); await expect.poll(() => roll.evaluate((e) => Math.round(e.scrollTop + e.clientHeight - e.scrollHeight))).toBeGreaterThanOrEqual(-1); expect(await roll.evaluate((e) => e.scrollTop)).toBeGreaterThan(100); await expect(list.getByRole('button').last()).toBeInViewport();
  await list.getByRole('button', { name: /M3 GTR \(E46\)/ }).click(); await expect(p.getByRole('heading', { name: 'BMW M3 GTR (E46)' })).toBeVisible();
  const paint = (): Promise<{ maps: number; color: string } | null> => p.evaluate(() => { let r: any = null; window.__apex.game.showroom.scene.traverse((o: any) => { const m = o.material; if (m?.userData?.role === 'paint' && m.userData.livery) r = { maps: m.map ? 1 : 0, color: m.color.getHexString() }; }); return r; });
  await expect.poll(paint, { timeout: 15_000 }).toEqual({ maps: 1, color: 'c3c7cb' });
});
test('garaje: el botón de comprar se ve, explica lo que falta y compra tras confirmar', async ({ game: p }) => {
  await p.getByRole('button', { name: /^Garaje/ }).click(); await p.getByRole('tab', { name: 'Concesionario' }).click(); await p.locator('.car-list').getByRole('button', { name: /Sport Evolution/ }).click(); const buy = p.getByRole('button', { name: /^Comprar por/ });
  await expect(buy).toBeInViewport({ ratio: 1 }); await expect(p.getByText(/^Te faltan 10,500\sCR/)).toBeVisible(); await expect(buy).toHaveAttribute('aria-disabled', 'true');
  await p.evaluate(() => { const g = window.__apex.game; g.profile.credits = 20_000; g.publish(); }); await expect(buy).not.toHaveAttribute('aria-disabled', 'true'); await buy.click(); const ask = p.getByRole('alertdialog'); await expect(ask).toContainText('te quedarán'); await ask.getByRole('button', { name: 'Comprar', exact: true }).click();
  await expect.poll(() => p.evaluate(() => { const q = window.__apex.ui.getState().profile; return [q.vehicle, q.owned.includes('bmw-m3-e30'), q.credits]; })).toEqual(['bmw-m3-e30', true, 6000]);
});
test('garaje: cambiar de auto no congela el juego y el modelo queda guardado en el navegador', async ({ game: p }) => {
  await p.getByRole('button', { name: /^Garaje/ }).click(); await p.waitForFunction(() => window.__apex.game.warm === 'done', null, { timeout: 30_000 }); await p.waitForTimeout(500); // la preparación de fondo termina
  const go = (id: string): Promise<{ seen: number; worst: number; fresh: string[] }> => p.evaluate((id) => new Promise((ok) => { const g = window.__apex.game, P = (): any[] => g.engine.renderer.info.programs, had = new Set(P().map((q) => q.cacheKey)), t0 = performance.now(); let last = t0, worst = 0, seen = 0; g.selectVehicle(id); const f = (): void => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; if (!seen && g.show?.id === id) seen = t - t0; if ((seen && t - t0 > seen + 250) || t - t0 > 15000) ok({ seen, worst, fresh: P().map((q) => q.cacheKey as string).filter((k) => !had.has(k) && !k.startsWith('depth')) }); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), id);
  for (const id of ['bugatti-divo', 'jesko-attack', 'gemera', 'lamborghini-miura', 'bmw-i8', 'bmw-m3-gtr']) { const r = await go(id); expect(r.fresh, `${id} compila materiales propios`).toEqual([]); expect(r.seen, id).toBeGreaterThan(0); expect(r.seen, id).toBeLessThan(1500); expect(r.worst, id).toBeLessThan(400); }
  const saved = (): Promise<string[]> => p.evaluate(async () => (await (await caches.open('apex-autos')).keys()).map((k) => k.url)); expect((await saved()).some((u) => /bugatti-divo\/lod0\.glb\?v=[0-9a-f]{12}$/.test(u))).toBe(true);
  // Al volver a entrar, el auto sale del almacén: ni un byte de la red. Lo que ya no corresponde a esta versión se borra.
  await p.evaluate(async () => { const c = await caches.open('apex-autos'); await c.put('/assets/vehicles/ccx/lod0.glb?v=vieja', new Response('x')); }); await p.reload(); await p.waitForFunction(() => window.__apex?.ui.getState().screen === 'menu', null, { timeout: 30_000 }); await expect.poll(async () => (await saved()).some((u) => u.endsWith('v=vieja'))).toBe(false);
  const net: string[] = []; p.on('request', (r) => { if (r.url().includes('.glb')) net.push(r.url()); }); await p.getByRole('button', { name: /^Garaje/ }).click(); expect((await go('bugatti-divo')).seen).toBeGreaterThan(0); expect(net.filter((u) => u.includes('bugatti-divo'))).toEqual([]);
});
test('garaje: recorrer los 163 autos no compila materiales nuevos ni acumula memoria', async ({ game: p }) => {
  test.setTimeout(240_000); await p.getByRole('button', { name: /^Garaje/ }).click(); await p.waitForFunction(() => window.__apex.game.warm === 'done', null, { timeout: 30_000 }); await p.waitForTimeout(500); // la preparación de fondo termina
  const r = await p.evaluate(async () => {
    const a = window.__apex, g = a.game, info = g.engine.renderer.info, keys = (): string[] => info.programs.map((q: any) => q.cacheKey as string), frame = (): Promise<void> => new Promise((ok) => requestAnimationFrame(() => ok())), ids = a.ui.getState().vehicles.map((v: any) => v.id) as string[], fresh: string[] = [], fail: string[] = [], tex: number[] = [], geo: number[] = [], mb: number[] = [];
    for (const id of ids) { const had = new Set(keys()), t = performance.now(); g.selectVehicle(id); while (g.show?.id !== id || a.ui.getState().vehicleLoading) { await frame(); if (performance.now() - t > 15000) { fail.push(id); break; } } for (let i = 0; i < 4; i++) await frame(); if (keys().some((k) => !had.has(k) && !k.startsWith('depth'))) fresh.push(id); tex.push(info.memory.textures); geo.push(info.memory.geometries); mb.push(Math.round(g.lib.residentBytes / 1048576)); }
    return { ids: ids.length, fresh, fail, tex, geo, mb };
  });
  console.log(`texturas ${r.tex[10]}→${r.tex.at(-1)} (máx ${Math.max(...r.tex)}), mallas ${r.geo[10]}→${r.geo.at(-1)} (máx ${Math.max(...r.geo)}), modelos residentes máx ${Math.max(...r.mb)} MB`);
  expect(r.ids).toBe(163); expect(r.fail).toEqual([]); expect(r.fresh, 'compilan materiales propios').toEqual([]);
  const avg = (l: number[]): number => l.reduce((x, y) => x + y, 0) / l.length; for (const l of [r.tex, r.geo]) expect(avg(l.slice(-20))).toBeLessThan(avg(l.slice(10, 30)) * 1.6);
});
