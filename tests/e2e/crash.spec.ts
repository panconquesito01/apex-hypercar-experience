import { expect, roam, test } from './fixture';
test('choques: un poste cede y frena, un muro abolla y R repara', async ({ game: p }) => {
  await roam(p); await p.waitForFunction(() => window.__apex.game.streamer.idle, null, { timeout: 20_000 });
  const start = await p.evaluate(() => { const g = window.__apex.game, b = g.player.body, s = g.streamer.pools.get('lamp').slot(g.streamer.sectorAt(b.pos.x, b.pos.z).key), h = b.heading, x = s.matrix[12], z = s.matrix[14]; g.traffic.density = 0; g.traffic.clear(); b.teleport(x - Math.sin(h) * 10, b.pos.y + 0.2, z - Math.cos(h) * 10, h, 22); return { n: g.knock.count, x, y: b.pos.y, z, h }; }); expect(start.n).toBe(0);
  await expect.poll(() => p.evaluate(() => window.__apex.game.knock.count), { timeout: 5000 }).toBeGreaterThan(0); expect(await p.evaluate(() => window.__apex.game.player.visual.dents.total)).toBeGreaterThan(0);
  const crash = await p.evaluate(async (o) => { const g = window.__apex.game, b = g.player.body; g.player.visual.dents.clear(); let peak = 0; b.teleport(o.x, o.y + 0.1, o.z, o.h + 1.3, 28); /* punto fijo: no depende de dónde quedó tras el poste */ for (let i = 0; i < 90; i++) { await new Promise((r) => requestAnimationFrame(r)); peak = Math.max(peak, b.shock); } return { peak, dents: g.player.visual.dents.total }; }, start); expect(crash.peak).toBeGreaterThan(0.5); expect(crash.dents).toBeGreaterThan(0.1);
  await p.keyboard.press('r'); await expect.poll(() => p.evaluate(() => window.__apex.game.player.visual.dents.total)).toBe(0);
});
