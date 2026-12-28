import { expect, test } from './fixture';
test('ajustes: se mueven, llegan al auto, sobreviven a recargar y el motor de cada auto suena', async ({ game: p }) => {
  await p.getByRole('button', { name: /^Garaje/ }).click(); await p.getByRole('tab', { name: 'Ficha' }).click(); await expect(p.getByText('Doble compresor', { exact: false }).first()).toBeVisible(); await p.waitForTimeout(1500); await p.screenshot({ path: 'reports/visual/garaje-ficha.png' });
  await p.getByRole('tab', { name: 'Ajustes' }).click(); const s = p.getByRole('slider', { name: 'Derrape' }); await s.focus(); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight'); await expect(s).toHaveAttribute('aria-valuetext', 'Amplio 50 %'); await p.screenshot({ path: 'reports/visual/garaje-ajustes.png' });
  const drift = (): Promise<number> => p.evaluate(() => window.__apex.game.profile.builds.ccx.setup.drift as number); expect(await drift()).toBeCloseTo(0.5);
  // El motor arranca y sigue sonando al pasar de un auto a otro.
  await p.getByRole('button', { name: 'Encender motor' }).click(); await p.waitForTimeout(500);
  const heard = await p.evaluate(async () => { const g = window.__apex.game, a = g.audio.g, an = a.ctx.createAnalyser(); a.bus.engine.connect(an); const buf = new Float32Array(an.fftSize), out: number[] = []; for (const id of ['ccx', 'bmw-m3-e30', 'bugatti-chiron']) { g.selectVehicle(id); await new Promise((r) => setTimeout(r, 1200)); an.getFloatTimeDomainData(buf); out.push(Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length)); } return { out, state: a.ctx.state as string, worklet: !!a.player.node }; });
  console.log(heard); expect(heard.state).toBe('running'); expect(heard.worklet).toBe(true); for (const v of heard.out) expect(v).toBeGreaterThan(0.001);
  await p.reload(); await p.waitForFunction(() => window.__apex?.game?.profile); expect(await drift()).toBeCloseTo(0.5);
});
