import { expect, roam, screen, test } from './fixture';
test('carrera: el muro guía cierra la curva, frena al jugador y desaparece al salir', async ({ game: p }) => {
  await roam(p); await p.evaluate(() => window.__apex.game.startEvent('primer-pulso')); await p.waitForFunction(() => window.__apex.game.race, null, { timeout: 30_000 }); await screen(p, 'driving');
  const r = await p.evaluate(async () => {
    const g = window.__apex.game, G = g.race.gates, P = g.race.path, wait = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((f) => requestAnimationFrame(f)); }; g.race.count = 0; await wait(10);
    const bend = (a: number): number => Math.abs(P.tx[a - 6] * P.tz[a + 6] - P.tz[a - 6] * P.tx[a + 6]), at = G.plan.filter((w: { side: number; at: number }) => w.side && w.at > 14 && w.at < P.n - 12).map((w: { at: number }) => w.at).sort((a: number, b: number) => bend(b) - bend(a))[0], i = at - 6; g.race.index = i; g.player.body.teleport(P.x[i], P.y[i] + 0.1, P.z[i], Math.atan2(P.tx[i], P.tz[i]), 26); await wait(5);
    const closed = G.closed, shown = G.group.children.filter((m: { visible: boolean }) => m.visible).length; let far = 0; for (let k = 0; k < 150; k++) { await wait(1); const b = g.player.body.pos; let d = 1e9; for (let q = i - 4; q < at + 14; q++) d = Math.min(d, Math.hypot(b.x - P.x[q], b.z - P.z[q])); far = Math.max(far, d); } return { bend: bend(at), closed, shown, far };
  });
  expect(r.bend).toBeGreaterThan(0.8); expect(r.closed).toBeGreaterThan(0); expect(r.shown).toBeGreaterThan(0); expect(r.far).toBeLessThan(18); // recto y sin girar: el muro no lo deja salir de la esquina
  await p.evaluate(() => window.__apex.game.abandonEvent()); expect(await p.evaluate(() => window.__apex.game.race)).toBeNull();
});
