// node optimize-one.mjs <archivo.glb>  — original en solo lectura, derivados en public/assets/vehicles/<id>/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat, KHRMaterialsSpecular } from '@gltf-transform/extensions';
import { meshopt, prune, dedup, metalRough } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { OUT_DIR, slug } from '../shared/config.mjs';
import { PROFILES, LODS, roleOf as koenigseggRole } from './profiles.mjs';
import { BRANDS, brandRole } from './marcas.mjs';
import { byId, collectionRole } from './coleccion.mjs';
import { orientar } from './caras.mjs';

const file = process.argv[2], id = slug(file), C = byId.get(id), P = C ?? PROFILES[id] ?? { scale: 100 };
const brand = Object.values(BRANDS).includes(id), roleOf = C ? collectionRole : brand ? brandRole : koenigseggRole;
const dir = path.join(OUT_DIR, id), here = import.meta.dirname;
const src = fs.readFileSync(file);
const key = crypto.createHash('sha256').update(src).update(fs.readFileSync(path.join(here, 'optimize-one.mjs'))).update(fs.readFileSync(path.join(here, 'profiles.mjs'))).update(brand ? fs.readFileSync(path.join(here, 'marcas.mjs')) : '').update(C ? JSON.stringify(C, (_, v) => (v instanceof RegExp ? v.source : v)) + collectionRole + fs.readFileSync(path.join(here, 'caras.mjs')) : '').digest('hex');
const manPath = path.join(dir, 'manifest.json');
if (fs.existsSync(manPath) && JSON.parse(fs.readFileSync(manPath)).pipelineKey === key && LODS.every((l) => fs.existsSync(path.join(dir, `${l.id}.glb`)))) { console.log(`[cache] ${id}`); process.exit(0); }
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.readBinary(new Uint8Array(src));
if (C && doc.getRoot().listExtensionsUsed().some((e) => /Glossiness/.test(e.extensionName))) await doc.transform(metalRough());
const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];

// 1. Hornear transformaciones a mundo.
const prims = [];
scene.traverse((node) => {
  const mesh = node.getMesh(); if (!mesh) return;
  const m = node.getSkin() ? [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1] : node.getWorldMatrix();
  const det = m[0]*(m[5]*m[10]-m[6]*m[9]) - m[4]*(m[1]*m[10]-m[2]*m[9]) + m[8]*(m[1]*m[6]-m[2]*m[5]);
  let p = node.getName(), q = node.getParentNode(); while (q) { p = q.getName() + '/' + p; q = q.getParentNode(); }
  if (brand) p = p.replace(/Calliper (Front|Rear) [LR]_\d+/g, 'hueso'); // hueso que también sostiene la rueda
  for (const pr of mesh.listPrimitives()) {
    if (C && roleOf(pr.getMaterial()?.getName() ?? '', id) === 'drop') continue; // tarimas, sombras y brillos sueltos: que no cuenten para el tamaño
    const P0 = pr.getAttribute('POSITION'), N0 = pr.getAttribute('NORMAL'), bi = pr.getMaterial()?.getBaseColorTextureInfo(), U0 = (C && bi && pr.getAttribute(`TEXCOORD_${bi.getTexCoord()}`)) || pr.getAttribute('TEXCOORD_0'), n = P0.getCount();
    const tt = C ? bi?.getExtension('KHR_texture_transform') : null, T = tt ? { o: tt.getOffset(), s: tt.getScale(), c: Math.cos(tt.getRotation()), n: Math.sin(tt.getRotation()) } : null;
    const pos = new Float32Array(n*3), nor = new Float32Array(n*3), uv = new Float32Array(n*2), v = [0,0,0], t = [0,0];
    // Normales con la cofactora para soportar escala no uniforme.
    const c = [m[5]*m[10]-m[6]*m[9], m[6]*m[8]-m[4]*m[10], m[4]*m[9]-m[5]*m[8], m[2]*m[9]-m[1]*m[10], m[0]*m[10]-m[2]*m[8], m[1]*m[8]-m[0]*m[9], m[1]*m[6]-m[2]*m[5], m[2]*m[4]-m[0]*m[6], m[0]*m[5]-m[1]*m[4]];
    const sg = det < 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      P0.getElement(i, v); pos.set([m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]], i*3);
      if (N0) { N0.getElement(i, v); const x=sg*(c[0]*v[0]+c[1]*v[1]+c[2]*v[2]), y=sg*(c[3]*v[0]+c[4]*v[1]+c[5]*v[2]), z=sg*(c[6]*v[0]+c[7]*v[1]+c[8]*v[2]), l=Math.hypot(x,y,z)||1; nor.set([x/l,y/l,z/l], i*3); }
      if (U0) { U0.getElement(i, t); if (T) { const a = t[0]*T.s[0], d = t[1]*T.s[1]; t[0] = T.c*a + T.n*d + T.o[0]; t[1] = -T.n*a + T.c*d + T.o[1]; } uv.set(t, i*2); }
    }
    // Autos que en el archivo miran hacia un costado: se giran a +Z.
    if (C?.front) for (const a of [pos, nor]) for (let i = 0; i < a.length; i += 3) { const x = a[i], z = a[i+2]; if (C.front === '-z') { a[i] = -x; a[i+2] = -z; } else if (C.front === '+x') { a[i] = -z; a[i+2] = x; } else { a[i] = z; a[i+2] = -x; } }
    if (C?.roll) { const co = Math.cos(C.roll/57.29578), si = Math.sin(C.roll/57.29578); for (const a of [pos, nor]) for (let i = 0; i < a.length; i += 3) { const x = a[i], y = a[i+1]; a[i] = x*co - y*si; a[i+1] = x*si + y*co; } }
    const ix = pr.getIndices(); const idx = new Uint32Array(ix ? ix.getArray() : Array.from({ length: n }, (_, i) => i));
    if (det < 0) for (let i = 0; i < idx.length; i += 3) { const a = idx[i+1]; idx[i+1] = idx[i+2]; idx[i+2] = a; }
    prims.push({ path: p, mat: pr.getMaterial(), pos, nor, uv, idx });
  }
});

// 2. Escala y ruedas.
const lim = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
const grow = (b, p) => { for (let k = 0; k < 3; k++) { if (p[k] < b[k*2]) b[k*2] = p[k]; if (p[k] > b[k*2+1]) b[k*2+1] = p[k]; } };
for (const p of prims) for (let i = 0; i < p.pos.length; i += 3) grow(lim, [p.pos[i], p.pos[i+1], p.pos[i+2]]);
const rawLen = lim[5] - lim[4], scale = P.scale ?? (P.length ? P.length / rawLen : rawLen > 3.4 && rawLen < 5.6 ? 1 : 100);
for (const p of prims) for (let i = 0; i < p.pos.length; i++) p.pos[i] *= scale;
if (C) { for (const p of prims) p.mat ??= doc.createMaterial('sin-material'); console.log(`  ${id}: ${orientar(prims, rawLen*scale/4.4, C.smooth)}`); }
// Componentes conexas de una malla, soldando vértices que coinciden en posición.
const components = (p) => {
  const n = p.pos.length/3, par = new Int32Array(n).map((_, i) => i);
  const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const seen = new Map();
  for (let i = 0; i < n; i++) { const k = `${Math.round(p.pos[i*3]*5e3)},${Math.round(p.pos[i*3+1]*5e3)},${Math.round(p.pos[i*3+2]*5e3)}`; const o = seen.get(k); if (o === undefined) seen.set(k, i); else par[find(i)] = find(o); }
  for (let i = 0; i < p.idx.length; i += 3) { par[find(p.idx[i])] = find(p.idx[i+1]); par[find(p.idx[i+1])] = find(p.idx[i+2]); }
  const comps = new Map();
  for (let i = 0; i < p.idx.length; i += 3) { const c = find(p.idx[i]); let a = comps.get(c); if (!a) comps.set(c, (a = [])); a.push(i); }
  return comps;
};
const boxOf = (p, tris) => { const cb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (const t of tris) for (let k = 0; k < 3; k++) { const v = p.idx[t+k]*3; grow(cb, [p.pos[v], p.pos[v+1], p.pos[v+2]]); } return cb; };
const b = lim.map((x) => x * scale), midX = (b[0]+b[1])/2, midZ = (b[4]+b[5])/2;
const isCal = (p) => C ? collectionRole(p.mat.getName(), id) === 'caliper' : /calip|calliper/i.test(p.path) || /calip|calliper/i.test(p.mat?.getName() ?? '');
const isWheel = (p) => /(wheel|_rim_|tire|tyre|Ani_Disc)/i.test(p.path + '/' + (p.mat?.getName() ?? '')) && !/steering/i.test(p.path) && !isCal(p);
const KEYS = ['FL', 'FR', 'RL', 'RR'];
const quad = (x, z) => (z > midZ ? 0 : 2) + (x > midX ? 0 : 1); // +X izquierda, +Z frente
const wb = KEYS.map(() => [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]);
if (C) detectWheels();
else for (const p of prims) if (isWheel(p)) for (let i = 0; i < p.pos.length; i += 3) grow(wb[quad(p.pos[i], p.pos[i+2])], [p.pos[i], p.pos[i+1], p.pos[i+2]]);
/** Neumáticos: piezas redondas vistas de lado, apoyadas en el suelo y cerca de los costados. Si vienen giradas o con caída, se enderezan. */
function detectWheels() {
  const cand = [];
  for (const p of prims) { p.comps = [...components(p).values()].map((tris) => ({ tris, b: boxOf(p, tris) })); for (const c of p.comps) { const [x0, x1, y0, y1, z0, z1] = c.b, d = y1-y0; if (d > 0.52 && d < 0.86 && Math.abs((z1-z0)/d-1) < 0.13 && x1-x0 > 0.006 && x1-x0 < 0.7 && Math.abs((x0+x1)/2-midX) > 0.45) cand.push({ p, ...c, d }); } }
  const floor = cand.map((c) => c.b[2]).sort((a, c) => a-c)[0], rubber = new Set(['tire', 'wheel']);
  KEYS.forEach((key, q) => {
    const here = cand.filter((c) => quad((c.b[0]+c.b[1])/2, (c.b[4]+c.b[5])/2) === q), named = here.filter((c) => rubber.has(collectionRole(c.p.mat.getName(), id))), mine = named.length ? named : here.filter((c) => c.b[2] < floor+0.09), max = Math.max(...mine.map((c) => c.d)), tires = mine.filter((c) => c.d > max*0.965);
    if (!tires.length) { const near = prims.flatMap((p) => p.comps.map((c) => ({ m: p.mat.getName(), b: c.b }))).filter((c) => quad((c.b[0]+c.b[1])/2, (c.b[4]+c.b[5])/2) === q && c.b[3]-c.b[2] > 0.4 && c.b[3]-c.b[2] < 1 && Math.abs((c.b[5]-c.b[4])/(c.b[3]-c.b[2])-1) < 0.25).slice(0, 12); throw new Error(`${id}: no encuentro la rueda ${key} (suelo ${floor}) ${near.map((c) => `\n   ${c.m} ${c.b.map((x) => x.toFixed(2))}`)}`); }
    const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (const t of tires) { grow(box, [t.b[0], t.b[2], t.b[4]]); grow(box, [t.b[1], t.b[3], t.b[5]]); }
    const c0 = [(box[0]+box[1])/2, (box[2]+box[3])/2, (box[4]+box[5])/2], M = [[0,0,0],[0,0,0],[0,0,0]], mean = [0,0,0]; let cnt = 0;
    for (const t of tires) for (const i of t.tris) for (let k = 0; k < 3; k++) { const v = t.p.idx[i+k]*3; cnt++; for (let a = 0; a < 3; a++) mean[a] += t.p.pos[v+a]-c0[a]; }
    for (let a = 0; a < 3; a++) mean[a] /= cnt;
    for (const t of tires) for (const i of t.tris) for (let k = 0; k < 3; k++) { const v = t.p.idx[i+k]*3, e = [0,1,2].map((a) => t.p.pos[v+a]-c0[a]-mean[a]); for (let a = 0; a < 3; a++) for (let d = 0; d < 3; d++) M[a][d] += e[a]*e[d]/cnt; }
    const tr = M[0][0]+M[1][1]+M[2][2]; let ax = [1, 0.01, 0.01];
    for (let it = 0; it < 200; it++) { const y = ax.map((_, a) => tr*ax[a]-M[a][0]*ax[0]-M[a][1]*ax[1]-M[a][2]*ax[2]), l = Math.hypot(...y); ax = y.map((v) => v/l); }
    if (ax[0] < 0) ax = ax.map((v) => -v);
    const ang = Math.acos(Math.min(1, ax[0])); wb[q] = box;
    if (ang < 0.025) return;
    // Rotación mínima que lleva el eje real de la rueda a +X, aplicada a todo lo que está dentro del cilindro.
    const R = max/2, half = Math.max(0.1, (box[1]-box[0])/2 - Math.abs(Math.sin(ang))*R) + 0.05, u = [0, ax[2], -ax[1]], ul = Math.hypot(...u); u[1] /= ul; u[2] /= ul;
    const co = Math.cos(ang), si = Math.sin(ang), rot = (v) => { const d = u[1]*v[1]+u[2]*v[2], cr = [u[1]*v[2]-u[2]*v[1], u[2]*v[0], -u[1]*v[0]]; return [v[0]*co+cr[0]*si, v[1]*co+cr[1]*si+u[1]*d*(1-co), v[2]*co+cr[2]*si+u[2]*d*(1-co)]; };
    let moved = 0;
    for (const p of prims) { const done = new Set(); for (const c of p.comps) { if (c.b[1] < box[0]-0.1 || c.b[0] > box[1]+0.1 || c.b[5] < box[4]-0.1 || c.b[4] > box[5]+0.1) continue;
      let ok = true; const vs = new Set(); for (const i of c.tris) for (let k = 0; k < 3; k++) vs.add(p.idx[i+k]);
      for (const v of vs) { const e = [0,1,2].map((a) => p.pos[v*3+a]-c0[a]), h = e[0]*ax[0]+e[1]*ax[1]+e[2]*ax[2]; if (Math.abs(h) > half || Math.hypot(e[0]-h*ax[0], e[1]-h*ax[1], e[2]-h*ax[2]) > R+0.012) { ok = false; break; } }
      if (!ok) continue; moved++;
      for (const v of vs) if (!done.has(v)) { done.add(v); const e = rot([0,1,2].map((a) => p.pos[v*3+a]-c0[a])), m = rot([p.nor[v*3], p.nor[v*3+1], p.nor[v*3+2]]); for (let a = 0; a < 3; a++) { p.pos[v*3+a] = c0[a]+e[a]; p.nor[v*3+a] = m[a]; } }
      c.b = boxOf(p, c.tris);
    } }
    const nb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (const t of tires) { const e = boxOf(t.p, t.tris); grow(nb, [e[0], e[2], e[4]]); grow(nb, [e[1], e[3], e[5]]); } wb[q] = nb;
    console.log(`  ${id} ${key}: rueda enderezada ${(ang*57.3).toFixed(1)}° (${moved} piezas)`);
  });
}
const wheels = wb.map((w, i) => { const r = (w[5]-w[4])/2; return { key: KEYS[i], x: (w[0]+w[1])/2, y: w[2]+r, z: (w[4]+w[5])/2, radius: r, width: w[1]-w[0], b: w }; });
const ground = Math.min(...wheels.map((w) => w.b[2]));
const O = [(wheels[0].x+wheels[1].x)/2, ground, (wheels[0].z+wheels[2].z)/2]; // origen: suelo, centro entre ejes

// Materiales casi iguales se unifican: muchos archivos traen decenas de plásticos y cromos que solo suman draw calls.
if (C) {
  const info = new Map();
  for (const p of prims) { const e = info.get(p.mat) ?? { area: 0 }; info.set(p.mat, e); for (let i = 0; i < p.idx.length; i += 3) { const [a, c, d] = [p.idx[i]*3, p.idx[i+1]*3, p.idx[i+2]*3], u = [0,1,2].map((k) => p.pos[c+k]-p.pos[a+k]), v = [0,1,2].map((k) => p.pos[d+k]-p.pos[a+k]); e.area += Math.hypot(u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])/2; } }
  const reps = [];
  for (const [m, e] of [...info].sort((a, c) => c[1].area-a[1].area)) {
    const role = roleOf(m.getName(), id), t = m.getBaseColorTexture(), f = m.getBaseColorFactor();
    if (!['trim', 'interior', 'engine', 'detail', 'rim', 'mirror', 'carbon', 'tire', 'brake', 'caliper'].includes(role) || (m.getAlphaMode() !== 'OPAQUE' && !(e.area < 0.01 && !t)) || (t && e.area > (role === 'interior' ? 0.12 : 0.03))) continue;
    let col = f.slice(0, 3); if (t) { const s = await sharp(Buffer.from(t.getImage())).removeAlpha().stats(); col = col.map((x, k) => x*((s.channels[k]?.mean ?? s.channels[0].mean)/255)**2.2); }
    const sq = col.map(Math.sqrt), near = reps.find((q) => q.role === role && Math.hypot(...q.sq.map((x, k) => x-sq[k])) < 0.16 && Math.abs(q.m.getMetallicFactor()-m.getMetallicFactor()) < 0.6 && Math.abs(q.m.getRoughnessFactor()-m.getRoughnessFactor()) < 0.45);
    if (near) { e.to = near.m; continue; }
    if (t) { const n = doc.createMaterial(m.getName()).setBaseColorFactor([...col, 1]).setMetallicFactor(Math.min(0.5, m.getMetallicFactor())).setRoughnessFactor(Math.max(0.35, m.getRoughnessFactor())); e.to = n; reps.push({ role, sq, m: n }); } else reps.push({ role, sq, m });
  }
  for (const p of prims) p.mat = info.get(p.mat)?.to ?? p.mat;
}
// 3. Repartir triángulos en partes por componente conexa.
const parts = new Map(); // part|role|mat -> triángulos
const push = (part, role, p, tris) => { const k = `${part}|${role}|${p.mat.getName()}`; let g = parts.get(k); if (!g) parts.set(k, (g = { part, role, mat: p.mat, chunks: [] })); g.chunks.push({ p, tris }); };
const inCyl = (w, x, y, z, m) => x > w.b[0]-(C ? 0.045 : m) && x < w.b[1]+(C ? 0.045 : m) && Math.hypot(y-w.y, z-w.z) < w.radius+m;
for (const p of prims) {
  let role = roleOf(p.mat?.getName() ?? '', id); if (role === 'drop') continue;
  if (C && p.mat.getAlphaMode() === 'BLEND' && p.mat.getBaseColorFactor()[3] < 0.02 && !role.startsWith('glass')) continue; // invisible en el original
  if (C && p.mat.getAlphaMode() === 'BLEND' && p.mat.getBaseColorFactor()[3] < 0.55 && ['trim', 'light', 'detail', 'mirror'].includes(role)) role = 'glassLight'; // capas casi transparentes
  const tagged = !C && (isWheel(p) || isCal(p));
  for (const tris of components(p).values()) {
    const cb = boxOf(p, tris);
    const w = wheels[quad((cb[0]+cb[1])/2, (cb[4]+cb[5])/2)];
    let inside = true;
    if (!tagged) for (const t of tris) { const v = p.idx[t]*3; if (!inCyl(w, p.pos[v], p.pos[v+1], p.pos[v+2], 0.004)) { inside = false; break; } }
    if (!inside || (role === 'paint' && !tagged && !C)) {
      if (C && ['tire', 'wheel', 'rim', 'brake', 'caliper'].includes(role)) push('Body', 'trim', p, tris); else if (role === 'light') { const front = (cb[4]+cb[5])/2 > midZ; push('Body', front ? 'lightFront' : 'lightRear', p, tris); } else push('Body', role, p, tris);
      continue;
    }
    if (isCal(p) || role === 'brake') {
      const bins = new Set(); for (const t of tris) for (let k = 0; k < 3; k++) { const v = p.idx[t+k]*3; bins.add(Math.floor((Math.atan2(p.pos[v+1]-w.y, p.pos[v+2]-w.z)/Math.PI+1)*12)); }
      const off = Math.hypot((cb[2]+cb[3])/2-w.y, (cb[4]+cb[5])/2-w.z);
      if (bins.size < 20 && off > w.radius*0.12) { push(`Caliper_${w.key}`, 'caliper', p, tris); continue; }
      push(`Wheel_${w.key}`, 'disc', p, tris); continue;
    }
    if (C && !['tire', 'wheel', 'carbon'].includes(role)) { push(`Wheel_${w.key}`, 'rim', p, tris); continue; }
    if (role === 'wheel' || role === 'rim' || role === 'carbon') { // separar goma y llanta por radio
      const rub = [], rim = []; const lr = w.radius*0.775;
      for (const t of tris) { let m = Infinity; for (let k = 0; k < 3; k++) { const v = p.idx[t+k]*3; m = Math.min(m, Math.hypot(p.pos[v+1]-w.y, p.pos[v+2]-w.z)); } (role === 'wheel' && m > lr ? rub : rim).push(t); }
      if (rub.length) push(`Wheel_${w.key}`, 'tire', p, rub); if (rim.length) push(`Wheel_${w.key}`, role === 'carbon' ? 'rimCarbon' : 'rim', p, rim); continue;
    }
    push(`Wheel_${w.key}`, role === 'trim' ? 'rim' : role, p, tris);
  }
}

// 4. Fusionar por parte/material, soldar y reordenar.
const groups = [];
for (const g of parts.values()) {
  const w = wheels.find((x) => g.part.endsWith('_' + x.key)), o = w ? [w.x, w.y, w.z] : O;
  const noUV = C && ((g.role === 'paint' && !C.livery) || !(g.mat.getBaseColorTexture() || g.mat.getNormalTexture() || g.mat.getMetallicRoughnessTexture())); // sin textura, las UV solo impiden soldar
  const count = g.chunks.reduce((a, c) => a + c.tris.length*3, 0), pos = new Float32Array(count*3), nor = new Float32Array(count*3), uv = new Float32Array(count*2);
  let j = 0, good = 0;
  for (const { p, tris } of g.chunks) for (const t of tris) {
    const s = j;
    for (let k = 0; k < 3; k++, j++) { const v = p.idx[t+k]; for (let a = 0; a < 3; a++) { pos[j*3+a] = p.pos[v*3+a]-o[a]; nor[j*3+a] = p.nor[v*3+a]; } if (!noUV) { uv[j*2] = p.uv[v*2]; uv[j*2+1] = p.uv[v*2+1]; } }
    const A = s*3, e1 = [0,1,2].map((a) => pos[A+3+a]-pos[A+a]), e2 = [0,1,2].map((a) => pos[A+6+a]-pos[A+a]);
    const fn = [e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0]];
    if (fn[0]*(nor[A]+nor[A+3]+nor[A+6])+fn[1]*(nor[A+1]+nor[A+4]+nor[A+7])+fn[2]*(nor[A+2]+nor[A+5]+nor[A+8]) >= 0) good++;
  }
  const il = new Float32Array(count*8); for (let i = 0; i < count; i++) { for (let a = 0; a < 3; a++) { il[i*8+a] = Math.round(pos[i*3+a]*2e4)/2e4; il[i*8+3+a] = Math.round(nor[i*3+a]*250)/250; } il[i*8+6] = uv[i*2]; il[i*8+7] = uv[i*2+1]; }
  const map = new Map(), idx = new Uint32Array(count), bytes = Buffer.from(il.buffer); let u = 0; const keep = [];
  for (let i = 0; i < count; i++) { const k = bytes.toString('latin1', i*32, i*32+32); let r = map.get(k); if (r === undefined) { map.set(k, (r = u++)); keep.push(i); } idx[i] = r; }
  const pk = (a, s) => { const o2 = new Float32Array(u*s); keep.forEach((i, q) => { for (let c = 0; c < s; c++) o2[q*s+c] = a[i*s+c]; }); return o2; };
  groups.push({ ...g, pos: pk(pos, 3), nor: pk(nor, 3), uv: pk(uv, 2), idx, winding: g.chunks.some((c) => c.p.twoSided) ? 0 : good*3/count });
}
const triTotal = groups.reduce((a, g) => a + g.idx.length/3, 0);

// 5. Niveles de detalle.
const rel = (w) => ({ position: [w.x-O[0], w.y-O[1], w.z-O[2]].map((x) => +x.toFixed(4)), radius: +w.radius.toFixed(4), width: +w.width.toFixed(4) });
const HIDDEN = new Set(['interior', 'engine']);
const lodInfo = [];
fs.mkdirSync(dir, { recursive: true });
for (const L of LODS) {
  const out = new Document().setLogger(new Logger(Logger.Verbosity.ERROR)), buf = out.createBuffer(), sc = out.createScene(id), mats = new Map(), texs = new Map();
  const cc = out.createExtension(KHRMaterialsClearcoat); const sp = out.createExtension(KHRMaterialsSpecular);
  const use = groups.filter((g) => L.interior || !HIDDEN.has(g.role));
  const ratio = Math.min(1, L.target / use.reduce((a, g) => a + g.idx.length/3, 0));
  const tex = async (t) => {
    if (!t || !L.tex) return null; if (texs.has(t)) return texs.get(t);
    const img = sharp(Buffer.from(t.getImage())).resize({ width: L.tex, height: L.tex, fit: 'inside', withoutEnlargement: true });
    const o = out.createTexture(t.getName()).setMimeType('image/webp').setImage(new Uint8Array(await img.webp({ quality: 88, alphaQuality: 90 }).toBuffer())); texs.set(t, o); return o;
  };
  const avg = async (t) => { if (!t) return [1, 1, 1]; const s = await sharp(Buffer.from(t.getImage())).removeAlpha().stats(); return s.channels.slice(0, 3).map((c) => (c.mean/255) ** 2.2); };
  const nodes = new Map(); let tris = 0, dc = 0, maxErr = 0;
  // En lod3 los materiales opacos se consolidan por función para reducir draw calls.
  let work = use;
  if (!L.tex) {
    const by = new Map();
    for (const g of use) { const r = /^(paint|glass|tire|lightFront|lightRear)$/.test(g.role) ? g.role : g.role === 'glassRed' ? 'lightRear' : /^(rim|rimCarbon|disc)$/.test(g.role) ? 'rim' : 'trim'; const part = g.part.startsWith('Caliper') ? null : g.part; if (!part) continue; const k = part + r; const e = by.get(k); if (e) e.list.push(g); else by.set(k, { part, role: r, list: [g] }); }
    work = [...by.values()].map(({ part, role, list }) => { const nv = list.reduce((a, g) => a+g.pos.length/3, 0), ni = list.reduce((a, g) => a+g.idx.length, 0); const m = { part, role, mat: list[0].mat, winding: 0, pos: new Float32Array(nv*3), nor: new Float32Array(nv*3), uv: new Float32Array(nv*2), idx: new Uint32Array(ni) }; let v = 0, i = 0; for (const g of list) { m.pos.set(g.pos, v*3); m.nor.set(g.nor, v*3); m.uv.set(g.uv, v*2); for (let q = 0; q < g.idx.length; q++) m.idx[i+q] = g.idx[q]+v; v += g.pos.length/3; i += g.idx.length; } return m; });
  }
  for (const g of work) {
    let idx = g.idx;
    if (ratio < 1 && idx.length > 90) {
      const attr = new Float32Array(g.pos.length/3*5); for (let i = 0; i < g.pos.length/3; i++) { attr.set(g.nor.subarray(i*3, i*3+3), i*5); attr.set(g.uv.subarray(i*2, i*2+2), i*5+3); }
      const bias = g.role === 'paint' ? 1.7 : HIDDEN.has(g.role) ? 0.6 : 1;
      const tgt = Math.max(30, Math.floor(idx.length*Math.min(1, ratio*bias)/3)*3);
      const useUV = L.tex ? 0.4 : 0;
      const [r, e] = MeshoptSimplifier.simplifyWithAttributes(idx, g.pos, 3, attr, 5, [0.5, 0.5, 0.5, useUV, useUV], null, tgt, L.error*4, C ? ['Prune', 'Permissive'] : ['Prune']);
      idx = r; maxErr = Math.max(maxErr, e*MeshoptSimplifier.getScale(g.pos, 3));
      if (!L.tex && idx.length > tgt*1.6) idx = MeshoptSimplifier.simplifySloppy(idx, g.pos, 3, null, tgt, 0.05)[0];
    }
    if (idx.length < 3) continue;
    const mk = L.tex ? g.role + '|' + g.mat.getName() : g.role;
    let mat = mats.get(mk);
    if (!mat) {
      const s = g.mat, glass = /^glass/.test(g.role), blend = s.getAlphaMode() === 'BLEND';
      mat = out.createMaterial(`${g.role}:${L.tex ? s.getName() : 'lod3'}`).setExtras({ role: g.role });
      mat.setMetallicFactor(s.getMetallicFactor()).setRoughnessFactor(Math.max(0.03, s.getRoughnessFactor())).setBaseColorFactor(s.getBaseColorFactor());
      mat.setAlphaMode(glass ? 'BLEND' : C && g.role === 'paint' ? 'OPAQUE' : blend && L.tex ? 'MASK' : s.getAlphaMode() === 'MASK' ? 'MASK' : 'OPAQUE').setAlphaCutoff(0.4);
      if (!glass) { const c = s.getBaseColorFactor(); mat.setBaseColorFactor([c[0], c[1], c[2], 1]); }
      mat.setDoubleSided(!(g.winding > 0.985 && ['paint', 'tire', 'rim'].includes(g.role)));
      if (L.tex && !(C && !C.livery && g.role === 'paint')) {
        mat.setBaseColorTexture(await tex(s.getBaseColorTexture())).setNormalTexture(await tex(s.getNormalTexture())).setMetallicRoughnessTexture(await tex(s.getMetallicRoughnessTexture())).setNormalScale(s.getNormalScale());
        for (const [a, b2] of [[s.getBaseColorTextureInfo(), mat.getBaseColorTextureInfo()], [s.getNormalTextureInfo(), mat.getNormalTextureInfo()], [s.getMetallicRoughnessTextureInfo(), mat.getMetallicRoughnessTextureInfo()]]) if (a && b2) b2.setWrapS(a.getWrapS()).setWrapT(a.getWrapT());
      } else if (!L.tex && g.role !== 'glass') { const a = await avg(s.getBaseColorTexture()), c = s.getBaseColorFactor(); mat.setBaseColorFactor([a[0]*c[0], a[1]*c[1], a[2]*c[2], 1]); }
      if (g.role === 'paint' || g.role === 'carbon') mat.setExtension('KHR_materials_clearcoat', cc.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(0.03));
      const os = s.getExtension('KHR_materials_specular'); if (os && L.tex) mat.setExtension('KHR_materials_specular', sp.createSpecular().setSpecularFactor(os.getSpecularFactor()).setSpecularColorFactor(os.getSpecularColorFactor()));
      mats.set(mk, mat);
    }
    const [remap, n] = MeshoptEncoder.reorderMesh(new Uint32Array(idx), true, true); // compacta vértices; el orden de caché lo aplica meshopt()
    const ni = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) ni[i] = remap[idx[i]];
    const re = (a, s) => { const o2 = new Float32Array(n*s); for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < s; c++) o2[remap[i]*s+c] = a[i*s+c]; return o2; };
    const prim = out.createPrimitive().setMaterial(mat).setIndices(out.createAccessor().setType('SCALAR').setArray(n < 65536 ? new Uint16Array(ni) : ni).setBuffer(buf))
      .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(re(g.pos, 3)).setBuffer(buf)).setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(re(g.nor, 3)).setBuffer(buf));
    if (L.tex) prim.setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(re(g.uv, 2)).setBuffer(buf));
    let nd = nodes.get(g.part);
    if (!nd) { const w = wheels.find((x) => g.part.endsWith('_' + x.key)); nd = out.createNode(g.part).setMesh(out.createMesh(g.part)); if (w) nd.setTranslation(rel(w).position); sc.addChild(nd); nodes.set(g.part, nd); }
    nd.getMesh().addPrimitive(prim); tris += idx.length/3; dc++;
  }
  await out.transform(dedup(), prune({ keepAttributes: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }));
  const bin = await io.writeBinary(out); fs.writeFileSync(path.join(dir, `${L.id}.glb`), bin);
  lodInfo.push({ id: L.id, bytes: bin.length, triangles: tris, drawCalls: dc, maxErrorMeters: +maxErr.toFixed(4) });
}

// 6. Manifiesto.
const center = (role, front) => { const l = [[0,0,0,0],[0,0,0,0]]; for (const g of groups) if (g.part === 'Body' && role.includes(g.role)) for (let i = 0; i < g.pos.length; i += 3) { if (front ? g.pos[i+2] < 1 : g.pos[i+2] > -1) continue; const s = l[g.pos[i] > 0 ? 0 : 1]; s[0]+=g.pos[i]; s[1]+=g.pos[i+1]; s[2]+=g.pos[i+2]; s[3]++; } return l.filter((s) => s[3]).map((s) => [s[0]/s[3], s[1]/s[3], s[2]/s[3]].map((x) => +x.toFixed(3))); };
const gl = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (const g of groups) if (g.role === 'glass') for (let i = 0; i < g.pos.length; i += 3) grow(gl, [g.pos[i], g.pos[i+1], g.pos[i+2]]);
// Color base de una librea: el que cubre más superficie. El juego cambia ese y respeta el resto del dibujo.
let livery = null;
if (C?.livery) {
  const bins = new Map(), imgs = new Map();
  for (const g of groups) { const t = g.role === 'paint' && g.mat.getBaseColorTexture(); if (!t) continue; if (!imgs.has(t)) imgs.set(t, await sharp(Buffer.from(t.getImage())).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })); const { data, info } = imgs.get(t), f = g.mat.getBaseColorFactor();
    for (let i = 0; i < g.idx.length; i += 3) { const v = [0,1,2].map((k) => g.idx[i+k]), e = [1,2].map((k) => [0,1,2].map((a) => g.pos[v[k]*3+a]-g.pos[v[0]*3+a])), area = Math.hypot(e[0][1]*e[1][2]-e[0][2]*e[1][1], e[0][2]*e[1][0]-e[0][0]*e[1][2], e[0][0]*e[1][1]-e[0][1]*e[1][0]), fr = (x) => x-Math.floor(x), u = fr((g.uv[v[0]*2]+g.uv[v[1]*2]+g.uv[v[2]*2])/3), w = fr((g.uv[v[0]*2+1]+g.uv[v[1]*2+1]+g.uv[v[2]*2+1])/3), o = (Math.min(info.height-1, Math.floor(w*info.height))*info.width+Math.min(info.width-1, Math.floor(u*info.width)))*info.channels, c = [0,1,2].map((k) => (data[o+k]/255)**2.2*f[k]), k = c.map((x) => Math.round(Math.sqrt(x)*7)).join(); const b2 = bins.get(k) ?? [0,0,0,0]; for (let a = 0; a < 3; a++) b2[a] += c[a]*area; b2[3] += area; bins.set(k, b2); } }
  const best = [...bins.values()].sort((a, c) => c[3]-a[3])[0]; livery = best.slice(0, 3).map((x) => +(x/best[3]).toFixed(4));
}
const W = wheels.map(rel), r3 = (x) => +x.toFixed(3);
const roles = {}; for (const g of groups) { const e = roles[g.role] ??= { triangles: 0, materials: new Set() }; e.triangles += g.idx.length/3; e.materials.add(g.mat.getName()); }
const conf = (ok, v) => (ok ? v : 0);
const man = {
  id, pipelineKey: key, sourceFile: path.basename(file), sourceSha256: crypto.createHash('sha256').update(src).digest('hex'), sourceBytes: src.length, license: doc.getRoot().getAsset().extras ?? null,
  axes: 'metros; +Y arriba, +Z frente, +X izquierda; origen en el suelo, centro entre ejes', scaleApplied: +scale.toFixed(4), sourceTriangles: triTotal, sourceDrawCalls: prims.length,
  dimensions: { length: r3(b[5]-b[4]), width: r3(b[1]-b[0]), height: r3(b[3]-ground), wheelbase: r3((wheels[0].z+wheels[1].z-wheels[2].z-wheels[3].z)/2), trackFront: r3(wheels[0].x-wheels[1].x), trackRear: r3(wheels[2].x-wheels[3].x), boundsMin: [b[0]-O[0], b[2]-O[1], b[4]-O[2]].map(r3), boundsMax: [b[1]-O[0], b[3]-O[1], b[5]-O[2]].map(r3) },
  wheels: Object.fromEntries(W.map((w, i) => [KEYS[i], w])), estimatedCenterOfMassHeight: r3((b[3]-ground)*0.38), cockpitCamera: [0.34, r3(gl[3]-0.19), r3(Math.min(0.1, (gl[4]+gl[5])/2+0.05))],
  lights: { head: center(['lightFront'], true), tail: center(['glassRed', 'lightRear'], false) },
  ...(livery ? { livery } : {}),
  components: { body: 1, paint: conf(roles.paint, 0.95), wheels: 0.95, tires: 0.8, rims: 0.8, calipers: conf(roles.caliper, 0.8), discs: conf(roles.disc, 0.6), glass: conf(roles.glass, 0.95), headlights: conf(roles.lightFront, 0.7), taillights: conf(roles.glassRed || roles.lightRear, 0.6), interior: conf(roles.interior, 0.9), doors: 0, steeringWheel: 0, activeAero: 0 },
  roles: Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, { triangles: v.triangles, materials: [...v.materials] }])), lods: lodInfo,
};
if (process.env.APEX_MATS) { // ficha de materiales para afinar las reglas de un modelo
  const rows = new Map(); for (const g of groups) { const n = g.mat.getName(), e = rows.get(n) ?? { roles: new Set(), area: 0, b: [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity], m: g.mat }; rows.set(n, e); e.roles.add(g.part.replace(/_.*/, '') + ':' + g.role); const w = wheels.find((x) => g.part.endsWith('_' + x.key)), o = w ? rel(w).position : [0,0,0]; for (let i = 0; i < g.idx.length; i += 3) { const q = [0,1,2].map((k) => [0,1,2].map((a) => g.pos[g.idx[i+k]*3+a]+o[a])); q.forEach((v) => grow(e.b, v)); const u = [0,1,2].map((a) => q[1][a]-q[0][a]), v = [0,1,2].map((a) => q[2][a]-q[0][a]); e.area += Math.hypot(u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])/2; } }
  const out = []; for (const [n, e] of [...rows].sort((a, c) => c[1].area-a[1].area)) { const t = e.m.getBaseColorTexture(); let st = ''; if (t) { const s = await sharp(Buffer.from(t.getImage())).removeAlpha().stats(); st = `tex ${t.getSize()} media ${s.channels.slice(0, 3).map((x) => Math.round(x.mean))} desv ${s.channels.slice(0, 3).map((x) => Math.round(x.stdev))}`; } out.push(`${n} | ${[...e.roles].join(',')} | ${e.area.toFixed(2)} m2 | col ${e.m.getBaseColorFactor().map((x) => +x.toFixed(2))} ${e.m.getAlphaMode()} | ${st} | x ${e.b.slice(0, 2).map((x) => x.toFixed(2))} y ${e.b.slice(2, 4).map((x) => x.toFixed(2))} z ${e.b.slice(4).map((x) => x.toFixed(2))}`); }
  fs.writeFileSync(path.join(process.env.APEX_MATS, id + '.txt'), out.join('\n'));
}
fs.writeFileSync(manPath, JSON.stringify(man, null, 1));
console.log(`[ok] ${id} L${man.dimensions.length} W${man.dimensions.width} H${man.dimensions.height} WB${man.dimensions.wheelbase} r${W.map((w) => w.radius.toFixed(3))} | ${lodInfo.map((l) => `${l.id}:${l.triangles}t/${l.drawCalls}dc/${(l.bytes/1e6).toFixed(1)}MB`).join(' ')}`);
