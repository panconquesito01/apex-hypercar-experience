import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { buildWorld } from '../../src/world/generation/build';
import { validateWorld } from '../../src/world/generation/validate';
import { RoadNetwork } from '../../src/world/roads/RoadNetwork';
import { packTerrain } from '../../src/world/terrainCodec';
import { ROADS } from '../../src/world/types';
import { bootMap } from '../boot/map';
const root = path.resolve(import.meta.dirname, '../..'), out = path.join(root, 'public/assets/world'), rep = path.join(root, 'reports/tests');
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(rep, { recursive: true });
const t0 = performance.now(), log = (s: string): void => console.log(`[${((performance.now() - t0) / 1000).toFixed(1)}s] ${s}`);
const { world, heights } = buildWorld(2047, log);
const q = Uint16Array.from(heights, (h) => Math.max(0, Math.min(65535, Math.round((h - world.heightBase) / world.heightScale))));
fs.writeFileSync(path.join(out, 'terrain.bin'), packTerrain(q, world.cols)); fs.writeFileSync(path.join(out, 'world.json'), JSON.stringify(world));
fs.writeFileSync(path.join(root, 'src/ui/boot/map.json'), `${JSON.stringify(bootMap(world), null, 1)}\n`); // mapa de la pantalla de arranque
const net = new RoadNetwork(world, Float32Array.from(q, (v) => v * world.heightScale + world.heightBase)), issues = validateWorld(net);
const km: Record<string, number> = {}; for (const e of world.edges) km[e.cls] = (km[e.cls] ?? 0) + e.length / 1000;
fs.writeFileSync(path.join(rep, 'world-validation.json'), JSON.stringify({ generatedAt: new Date().toISOString(), seed: world.seed, km, tunnels: world.edges.flatMap((e) => e.tunnels.map((t) => [e.name, ...t])), lots: world.lots.length, issues }, null, 1));
// Mapa de control para inspección visual.
const { cols, rows } = world, px = Buffer.alloc(cols * rows * 3);
for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = j * cols + i, h = heights[k]!, g = (heights[Math.min(k + 1, heights.length - 1)]! - h) * 14 + (heights[Math.min(k + cols, heights.length - 1)]! - h) * 14, c = h < 0 ? [28, 60, 92] : [70 + h * 0.4 - g, 92 + h * 0.3 - g, 66 + h * 0.35 - g]; for (let a = 0; a < 3; a++) px[k * 3 + a] = Math.max(0, Math.min(255, c[a]!)); }
const col = { highway: '#ffb020', avenue: '#fff', street: '#cfd6dc', ramp: '#ff5030', mountain: '#7df0a0', coastal: '#8fe3ff', alley: '#999' };
const X = (x: number): string => ((x - world.minX) / world.cell).toFixed(1), Z = (z: number): string => ((z - world.minZ) / world.cell).toFixed(1);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols}" height="${rows}">${world.lots.map((l) => `<rect x="${-l.w / 8}" y="${-l.d / 8}" width="${l.w / 4}" height="${l.d / 4}" transform="translate(${X(l.x)},${Z(l.z)}) rotate(${(-l.a * 180) / Math.PI})" fill="${l.kind === 'tower' ? '#c060ff' : l.kind === 'house' ? '#e0a070' : l.kind === 'parking' ? '#555' : '#8890a0'}"/>`).join('')}${world.nodes.map((n) => `<polygon points="${n.poly.map((v, i) => (i % 2 ? Z(v) : X(v))).join(' ')}" fill="#f0f0f0"/>`).join('')}${[...world.edges].sort((a, b) => Number(a.elevated) - Number(b.elevated)).map((e) => `<polyline fill="none" stroke="${col[e.cls]}" stroke-opacity=".85" stroke-width="${ROADS[e.cls].half / 2}" points="${Array.from({ length: e.pts.length / 4 }, (_, k) => `${X(e.pts[k * 4]!)},${Z(e.pts[k * 4 + 2]!)}`).join(' ')}"/>${e.tunnels.map((t) => { const k0 = Math.round(t[0] / e.step), k1 = Math.round(t[1] / e.step); return `<polyline fill="none" stroke="#000" stroke-width="4" points="${Array.from({ length: k1 - k0 + 1 }, (_, k) => `${X(e.pts[(k0 + k) * 4]!)},${Z(e.pts[(k0 + k) * 4 + 2]!)}`).join(' ')}"/>`; }).join('')}`).join('')}</svg>`;
await sharp(px, { raw: { width: cols, height: rows, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(path.join(root, 'reports/screenshots/world-map.png'));
const errs = issues.filter((i) => i.severity === 'error'); log(`km ${JSON.stringify(km)} | túneles ${world.edges.reduce((a, e) => a + e.tunnels.length, 0)}`);
for (const i of issues.slice(0, 60)) console.log(`${i.severity} [${i.check}] ${i.detail}`);
log(`${errs.length} errores, ${issues.length - errs.length} avisos`); process.exitCode = errs.length ? 1 : 0;
