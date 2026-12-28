import { expect, roam, screen, test } from './fixture';
test('carrera: las barreras guía se ven, frenan al jugador y desaparecen al salir', async ({ game: p }) => {
  await roam(p); await p.evaluate(() => window.__apex.game.startEvent('primer-pulso')); await p.waitForFunction(() => window.__apex.game.race, null, { timeout: 30_000 }); await screen(p, 'driving');
  const r = await p.evaluate(async () => {
    const g = window.__apex.game, G = g.race.gates, wait = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((f) => requestAnimationFrame(f)); }; g.race.count = 0; await wait(10);
    const q = G.plan.filter((x: { visits: { at: number }[] }) => x.visits[0]!.at > 12)[2], n = g.net.nodes[q.node], dx = q.x - n.x, dz = q.z - n.z, l = Math.hypot(dx, dz); g.race.index = q.visits[0].at - 2; g.player.body.teleport(q.x - (dx / l) * 14, q.y + 0.1, q.z - (dz / l) * 14, Math.atan2(dx, dz), 24); await wait(80);
    const b = g.player.body.pos, past = ((b.x - q.x) * dx + (b.z - q.z) * dz) / l; return { closed: G.closed, shown: G.group.children.filter((m: { visible: boolean }) => m.visible).length, past };
  });
  expect(r.closed).toBeGreaterThan(10); expect(r.shown).toBeGreaterThan(0); expect(r.past).toBeLessThan(0);
  await p.evaluate(() => window.__apex.game.abandonEvent()); expect(await p.evaluate(() => window.__apex.game.race)).toBeNull();
});
