// Audita un GLB: node scan-one.mjs <archivo.glb>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import validator from 'gltf-validator';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { REPORT_DIR, slug } from '../shared/config.mjs';

const VERSION = 1;
const file = process.argv[2];
const buf = fs.readFileSync(file);
const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
const out = path.join(REPORT_DIR, `${slug(file)}.json`);
if (fs.existsSync(out)) {
  const old = JSON.parse(fs.readFileSync(out, 'utf8'));
  if (old.sha256 === sha256 && old.scanVersion === VERSION) { console.log(`[cache] ${slug(file)}`); process.exit(0); }
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
const doc = await io.readBinary(new Uint8Array(buf));
const root = doc.getRoot();
const scene = root.getDefaultScene() ?? root.listScenes()[0];
const r = (v) => Math.round(v * 1e4) / 1e4;
const bb = (b) => ({ min: b.min.map(r), max: b.max.map(r), size: b.max.map((v, i) => r(v - b.min[i])) });
const nodes = [];
let drawCalls = 0, sceneTris = 0;
scene.traverse((n) => {
  const mesh = n.getMesh();
  if (!mesh) return;
  const prims = mesh.listPrimitives();
  drawCalls += prims.length;
  let tris = 0;
  for (const p of prims) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  sceneTris += tris;
  const parents = []; let q = n.getParentNode(); while (q) { parents.unshift(q.getName()); q = q.getParentNode(); }
  nodes.push({ name: n.getName(), path: parents.join('/'), mesh: mesh.getName(), triangles: tris, materials: prims.map((p) => p.getMaterial()?.getName()), bounds: bb(getBounds(n)) });
});
let vertices = 0, triangles = 0, cpuBytes = 0, noNormals = 0, noUV = 0, noTangents = 0, morphs = 0;
const geoHash = new Map();
const prims = root.listMeshes().flatMap((m) => m.listPrimitives());
for (const p of prims) {
  const pos = p.getAttribute('POSITION'); vertices += pos.getCount();
  triangles += (p.getIndices()?.getCount() ?? pos.getCount()) / 3;
  if (!p.getAttribute('NORMAL')) noNormals++;
  if (!p.getAttribute('TEXCOORD_0')) noUV++;
  if (!p.getAttribute('TANGENT')) noTangents++;
  morphs += p.listTargets().length;
  const h = crypto.createHash('md5').update(Buffer.from(pos.getArray().buffer, pos.getArray().byteOffset, pos.getArray().byteLength)).digest('hex');
  geoHash.set(h, (geoHash.get(h) ?? 0) + 1);
}
for (const a of root.listAccessors()) cpuBytes += a.getByteLength();
let texGPU = 0;
const textures = root.listTextures().map((t) => {
  const s = t.getSize() ?? [0, 0]; texGPU += (s[0] * s[1] * 4 * 4) / 3;
  return { name: t.getName(), mime: t.getMimeType(), size: s, bytes: t.getImage()?.byteLength ?? 0 };
});
const matKey = new Map();
const materials = root.listMaterials().map((m) => {
  const d = { base: m.getBaseColorFactor().map(r), metallic: r(m.getMetallicFactor()), roughness: r(m.getRoughnessFactor()), alpha: m.getAlphaMode(), doubleSided: m.getDoubleSided(), emissive: m.getEmissiveFactor().map(r), map: m.getBaseColorTexture()?.getName() ?? (m.getBaseColorTexture() ? '(sin nombre)' : null), normalMap: !!m.getNormalTexture(), mrMap: !!m.getMetallicRoughnessTexture(), extensions: m.listExtensions().map((e) => e.extensionName) };
  const k = JSON.stringify(d); matKey.set(k, (matKey.get(k) ?? 0) + 1);
  return { name: m.getName(), ...d };
});
const dup = (m) => [...m.values()].reduce((a, v) => a + v - 1, 0);
const v = await validator.validateBytes(new Uint8Array(buf), { maxIssues: 50 });
const b = getBounds(scene);
const report = {
  scanVersion: VERSION, id: slug(file), file: path.basename(file), sizeBytes: buf.length, sha256, scannedAt: new Date().toISOString(),
  asset: json.asset, extensionsUsed: json.extensionsUsed ?? [], extensionsRequired: json.extensionsRequired ?? [],
  counts: { scenes: root.listScenes().length, nodes: root.listNodes().length, meshes: root.listMeshes().length, primitives: prims.length, materials: materials.length, textures: textures.length, skins: root.listSkins().length, animations: root.listAnimations().length, morphTargets: morphs, vertices, triangles, sceneTriangles: sceneTris, estimatedDrawCalls: drawCalls, doubleSidedMaterials: materials.filter((m) => m.doubleSided).length, transparentMaterials: materials.filter((m) => m.alpha === 'BLEND').length },
  missing: { normals: noNormals, uv: noUV, tangents: noTangents },
  duplicates: { geometries: dup(geoHash), materials: dup(matKey) },
  externalResources: (json.buffers ?? []).concat(json.images ?? []).filter((x) => x.uri && !x.uri.startsWith('data:')).map((x) => x.uri),
  bounds: { ...bb(b), sphereRadius: r(Math.hypot(...b.max.map((x, i) => x - b.min[i])) / 2) },
  memoryEstimate: { note: 'Estimación: accesores + RGBA8 con mipmaps', geometryBytes: cpuBytes, textureGpuBytes: Math.round(texGPU) },
  validation: { errors: v.issues.numErrors, warnings: v.issues.numWarnings, infos: v.issues.numInfos, codes: [...new Set(v.issues.messages.map((m) => m.code))] },
  materials, textures, nodes,
};
fs.mkdirSync(REPORT_DIR, { recursive: true });
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.log(`[ok] ${report.id}: ${Math.round(sceneTris)} tris, ${drawCalls} dc, ${materials.length} mat, ${textures.length} tex, ${v.issues.numErrors} err`);
