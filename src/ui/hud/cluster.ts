/** Tacómetro en rampa: segmentos inclinados que crecen con las revoluciones. */
const SEG = 44, RED_FROM = 0.88, SKEW = 0.26;
const THOUSANDS = Array.from({ length: 21 }, (_, i) => String(i));

export class Tach {
  private readonly ctx: CanvasRenderingContext2D;
  private lit = -1; private flags = -1; private max = 0; private w = 0; private h = 0;
  constructor(private readonly canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')!; }

  resize(): void {
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(this.canvas.clientWidth * dpr), h = Math.round(this.canvas.clientHeight * dpr);
    if (w === this.w && h === this.h) return;
    this.canvas.width = this.w = w; this.canvas.height = this.h = h; this.lit = -1;
  }
  draw(rpm: number, maxRpm: number, nitro: boolean, limiter: boolean): void {
    const ratio = maxRpm > 0 ? Math.min(1, Math.max(0, rpm / maxRpm)) : 0;
    const lit = Math.round(ratio * SEG), flags = (nitro ? 1 : 0) | (limiter ? 2 : 0);
    if ((lit === this.lit && flags === this.flags && maxRpm === this.max) || this.w === 0) return;
    this.lit = lit; this.flags = flags; this.max = maxRpm;
    const { ctx, w, h } = this, labelH = h * 0.26, base = h - labelH, lean = base * SKEW, step = (w - lean) / SEG, bar = step * 0.66;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < SEG; i++) {
      const t = i / (SEG - 1), top = base * (1 - (0.2 + 0.8 * Math.pow(t, 1.55))), x = i * step, red = t >= RED_FROM, s0 = (base - top) * SKEW;
      const on = i < lit;
      ctx.fillStyle = on ? (limiter || red ? '#ff3b30' : nitro ? '#7fd4ff' : '#ffb224') : red ? 'rgba(255,59,48,.42)' : 'rgba(243,239,228,.24)';
      ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x + s0, top); ctx.lineTo(x + s0 + bar, top); ctx.lineTo(x + bar, base); ctx.closePath(); ctx.fill();
    }
    ctx.font = `italic 700 ${Math.round(labelH * 0.78)}px "Saira Variable"`;
    ctx.textBaseline = 'bottom'; ctx.textAlign = 'center';
    for (let k = 1; k * 1000 <= maxRpm && k < THOUSANDS.length; k++) {
      const r = (k * 1000) / maxRpm;
      ctx.fillStyle = r >= RED_FROM ? '#ff7b72' : '#f3efe4';
      ctx.fillText(THOUSANDS[k]!, Math.min(r * (w - lean), w - labelH * 0.4), h);
    }
  }
}
