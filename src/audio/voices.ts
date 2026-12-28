import type { AudioSource3D } from '@/shared/contracts';

const KIND_BIAS = { police: 0.7, rival: 0.8, traffic: 1 } as const;
const KEEP_BIAS = 0.75; // histéresis: una voz en uso solo se cede a una fuente claramente más cercana

/**
 * Elige las N fuentes más relevantes y las asigna a ranuras estables. Todo preasignado.
 * Una ranura que pierde su fuente queda en `releasing` hasta que el llamador confirma con `free()`,
 * de modo que la voz se desvanece antes de reutilizarse.
 */
export class VoiceAllocator {
  /** Id de la fuente por ranura, -1 = libre. */
  readonly ids: Int32Array;
  /** Índice de la fuente en el arreglo del fotograma actual, -1 = ausente o en liberación. */
  readonly index: Int32Array;
  private readonly best: Int32Array;
  private readonly score: Float64Array;

  constructor(readonly size: number, private readonly maxDistance: number, private readonly sirensOnly = false) {
    this.ids = new Int32Array(size).fill(-1);
    this.index = new Int32Array(size).fill(-1);
    this.best = new Int32Array(size);
    this.score = new Float64Array(size);
  }

  select(sources: readonly AudioSource3D[], lx: number, ly: number, lz: number): void {
    const { size, best, score, ids, index } = this;
    let count = 0;
    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      if (!s || (this.sirensOnly && !s.siren)) continue;
      const dx = s.x - lx, dy = s.y - ly, dz = s.z - lz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (!(d < this.maxDistance)) continue; // descarta también NaN
      const v = d * KIND_BIAS[s.kind] * (this.slotOf(s.id) >= 0 ? KEEP_BIAS : 1);
      if (count === size && v >= (score[count - 1] ?? 0)) continue;
      let j = count < size ? count++ : size - 1;
      while (j > 0 && (score[j - 1] ?? 0) > v) { score[j] = score[j - 1] ?? 0; best[j] = best[j - 1] ?? 0; j--; }
      score[j] = v; best[j] = i;
    }
    index.fill(-1);
    for (let j = 0; j < count; j++) {
      const at = best[j] ?? 0, src = sources[at];
      if (!src) continue;
      const slot = this.slotOf(src.id);
      if (slot >= 0) { index[slot] = at; best[j] = -1; }
    }
    for (let j = 0; j < count; j++) {
      const at = best[j] ?? -1, src = at >= 0 ? sources[at] : undefined;
      if (!src) continue;
      const slot = ids.indexOf(-1);
      if (slot < 0) break; // las ranuras en liberación quedarán libres en breve
      ids[slot] = src.id; index[slot] = at;
    }
  }

  slotOf(id: number): number { return id < 0 ? -1 : this.ids.indexOf(id); }
  free(slot: number): void { this.ids[slot] = -1; this.index[slot] = -1; }
}
