/**
 * Orienta las caras hacia afuera. Hay modelos con mitades reflejadas (triángulos al revés) y otros con las normales invertidas,
 * a veces mezclados en el mismo archivo: ninguno de los dos datos es fiable por sí solo. Se mira el auto desde 22 direcciones con
 * búfer de profundidad y cada pieza conserva el lado que de verdad se ve; normales y triángulos quedan de acuerdo.
 */
const DIRS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if ((x || y || z) && !(y < 0 && x && z)) { const l = Math.hypot(x, y, z); DIRS.push([x/l, y/l, z/l]); }
const RES = 640;

function views(prims, vote) {
  const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (const p of prims) for (let i = 0; i < p.pos.length; i++) { const k = i%3; if (p.pos[i] < b[k*2]) b[k*2] = p.pos[i]; if (p.pos[i] > b[k*2+1]) b[k*2+1] = p.pos[i]; }
  const c = [(b[0]+b[1])/2, (b[2]+b[3])/2, (b[4]+b[5])/2], R = Math.hypot(b[1]-b[0], b[3]-b[2], b[5]-b[4])/2, S = RES/2/R;
  const starts = []; let total = 0; for (const p of prims) { starts.push(total); total += p.idx.length/3; }
  const owner = new Int32Array(total); prims.forEach((p, i) => owner.fill(i, starts[i], starts[i]+p.idx.length/3));
  // Los vidrios no tapan a lo que hay detrás: se miran en su propia pasada.
  for (const blend of [false, true]) {
    const zb = new Float32Array(RES*RES), id = new Int32Array(RES*RES), back = new Uint8Array(RES*RES);
    for (const d of DIRS) {
      zb.fill(-Infinity); id.fill(-1);
      let u = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [d[2], 0, -d[0]]; const ul = Math.hypot(...u); u = u.map((q) => q/ul); const v = [d[1]*u[2]-d[2]*u[1], d[2]*u[0]-d[0]*u[2], d[0]*u[1]-d[1]*u[0]]; // u × v = d (hacia la cámara)
      prims.forEach((p, pi) => {
        if ((p.mat?.getAlphaMode() === 'BLEND') !== blend) return;
        const n = p.pos.length/3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
        for (let i = 0; i < n; i++) { const x = p.pos[i*3]-c[0], y = p.pos[i*3+1]-c[1], z = p.pos[i*3+2]-c[2]; X[i] = (x*u[0]+y*u[1]+z*u[2])*S+RES/2; Y[i] = (x*v[0]+y*v[1]+z*v[2])*S+RES/2; Z[i] = x*d[0]+y*d[1]+z*d[2]; }
        for (let t = 0; t < p.idx.length; t += 3) {
          const i = p.idx[t], j = p.idx[t+1], k = p.idx[t+2], ax = X[i], ay = Y[i], bx = X[j], by = Y[j], ex = X[k], ey = Y[k], A = (bx-ax)*(ey-ay)-(by-ay)*(ex-ax); if (Math.abs(A) < 1e-7) continue;
          const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, ex)-0.5)), x1 = Math.min(RES-1, Math.floor(Math.max(ax, bx, ex)-0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, ey)-0.5)), y1 = Math.min(RES-1, Math.floor(Math.max(ay, by, ey)-0.5));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const px = x+0.5, py = y+0.5, w1 = ((px-ax)*(ey-ay)-(py-ay)*(ex-ax))/A, w2 = ((bx-ax)*(py-ay)-(by-ay)*(px-ax))/A; if (w1 < 0 || w2 < 0 || w1+w2 > 1) continue;
            const z = Z[i]+w1*(Z[j]-Z[i])+w2*(Z[k]-Z[i]), o = y*RES+x; if (z > zb[o]) { zb[o] = z; id[o] = starts[pi]+t/3; back[o] = A < 0 ? 1 : 0; }
          }
        }
      });
      for (let o = 0; o < id.length; o++) if (id[o] >= 0) { const pi = owner[id[o]]; vote(prims[pi], id[o]-starts[pi], back[o]); }
    }
  }
}

/** Normales suaves con ángulo de quiebre a partir de las caras (ya orientadas). `u` es el tamaño del auto respecto de 4,4 m. */
function suavizar(p, u) {
  const n = p.idx.length, key = new Map(), at = new Int32Array(n), fn = new Float32Array(n), un = new Float32Array(n), sum = [], pos = new Float32Array(n*3), uv = new Float32Array(n*2), nor = new Float32Array(n*3);
  for (let i = 0; i < n; i += 3) {
    const v = [0,1,2].map((k) => p.idx[i+k]*3), a = [0,1,2].map((k) => p.pos[v[1]+k]-p.pos[v[0]+k]), c = [0,1,2].map((k) => p.pos[v[2]+k]-p.pos[v[0]+k]), f = [a[1]*c[2]-a[2]*c[1], a[2]*c[0]-a[0]*c[2], a[0]*c[1]-a[1]*c[0]], l = Math.hypot(...f) || 1;
    for (let k = 0; k < 3; k++) { fn[i+k] = f[k]; un[i+k] = f[k]/l; const w = v[k]/3, kk = [0,1,2].map((q) => Math.round(p.pos[v[k]+q]*1e4/u)).join(); let g = key.get(kk); if (g === undefined) { key.set(kk, (g = sum.length)); sum.push([]); } sum[g].push(i); at[i+k] = g; for (let q = 0; q < 3; q++) pos[(i+k)*3+q] = p.pos[w*3+q]; uv[(i+k)*2] = p.uv[w*2]; uv[(i+k)*2+1] = p.uv[w*2+1]; }
  }
  for (let i = 0; i < n; i += 3) for (let k = 0; k < 3; k++) { let x = 0, y = 0, z = 0; for (const t of sum[at[i+k]]) if (un[t]*un[i]+un[t+1]*un[i+1]+un[t+2]*un[i+2] > 0.78) { x += fn[t]; y += fn[t+1]; z += fn[t+2]; } const l = Math.hypot(x, y, z) || 1; nor.set([x/l, y/l, z/l], (i+k)*3); }
  Object.assign(p, { pos, nor, uv, idx: new Uint32Array(n).map((_, i) => i) });
}

export function orientar(prims, unit, smooth) {
  const swap = (idx, i) => { const q = idx[i+1]; idx[i+1] = idx[i+2]; idx[i+2] = q; };
  for (const p of prims) {
    const { pos, nor, idx } = p, n = pos.length/3, nt = idx.length/3, sign = new Int8Array(nt).fill(1); let area = 0, poor = 0;
    // ¿Se puede confiar en las normales? Si se separan más de 60° de su cara en buena parte de la malla, el autor las promedió con caras opuestas y no sirven.
    for (let i = 0; i < idx.length; i += 3) {
      const v = [idx[i]*3, idx[i+1]*3, idx[i+2]*3], u = [0,1,2].map((k) => pos[v[1]+k]-pos[v[0]+k]), w = [0,1,2].map((k) => pos[v[2]+k]-pos[v[0]+k]), g = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], l = Math.hypot(...g); if (!l) continue;
      const c = v.map((q) => (nor[q]*g[0]+nor[q+1]*g[1]+nor[q+2]*g[2])/l), s = c[0]+c[1]+c[2] < 0 ? -1 : 1; sign[i/3] = s; area += l; if (Math.min(...c.map((q) => q*s)) < 0.5) poor += l;
    }
    p.redo = smooth || poor > 0.06*area; p.comp = new Int32Array(nt);
    if (p.redo) {
      // Triángulos vecinos recorren la arista común en sentidos contrarios: se propaga desde uno a toda su pieza.
      const ids = new Map(), w = new Int32Array(n), edges = new Map(); for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i*3]*1e4/unit)},${Math.round(pos[i*3+1]*1e4/unit)},${Math.round(pos[i*3+2]*1e4/unit)}`; let g = ids.get(k); if (g === undefined) ids.set(k, (g = ids.size)); w[i] = g; }
      const each = (t, f) => { for (let k = 0; k < 3; k++) { const a = w[idx[t*3+k]], b = w[idx[t*3+(k+1)%3]]; if (a !== b) f(Math.min(a, b)*n+Math.max(a, b), a < b); } };
      for (let t = 0; t < nt; t++) each(t, (k, up) => { const e = edges.get(k); if (e) e.push(t, up); else edges.set(k, [t, up]); });
      p.comp.fill(-1); const turn = new Uint8Array(nt); let c = 0;
      for (let s = 0; s < nt; s++) { if (p.comp[s] >= 0) continue; p.comp[s] = c; const q = [s]; while (q.length) { const t = q.pop(); each(t, (k, up) => { const e = edges.get(k); if (e.length !== 4) return; const o = e[0] === t ? 2 : 0, r = e[o]; if (p.comp[r] >= 0) return; p.comp[r] = c; turn[r] = turn[t] ^ (e[o+1] === up ? 1 : 0); q.push(r); }); } c++; }
      for (let t = 0; t < nt; t++) if (turn[t]) swap(idx, t*3); p.v = new Float64Array(c*2);
    } else {
      // Normales sanas: cada triángulo se pone de acuerdo con la suya y las piezas se separan por posición y normal.
      for (let t = 0; t < nt; t++) if (sign[t] < 0) swap(idx, t*3);
      const par = new Int32Array(n).map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, seen = new Map();
      for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i*3]*5e3)},${Math.round(pos[i*3+1]*5e3)},${Math.round(pos[i*3+2]*5e3)},${Math.round(nor[i*3]*8)},${Math.round(nor[i*3+1]*8)},${Math.round(nor[i*3+2]*8)}`, o = seen.get(k); if (o === undefined) seen.set(k, i); else par[find(i)] = find(o); }
      for (let i = 0; i < idx.length; i += 3) { par[find(idx[i])] = find(idx[i+1]); par[find(idx[i+1])] = find(idx[i+2]); }
      for (let t = 0; t < nt; t++) p.comp[t] = find(idx[t*3]); p.v = new Float64Array(n*2);
    }
  }
  views(prims, (p, t, back) => { p.v[p.comp[t]*2+back]++; });
  let flipped = 0, seenPx = 0, redone = 0;
  for (const p of prims) {
    let f = 0, k = 0, good = 0, bad = 0; for (let i = 0; i < p.v.length; i += 2) { const a = p.v[i], b = p.v[i+1]; good += Math.max(a, b); bad += Math.min(a, b); seenPx += a+b; if (a+b >= 6) { if (b > a) k += b; else f += a; } }
    flipped += k; const rest = k > f; // lo que no se ve desde fuera sigue a la mayoría de su malla
    const flip = (c) => { const a = p.v[c*2], b = p.v[c*2+1]; return a+b >= 6 ? b > a : rest; }, done = new Uint8Array(p.pos.length/3);
    for (let t = 0; t < p.comp.length; t++) if (flip(p.comp[t])) { swap(p.idx, t*3); for (let q = 0; q < 3; q++) { const v = p.idx[t*3+q]; if (!done[v]) { done[v] = 1; for (let a = 0; a < 3; a++) p.nor[v*3+a] *= -1; } } }
    if (p.redo) { suavizar(p, unit); redone++; }
    p.twoSided = bad > 0.004*(good+bad); delete p.comp; delete p.v;
  }
  return `${(flipped/seenPx*100).toFixed(1)} % de lo visible estaba al revés; ${redone} de ${prims.length} mallas con normales recalculadas`;
}
