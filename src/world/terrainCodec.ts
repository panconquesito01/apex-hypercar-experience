import { gunzipSync, gzipSync } from 'three/examples/jsm/libs/fflate.module.js';
/** Relieve comprimido: residuo del predictor plano (izquierda + arriba − diagonal) en zigzag, con los bytes bajo y alto en planos separados. */
export function packTerrain(q: Uint16Array, cols: number): Uint8Array {
  const n = q.length, o = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { const x = i % cols, a = x ? q[i - 1]! : 0, b = i >= cols ? q[i - cols]! : 0, c = x && i >= cols ? q[i - cols - 1]! : 0, d = ((q[i]! - (a + b - c)) << 16) >> 16, z = ((d << 1) ^ (d >> 31)) & 0xffff; o[i] = z & 255; o[n + i] = z >> 8; } return gzipSync(o, { level: 9 });
}
export function unpackTerrain(bytes: Uint8Array, cols: number, rows: number): Uint16Array {
  const o = gunzipSync(bytes), n = cols * rows; if (o.length !== n * 2) throw new Error('terrain.bin no coincide con world.json');
  const q = new Uint16Array(n); for (let i = 0; i < n; i++) { const x = i % cols, z = o[i]! | (o[n + i]! << 8), d = (z >> 1) ^ -(z & 1); q[i] = d + (x ? q[i - 1]! : 0) + (i >= cols ? q[i - cols]! : 0) - (x && i >= cols ? q[i - cols - 1]! : 0); } return q;
}
