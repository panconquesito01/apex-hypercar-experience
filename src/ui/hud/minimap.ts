import type { HudFrame, WorldMapData } from '@/shared/contracts';
import { COL, drawArrow, drawBlip, paintBase, strokeRoute } from '../mapDraw';

const REACH = 620, STEP = 140, NEAR = 0.7;
/** Minimapa circular que gira con el auto. El plano de alrededor se pinta nítido en un lienzo aparte y solo se rehace cada ~140 m. */
export class Minimap {
  private readonly ctx: CanvasRenderingContext2D; private readonly tile = document.createElement('canvas');
  private w = 0; private h = 0; private view = 0.6; private tx = 1e9; private tz = 1e9; private ts = 0;
  private src: WorldMapData | null = null;
  constructor(private readonly canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')!; }

  resize(): void {
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (w === this.w && h === this.h) return;
    this.canvas.width = this.w = w; this.canvas.height = this.h = h; this.tx = 1e9;
  }
  private paint(map: WorldMapData, x: number, z: number, scale: number): void {
    const n = Math.min(2048, Math.ceil(REACH * 2 * scale)), k = n / (REACH * 2), c = this.tile; if (c.width !== n) c.width = c.height = n;
    const g = c.getContext('2d', { alpha: false })!; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = COL.land; g.fillRect(0, 0, n, n);
    g.setTransform(k, 0, 0, k, (REACH - x) * k, (REACH - z) * k); paintBase(g, map, k, scale * 1.6); this.tx = x; this.tz = z; this.ts = k;
  }
  draw(map: WorldMapData | null, f: HudFrame, flash: boolean): void {
    const { ctx, w, h } = this;
    if (w === 0) return;
    const t = f.telemetry, unit = h / 200, R = h / 2, edge = R - 5 * unit, P = f.pursuit;
    if (map && (map !== this.src || Math.hypot(t.x - this.tx, t.z - this.tz) > STEP)) { this.src = map; this.paint(map, t.x, t.z, NEAR * unit); }
    // Se aleja con la velocidad para anticipar el camino.
    this.view += (0.68 - Math.min(1, t.speed / 90) * 0.28 - this.view) * 0.08;
    const k = this.view * unit, px = w / 2, py = h * 0.6, a = t.heading - Math.PI, c = Math.cos(a), s = Math.sin(a);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); ctx.save(); ctx.beginPath(); ctx.arc(px, R, edge, 0, 6.2832); ctx.clip();
    ctx.fillStyle = COL.land; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(c, s, -s, c, px, py);
    if (this.src) { const z = k / this.ts, n = this.tile.width * z; ctx.drawImage(this.tile, (this.tx - REACH - t.x) * k, (this.tz - REACH - t.z) * k, n, n); }
    if (f.route) {
      strokeRoute(ctx, f.route, k, -t.x * k, -t.z * k);
      ctx.lineWidth = 11 * unit; ctx.strokeStyle = COL.ink; ctx.stroke();
      ctx.lineWidth = 7 * unit; ctx.strokeStyle = f.race ? COL.amber : COL.gps; ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Cono de visión y borde sombreado.
    const v = ctx.createRadialGradient(px, py, 0, px, py, 70 * unit); v.addColorStop(0, 'rgb(243 239 228 / 0.3)'); v.addColorStop(1, 'rgb(243 239 228 / 0)');
    ctx.fillStyle = v; ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 70 * unit, -2.02, -1.12); ctx.closePath(); ctx.fill();
    const e = ctx.createRadialGradient(px, R, edge * 0.72, px, R, edge); e.addColorStop(0, 'rgb(8 11 14 / 0)'); e.addColorStop(1, 'rgb(8 11 14 / 0.62)'); ctx.fillStyle = e; ctx.fillRect(0, 0, w, h); ctx.restore();
    this.ring(px, R, edge, unit, P, flash, a);
    const lim = edge - 5 * unit;
    for (let i = 0; i < f.blips.length; i++) {
      const b = f.blips[i]!, dx = (b.x - t.x) * k, dz = (b.z - t.z) * k; let x = dx * c - dz * s, y = dx * s + dz * c + py - R; const d = Math.hypot(x, y), far = Math.hypot(dx, dz) / k; let size = 6.4 * unit;
      if (d > lim) {
        // Lo lejano se ancla al borde, más pequeño, solo si guía o amenaza.
        if (b.kind === 'rival' || (b.kind === 'breaker' && far > 380) || (b.kind === 'hideout' && far > 420) || (b.kind === 'event' && far > 420)) continue;
        x *= lim / d; y *= lim / d; size *= 0.78;
      }
      drawBlip(ctx, b.kind, px + x, R + y, size, flash);
    }
    drawArrow(ctx, px, py, 0, 12 * unit, '#fff');
  }
  /** Aro: gris en calma, parpadea en persecución y se llena de verde durante el enfriamiento. */
  private ring(x: number, y: number, r: number, unit: number, p: HudFrame['pursuit'], flash: boolean, north: number): void {
    const g = this.ctx, arc = (w: number, col: string, from = 0, to = 6.2832): void => { g.beginPath(); g.arc(x, y, r, from, to); g.lineWidth = w * unit; g.strokeStyle = col; g.stroke(); }; g.lineCap = 'butt';
    arc(8, COL.ink); arc(3, p.state === 'pursuit' ? (flash ? COL.red : COL.police) : 'rgb(243 239 228 / 0.55)');
    if (p.state === 'searching') { arc(3, 'rgb(61 220 132 / 0.25)'); arc(4.5, COL.green, -1.5708, -1.5708 + 6.2832 * Math.min(1, p.evade)); }
    const nx = x + Math.sin(north) * (r - 1 * unit), ny = y - Math.cos(north) * (r - 1 * unit); g.beginPath(); g.arc(nx, ny, 8 * unit, 0, 6.2832); g.fillStyle = COL.ink; g.fill(); g.font = `800 ${11 * unit}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = COL.paint; g.fillText('N', nx, ny + 0.5 * unit);
  }
}
