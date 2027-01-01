import { readFileSync } from 'node:fs';
import { test as raw, type Page } from '@playwright/test';
import { expect, ready, roam, screen, stage, test } from './fixture';
/* eslint-disable @typescript-eslint/no-explicit-any */
/** Partida escrita por la versión publicada antes de «Road to the Crown» (commit 30b163f), no armada a mano. */
const OLD = JSON.parse(readFileSync('tests/fixtures/partida-v5.json', 'utf8')) as any;
const plant = async (p: Page, main: unknown, backup?: unknown): Promise<void> => { await p.goto('/manifest.webmanifest'); await p.evaluate(([m, b]) => new Promise<void>((ok, no) => { const o = indexedDB.open('apex-hypercar', 1); o.onupgradeneeded = () => o.result.createObjectStore('saves'); o.onerror = () => no(o.error!); o.onsuccess = () => { const t = o.result.transaction('saves', 'readwrite'), s = t.objectStore('saves'); s.put(m, 'main'); if (b) s.put(b, 'backup'); t.oncomplete = () => { o.result.close(); ok(); }; }; }), [main, backup] as const); };
const stored = (p: Page, k: string): Promise<any> => p.evaluate((q) => new Promise((ok) => { const o = indexedDB.open('apex-hypercar', 1); o.onsuccess = () => { const r = o.result.transaction('saves').objectStore('saves').get(q); r.onsuccess = () => { o.result.close(); ok(r.result); }; }; }), k);
const open = async (p: Page): Promise<any> => { await p.goto('/?apexdebug'); await screen(p, 'menu'); return p.evaluate(() => JSON.parse(JSON.stringify(window.__apex.game.profile))); };
raw('una partida de la versión anterior abre con todo lo suyo, guarda el original y no cambia al volver a abrir', async ({ page: p }) => {
  await plant(p, OLD); const a = await open(p), o = OLD.profile; expect(a.version).toBe(6); expect(a.credits).toBe(o.credits); expect(a.reputation).toBe(o.reputation); expect(a.owned).toEqual(o.owned); expect(a.vehicle).toBe(o.vehicle); expect(a.completed['primer-pulso']).toMatchObject(o.completed['primer-pulso']); expect(a.stats.wins).toBe(17);
  expect(a.builds['honda-s2000']).toMatchObject({ paint: '#1f6f5c', finish: 'matte', upgrades: { ecu: 3, intake: 3, exhaust: 3, tires: 2, turbo: 0 } }); expect(a.builds['agera-rs'].upgrades).toMatchObject({ ecu: 2, nitro: 2 }); expect(a.career).toMatchObject({ stage: 12, started: true }); expect(await p.evaluate(() => window.__apex.ui.getState().settings.gameplay.units)).toBe('mph'); expect(await stored(p, 'previa-v5')).toEqual(OLD);
  await p.evaluate(() => window.__apex.game.save()); const b = await open(p); expect({ ...b, career: { ...b.career, seen: [] } }).toEqual({ ...a, career: { ...a.career, seen: [] } }); expect(await stored(p, 'previa-v5')).toEqual(OLD);
});
raw('si la partida principal está dañada se recupera la copia', async ({ page: p }) => {
  await plant(p, { ...OLD, profile: { ...OLD.profile, credits: 1 } }, OLD); const a = await open(p); expect(a.credits).toBe(OLD.profile.credits);
});
test('mapa: ver una prueba, trazar su ruta y guardar un marcador que sobrevive', async ({ game: p }) => {
  await roam(p); await p.keyboard.press('Escape'); await screen(p, 'paused'); await p.getByRole('button', { name: 'Mapa', exact: true }).click(); await p.evaluate(() => { const g = window.__apex.game; g.setWaypoint(1500, 900); }); expect(await p.evaluate(() => window.__apex.game.routeOf('primer-pulso').length)).toBeGreaterThan(50); expect(await p.evaluate(() => window.__apex.game.keepPlace(1500, 900, 'Mirador'))).toBe(true); await p.evaluate(() => window.__apex.game.save());
  await p.reload(); await screen(p, 'menu'); expect(await p.evaluate(() => window.__apex.game.profile.places)).toEqual([{ x: 1500, z: 900, name: 'Mirador' }]);
});
test('campaña: vencer al 15 abre la etapa 14 y se conserva al recargar', async ({ game: p }) => {
  await stage(p, 15); await ready(p, 15); await p.evaluate(() => { const g = window.__apex.game; g.police.enabled = false; g.startEvent('reto-lince'); }); await screen(p, 'driving'); await p.evaluate(() => { window.__apex.game.race.end({ position: 1, racers: 2, time: 70, score: 0, medal: 3, won: true, topSpeed: 60 }); return window.__apex.fast(8); }); await screen(p, 'results'); expect(await p.evaluate(() => window.__apex.game.profile.career.stage)).toBe(14); await p.evaluate(() => window.__apex.game.save()); await p.reload(); await screen(p, 'menu'); expect(await p.evaluate(() => [window.__apex.game.profile.career.stage, window.__apex.game.profile.defeatedRivals])).toEqual([14, ['lince']]);
});
