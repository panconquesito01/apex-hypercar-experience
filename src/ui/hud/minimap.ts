import type { HudFrame, WorldMapData } from '@/shared/contracts';
import { COL, drawArrow, drawBlip, mapBitmap, strokeRoute, type Bitmap } from '../mapDraw';

/** Minimapa rotatorio. Cada pintado: un drawImage del mapa prerenderizado, la ruta y los puntos. */
export class Minimap {
  private readonly ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1; private view = 0.55;
  private src: WorldMapData | null = null; private bmp: Bitmap | null = null;
  constructor(private readonly canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d', { alpha: false })!; }

  resize(): void {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(this.canvas.clientWidth * this.dpr), h = Math.round(this.canvas.clientHeight * this.dpr);
    if (w === this.w && h === this.h) return;
    this.canvas.width = this.w = w; this.canvas.height = this.h = h;
  }
  draw(map: WorldMapData | null, f: HudFrame, flash: boolean): void {
    const { ctx, w, h } = this;
    if (w === 0) return;
    if (map !== this.src) { this.src = map; this.bmp = map ? mapBitmap(map) : null; }
    const t = f.telemetry, unit = h / 200; // unidad relativa al alto del recuadro
    // Se aleja con la velocidad para anticipar el camino.
    const target = 0.62 - Math.min(1, t.speed / 95) * 0.3;
    this.view += (target - this.view) * 0.12;
    const k = this.view * unit, px = w / 2, py = h * 0.68, a = t.heading - Math.PI, c = Math.cos(a), s = Math.sin(a);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COL.land; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(c, s, -s, c, px, py);
    if (this.bmp) { const z = k / this.bmp.scale; ctx.drawImage(this.bmp.canvas, (this.bmp.x0 - t.x) * k, (this.bmp.z0 - t.z) * k, this.bmp.canvas.width * z, this.bmp.canvas.height * z); }
    if (f.route) {
      strokeRoute(ctx, f.route, k, -t.x * k, -t.z * k);
      ctx.lineWidth = 9 * unit; ctx.strokeStyle = COL.ink; ctx.stroke();
      ctx.lineWidth = 5.5 * unit; ctx.strokeStyle = COL.amber; ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const m = 11 * unit;
    for (let i = 0; i < f.blips.length; i++) {
      const b = f.blips[i]!, dx = (b.x - t.x) * k, dz = (b.z - t.z) * k;
      let x = dx * c - dz * s, y = dx * s + dz * c;
      const out = x < m - px || x > w - m - px || y < m - py || y > h - m - py;
      if (out) {
        // Lo lejano se ancla al borde solo si guía o amenaza.
        if (b.kind === 'rival' || (b.kind === 'event' && dx * dx + dz * dz > (420 * k) ** 2)) continue;
        const q = Math.min(x > 0 ? (w - m - px) / x : x < 0 ? (m - px) / x : 1e9, y > 0 ? (h - m - py) / y : y < 0 ? (m - py) / y : 1e9);
        x *= q; y *= q;
      }
      drawBlip(ctx, b.kind, px + x, py + y, 6 * unit, flash);
    }
    drawArrow(ctx, px, py, 0, 11 * unit, COL.paint);
  }
}
