import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newVine, ROW, SPAN, wineZone } from '@/world/generation/vineyards';
import { ChunkBuilder } from '@/world/streaming/buildChunk';
import { CHUNK } from '@/world/types';
import { bootMap } from '../../tools/boot/map';
import { bootMarkup } from '../../tools/boot/plugin';
import { loadNet } from './helpers';

const net = loadNet(), w = net.world, b = new ChunkBuilder(net);
const sectors: [number, number][] = []; for (let z = 0; z * CHUNK + w.minZ < -2900; z++) for (let x = 0; x < ((w.cols - 1) * w.cell) / CHUNK; x++) if (wineZone(w.minX + (x + 0.5) * CHUNK, w.minZ + (z + 0.5) * CHUNK) > 0) sectors.push([x, z]);
describe('viñedos', () => {
  const vines = sectors.map(([x, z]) => b.near(x, z).props['vine']?.matrix ?? new Float32Array(0));
  it('hay miles de cepas, ninguna sobre una calle, una casa o en el aire', () => {
    let n = 0, worst = 0; for (const m of vines) for (let i = 0; i < m.length; i += 16) { n++; const x = m[i + 12]!, z = m[i + 14]!; expect(net.clearance(x, z)).toBeGreaterThan(3.5); expect(net.slabAt(x, z, 0.5)).toBeNaN();
      for (const e of [-1, 0, 1]) { const px = x + (m[i + 8]! * e * SPAN) / 2, pz = z + (m[i + 10]! * e * SPAN) / 2, y = m[i + 13]! + (m[i + 9]! * e * SPAN) / 2; worst = Math.max(worst, Math.abs(y - net.terrainHeight(px, pz))); } }
    expect(n).toBeGreaterThan(20000); expect(worst).toBeLessThan(0.75);
    for (const l of w.lots) if (wineZone(l.x, l.z) > 0) { const c = Math.cos(l.a), s = Math.sin(l.a); for (const m of vines) for (let i = 0; i < m.length; i += 16) { const dx = m[i + 12]! - l.x, dz = m[i + 14]! - l.z; if (Math.abs(dx) + Math.abs(dz) < 60) expect(Math.abs(dx * c - dz * s) < l.w / 2 && Math.abs(dx * s + dz * c) < l.d / 2).toBe(false); } }
  }, 60000);
  it('las hileras guardan su distancia y no se repiten entre sectores', () => {
    const o = newVine(), seen = new Set<string>(); for (const m of vines) for (let i = 0; i < m.length; i += 16) { b.vines.at(m[i + 12]!, m[i + 14]!, o); expect(Math.abs(o.u / ROW - Math.round(o.u / ROW))).toBeLessThan(0.02); const k = `${m[i + 12]!.toFixed(1)}|${m[i + 14]!.toFixed(1)}`; expect(seen.has(k)).toBe(false); seen.add(k); }
  }, 60000);
  it('hay dos bodegas junto a la Vuelta de los Viñedos', () => { const l = w.lots.filter((q) => q.kind === 'winery'); expect(l).toHaveLength(2); for (const q of l) expect(wineZone(q.x, q.z)).toBeGreaterThan(0.5); });
});
describe('pantalla de arranque', () => {
  const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1');
  it('su mapa corresponde al mundo publicado', () => { expect(JSON.parse(readFileSync('src/ui/boot/map.json', 'utf8'))).toEqual(bootMap(w)); });
  it('va completa dentro del HTML, sin pedir nada a la red y con poco peso', () => { const h = bootMarkup(decodeURIComponent(root)); expect(h).not.toMatch(/%[A-Z]+%/); expect(h.replace(/url\(data:font[^)]*\)/, '')).not.toMatch(/url\(|https?:|<script/); expect(h.length).toBeLessThan(60000); });
});
