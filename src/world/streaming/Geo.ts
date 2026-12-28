/** Acumulador de geometría con un único formato de vértice para todo lo estático. */
export interface RawGeo { position: Float32Array; normal: Int8Array; uv: Float32Array; data: Uint8Array; tint: Uint8Array; index: Uint32Array; min: [number, number, number]; max: [number, number, number] }
export type V3 = readonly [number, number, number];
export type C3 = readonly [number, number, number];
export class Geo {
  private pos = new Float32Array(3 * 2048); private nor = new Int8Array(4 * 2048); private uvs = new Float32Array(2 * 2048); private dat = new Uint8Array(4 * 2048); private tin = new Uint8Array(4 * 2048);
  private idx = new Uint32Array(6144); n = 0; ni = 0;
  d0 = 0; d1 = 0; d2 = 0; d3 = 0; r = 255; g = 255; b = 255; a = 255;
  /** Iluminación horneada opcional evaluada por vértice. */
  lamp: ((x: number, y: number, z: number) => number) | null = null;
  data(d0: number, d1: number, d2: number, d3: number): this { this.d0 = d0; this.d1 = d1; this.d2 = d2; this.d3 = d3; return this; }
  color(c: C3, ao = 1): this { this.r = Math.min(255, c[0] * 255); this.g = Math.min(255, c[1] * 255); this.b = Math.min(255, c[2] * 255); /* sin tope, el byte da la vuelta a oscuro */ this.a = ao * 255; return this; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number {
    const i = this.n++;
    if (i * 3 + 3 > this.pos.length) { const g = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => { const b = new (a.constructor as new (n: number) => T)(a.length * 2); b.set(a); return b; }; this.pos = g(this.pos); this.nor = g(this.nor); this.uvs = g(this.uvs); this.dat = g(this.dat); this.tin = g(this.tin); }
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nor[i * 4] = nx * 127; this.nor[i * 4 + 1] = ny * 127; this.nor[i * 4 + 2] = nz * 127;
    this.uvs[i * 2] = u; this.uvs[i * 2 + 1] = v;
    this.dat[i * 4] = this.d0; this.dat[i * 4 + 1] = this.d1; this.dat[i * 4 + 2] = this.lamp ? Math.min(255, this.lamp(x, y, z) * 255) : this.d2; this.dat[i * 4 + 3] = this.d3;
    this.tin[i * 4] = this.r; this.tin[i * 4 + 1] = this.g; this.tin[i * 4 + 2] = this.b; this.tin[i * 4 + 3] = this.a;
    return i;
  }
  ao(v: number, f: number): void { this.tin[v * 4 + 3] = f * 255; }
  tri(a: number, b: number, c: number): void {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    // Orienta el triángulo según la normal de su primer vértice: elimina errores de winding.
    const p = this.pos, A = a * 3, B = b * 3, C = c * 3, ux = p[B]! - p[A]!, uy = p[B + 1]! - p[A + 1]!, uz = p[B + 2]! - p[A + 2]!, vx = p[C]! - p[A]!, vy = p[C + 1]! - p[A + 1]!, vz = p[C + 2]! - p[A + 2]!;
    const d = (uy * vz - uz * vy) * this.nor[a * 4]! + (uz * vx - ux * vz) * this.nor[a * 4 + 1]! + (ux * vy - uy * vx) * this.nor[a * 4 + 2]!;
    this.idx[this.ni++] = a; this.idx[this.ni++] = d >= 0 ? b : c; this.idx[this.ni++] = d >= 0 ? c : b;
  }
  quadIdx(a: number, b: number, c: number, d: number): void { this.tri(a, b, c); this.tri(a, c, d); }
  /** Cuadrilátero a-b-c-d en orden de contorno; u0..u1 a lo largo de ab y v0..v1 a lo largo de ad. */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, u0 = 0, u1 = 1, v0 = 0, v1 = 1): number {
    const i = this.vert(a[0], a[1], a[2], n[0], n[1], n[2], u0, v0); this.vert(b[0], b[1], b[2], n[0], n[1], n[2], u1, v0); this.vert(c[0], c[1], c[2], n[0], n[1], n[2], u1, v1); this.vert(d[0], d[1], d[2], n[0], n[1], n[2], u0, v1);
    this.quadIdx(i, i + 1, i + 2, i + 3); return i;
  }
  finish(): RawGeo | null {
    if (!this.ni) return null;
    const min: [number, number, number] = [1e9, 1e9, 1e9], max: [number, number, number] = [-1e9, -1e9, -1e9];
    for (let i = 0; i < this.n * 3; i++) { const k = i % 3 as 0 | 1 | 2, v = this.pos[i]!; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
    return { position: this.pos.slice(0, this.n * 3), normal: this.nor.slice(0, this.n * 4), uv: this.uvs.slice(0, this.n * 2), data: this.dat.slice(0, this.n * 4), tint: this.tin.slice(0, this.n * 4), index: this.idx.slice(0, this.ni), min, max };
  }
}
/** Marco local de un objeto: origen, giro y eje frontal -Z. */
export class Frame {
  private readonly c: number; private readonly s: number;
  constructor(readonly x: number, readonly y: number, readonly z: number, readonly a: number) { this.c = Math.cos(a); this.s = Math.sin(a); }
  p(u: number, h: number, v: number): V3 { return [this.x + u * this.c + v * this.s, this.y + h, this.z - u * this.s + v * this.c]; }
  n(u: number, h: number, v: number): V3 { return [u * this.c + v * this.s, h, -u * this.s + v * this.c]; }
}
/** Caja orientada; uv en metros. faces: máscara 1=+x 2=-x 4=+z 8=-z 16=+y 32=-y. */
export function box(g: Geo, f: Frame, x: number, y: number, z: number, w: number, h: number, d: number, faces = 31): void {
  const a = w / 2, b = d / 2, y1 = y + h;
  if (faces & 1) g.quad(f.p(x + a, y, z + b), f.p(x + a, y, z - b), f.p(x + a, y1, z - b), f.p(x + a, y1, z + b), f.n(1, 0, 0), 0, d, y, y1);
  if (faces & 2) g.quad(f.p(x - a, y, z - b), f.p(x - a, y, z + b), f.p(x - a, y1, z + b), f.p(x - a, y1, z - b), f.n(-1, 0, 0), 0, d, y, y1);
  if (faces & 4) g.quad(f.p(x - a, y, z + b), f.p(x + a, y, z + b), f.p(x + a, y1, z + b), f.p(x - a, y1, z + b), f.n(0, 0, 1), 0, w, y, y1);
  if (faces & 8) g.quad(f.p(x + a, y, z - b), f.p(x - a, y, z - b), f.p(x - a, y1, z - b), f.p(x + a, y1, z - b), f.n(0, 0, -1), 0, w, y, y1);
  if (faces & 16) g.quad(f.p(x - a, y1, z - b), f.p(x + a, y1, z - b), f.p(x + a, y1, z + b), f.p(x - a, y1, z + b), f.n(0, 1, 0), 0, w, 0, d);
  if (faces & 32) g.quad(f.p(x - a, y, z - b), f.p(x + a, y, z - b), f.p(x + a, y, z + b), f.p(x - a, y, z + b), f.n(0, -1, 0), 0, w, 0, d);
}
/** Prisma de planta poligonal convexa o cóncava simple (tapa por abanico desde el centro). */
export function prism(g: Geo, f: Frame, poly: readonly [number, number][], y0: number, y1: number, cap: (() => void) | null, base?: () => void): void {
  let u = 0, area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1;
  for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = f.n((sg * (b[1] - a[1])) / l, 0, (-sg * (b[0] - a[0])) / l); base?.(); g.quad(f.p(a[0], y0, a[1]), f.p(b[0], y0, b[1]), f.p(b[0], y1, b[1]), f.p(a[0], y1, a[1]), n, -sg * u, -sg * (u + l), y0, y1); u += l; }
  if (cap) { cap(); let cx = 0, cz = 0; for (const p of poly) { cx += p[0] / poly.length; cz += p[1] / poly.length; } const n = f.n(0, 1, 0), c = g.vert(...f.p(cx, y1, cz), ...n, cx, cz), s = g.n; for (const p of poly) g.vert(...f.p(p[0], y1, p[1]), ...n, p[0], p[1]); for (let i = 0; i < poly.length; i++) g.tri(c, s + i, s + ((i + 1) % poly.length)); }
}
