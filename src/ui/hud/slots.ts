/** Escritores de DOM que solo tocan el nodo cuando cambia el valor mostrado. */
export class NumSlot {
  private last = NaN;
  constructor(private readonly el: HTMLElement, private readonly fmt: (n: number) => string) {}
  /** `n` debe venir ya cuantizado a lo que se muestra. */
  set(n: number): void { if (n !== this.last) { this.last = n; this.el.textContent = this.fmt(n); } }
}
export class StrSlot {
  private last: string | null = null;
  constructor(private readonly el: HTMLElement) {}
  set(s: string): boolean { if (s === this.last) return false; this.last = s; this.el.textContent = s; return true; }
}
export class ClassSlot {
  private last: boolean | null = null;
  constructor(private readonly el: Element, private readonly name: string) {}
  set(on: boolean): void { if (on !== this.last) { this.last = on; this.el.classList.toggle(this.name, on); } }
}
/** Barra por transform: 200 pasos bastan para que se vea continua. */
export class BarSlot {
  private last = -1;
  constructor(private readonly el: HTMLElement) {}
  set(v: number): void { const q = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 200); if (q !== this.last) { this.last = q; this.el.style.transform = `scaleX(${q / 200})`; } }
}
