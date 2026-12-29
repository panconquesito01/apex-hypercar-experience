import { existsSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import type { Page } from '@playwright/test';
import { expect, roam, test } from '../e2e/fixture';
const OUT = 'reports/screenshots/game', BASE = 'tests/visual/baseline', DIFF = 'reports/visual-regression'; for (const d of [OUT, BASE, DIFF]) mkdirSync(d, { recursive: true });
/** Guarda la captura, descarta imágenes negras o planas y la compara con la referencia aprobada (UPDATE_BASELINE=1 la renueva). */
async function shoot(p: Page, name: string, tol = 0.09): Promise<void> {
  const png = await p.screenshot(), img = sharp(png); await img.clone().jpeg({ quality: 88 }).toFile(`${OUT}/${name}.jpg`); const st = await img.clone().greyscale().stats(), c = st.channels[0]!; expect(c.mean, `${name} oscuro`).toBeGreaterThan(5); expect(c.mean, `${name} quemado`).toBeLessThan(215); expect(c.stdev, `${name} plano`).toBeGreaterThan(9);
  const small = await img.clone().resize(320, 180).removeAlpha().blur(1.2).raw().toBuffer(), ref = `${BASE}/${name}.png`; if (!existsSync(ref) || process.env.UPDATE_BASELINE) { await sharp(small, { raw: { width: 320, height: 180, channels: 3 } }).png().toFile(ref); return; }
  const b = await sharp(ref).removeAlpha().raw().toBuffer(); let s = 0; const d = Buffer.alloc(small.length); for (let i = 0; i < small.length; i++) { const e = Math.abs(small[i]! - b[i]!); s += e; d[i] = Math.min(255, e * 4); } const k = s / small.length / 255; if (k > tol) await sharp(d, { raw: { width: 320, height: 180, channels: 3 } }).png().toFile(`${DIFF}/${name}.png`); expect(k, `${name} difiere de la referencia`).toBeLessThan(tol);
}
const CARS = ['ccx', 'agera-rs', 'one-1', 'regera', 'cc850', 'gemera', 'jesko-attack', 'jesko-absolut'];
test('menú, garaje y los Koenigsegg por dentro y por fuera', async ({ game: p }) => {
  test.setTimeout(180_000); // 26 capturas: con el equipo ocupado rozaba los 90 s
  await p.evaluate(() => { window.__apex.game.showroom.focus = 'orbit'; }); await p.waitForTimeout(1500); await shoot(p, 'menu'); await p.evaluate(() => window.__apex.game.enterGarage()); await p.waitForTimeout(1200); await shoot(p, 'garaje');
  await p.evaluate(() => { document.getElementById('ui')!.style.visibility = 'hidden'; }); for (const id of CARS) { await p.evaluate((q) => window.__apex.game.selectVehicle(q), id); await p.waitForFunction((q) => window.__apex.game.showId === q && !window.__apex.ui.getState().vehicleLoading, id); for (const [f, n] of [['front', 'frente'], ['rear', 'trasera'], ['interior', 'interior']] as const) { await p.evaluate((q) => window.__apex.game.garageFocus(q), f); await p.waitForTimeout(1500); await shoot(p, `${id}-${n}`, 0.07); } }
});
for (const [brand, count] of [['BMW', 11], ['Bugatti', 9], ['Ferrari', 11], ['Lamborghini', 13], ['McLaren', 9], ['Nissan', 9], ['Pagani', 7], ['Porsche', 7], ['Toyota', 7]] as const) test(`autos ${brand}`, async ({ game: p }) => {
  test.setTimeout(120_000); await p.evaluate(() => { window.__apex.game.enterGarage(); document.getElementById('ui')!.style.visibility = 'hidden'; }); const ids = await p.evaluate((b) => window.__apex.ui.getState().vehicles.filter((v: { brand: string }) => v.brand === b).map((v: { id: string }) => v.id), brand) as string[]; expect(ids).toHaveLength(count);
  for (const id of ids) { await p.evaluate((q) => window.__apex.game.selectVehicle(q), id); await p.waitForFunction((q) => window.__apex.game.showId === q && !window.__apex.ui.getState().vehicleLoading, id); await p.evaluate(() => window.__apex.game.garageFocus('front')); await p.waitForTimeout(1500); await shoot(p, `${id}-frente`, 0.07); }
});
test('mundo: hora, clima y lugares', async ({ game: p }) => {
  await roam(p); await p.evaluate(() => { const g = window.__apex.game; g.settings.gameplay.timeFlow = false; g.weather.auto = false; g.traffic.density = 0; g.traffic.clear(); document.getElementById('ui')!.style.visibility = 'hidden'; });
  const at = async (name: string, road: string, s: number, hour: number, weather: string, sp = 0): Promise<void> => { await p.evaluate(async ([road, s, hour, weather, sp]) => { const a = window.__apex, g = a.game; g.weather.set(weather, true); g.setTime(hour); a.road(g.net.edges.filter((e: { name: string }) => e.name === road).sort((x: { length: number }, y: { length: number }) => y.length - x.length)[0].id, s, 1, sp); }, [road, s, hour, weather, sp] as const); await p.waitForFunction(() => window.__apex.game.streamer.idle, null, { timeout: 20_000 }); await p.waitForTimeout(1600); await shoot(p, name, 0.12); };
  await p.waitForTimeout(500); await shoot(p, 'conduccion-inicio', 0.12); await at('autopista-dia', 'Ruta 9 Panorámica', 900, 12, 'clear'); await at('montana-atardecer', 'Paso del Cóndor', 900, 17.6, 'clear'); await at('garganta-niebla', 'Garganta del Eco', 700, 9, 'fog'); await at('colinas-noche', 'Loma Alta', 200, 22, 'clear'); await at('imprenta-lluvia', 'Calle Imprenta', 150, 20, 'rain');
  await p.evaluate(() => { const g = window.__apex.game, e = g.net.edges.find((x: { tunnels: number[][] }) => x.tunnels.length); window.__apex.road(e.id, (e.tunnels[0][0] + e.tunnels[0][1]) / 2); }); await p.waitForTimeout(2500); await shoot(p, 'tunel', 0.12);
});
test('carrera y persecución', async ({ game: p }) => {
  await p.evaluate(() => window.__apex.game.startEvent('primer-pulso')); await p.waitForFunction(() => window.__apex.ui.getState().screen === 'driving'); await p.waitForTimeout(800); await shoot(p, 'carrera-parrilla', 0.12); await p.evaluate(() => { const a = window.__apex, g = a.game; a.game.abandonEvent(); g.setTime(21); g.police.start(4, g.player.pos.x, g.player.pos.z); return a.fast(14, () => g.police.units.some((u: { pos: { x: number; z: number } }) => Math.hypot(u.pos.x - g.player.pos.x, u.pos.z - g.player.pos.z) < 12)); }); await p.waitForTimeout(500); await shoot(p, 'persecucion', 0.25);
});
