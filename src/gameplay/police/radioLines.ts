/** Momentos de una persecución con frase propia. Las `mega-*` se oyen en la calle: altavoz de la patrulla, o megáfono desde el helicóptero y los bloqueos. */
export type RadioKey = 'start' | 'spotted' | 'rammed' | 'unitdown' | 'crushed' | 'backup' | 'roadblock' | 'ram' | 'heli' | 'allunits' | 'lost' | 'search' | 'chase' | 'escape' | 'bust' | 'mega-stop' | 'mega-heli' | 'mega-wall';
export interface RadioClip { file: string; who: string; text: string; /** Quién lo grabó: una patrulla conserva siempre la misma voz. */ voice?: string }
export interface Spot { x: number; y: number; z: number; d: number; id?: number }
/** De dónde sale una voz de la calle. */
export type Source = 'near' | 'heli' | 'wall';
export type Spots = Partial<Record<Source, Spot | null>>;
const SOURCE: Partial<Record<RadioKey, Source>> = { 'mega-stop': 'near', 'mega-heli': 'heli', 'mega-wall': 'wall' };
export type RadioBook = Partial<Record<RadioKey, RadioClip[]>>;
/** Las noticias importantes interrumpen a la charla; `ttl` es cuánto aguanta en cola antes de quedar vieja (s). */
export const RADIO_RANK: Readonly<Record<RadioKey, { rank: number; ttl: number; gap: number }>> = {
  start: { rank: 4, ttl: 6, gap: 20 }, spotted: { rank: 2, ttl: 3, gap: 14 }, rammed: { rank: 2, ttl: 2, gap: 9 }, unitdown: { rank: 4, ttl: 4, gap: 5 }, crushed: { rank: 4, ttl: 4, gap: 5 }, backup: { rank: 3, ttl: 6, gap: 15 }, roadblock: { rank: 3, ttl: 4, gap: 12 }, ram: { rank: 3, ttl: 4, gap: 12 }, heli: { rank: 3, ttl: 6, gap: 20 }, allunits: { rank: 4, ttl: 6, gap: 30 }, lost: { rank: 3, ttl: 4, gap: 10 }, search: { rank: 1, ttl: 2, gap: 9 }, chase: { rank: 1, ttl: 2, gap: 9 }, escape: { rank: 5, ttl: 6, gap: 5 }, bust: { rank: 5, ttl: 6, gap: 5 }, 'mega-stop': { rank: 1, ttl: 1.5, gap: 8 }, 'mega-heli': { rank: 1, ttl: 1.5, gap: 18 }, 'mega-wall': { rank: 3, ttl: 1.5, gap: 20 },
};
/** Hasta dónde se entiende el altavoz de una patrulla (m). */
export const MEGA_REACH = 48;
const REACH: Readonly<Record<Source, number>> = { near: MEGA_REACH, heli: 90, wall: 95 };
/** Nitidez del radio 0..1: con la patrulla encima lo tapan la sirena y la estática; lejos se oye limpio. */
export const radioClarity = (near: number): number => { const t = Math.min(1, Math.max(0, (near - 35) / 165)); return t * t * (3 - 2 * t); };

export interface Voice { /** Empieza una frase y devuelve su duración, o 0 si no pudo. */ say(clip: RadioClip, mega: Spot | null, clear: number, /** Megáfono de mano en vez de altavoz de patrulla. */ hand: boolean): number }
/** Decide qué se dice, quién y cuándo: una voz a la vez, sin repetir la última frase de cada tipo. */
export class Dispatcher {
  book: RadioBook = {}; /** Frase en el aire, para el subtítulo. */ now: { who: string; text: string; mega: boolean; from: Source | null; left: number } | null = null;
  private readonly queue: { key: RadioKey; t: number }[] = []; private readonly heard = new Map<RadioKey, number>(); private readonly last = new Map<RadioKey, string>(); private chat = 5; private time = 0; private rest = 0;
  constructor(private readonly voice: Voice, private readonly random: () => number = Math.random) {}
  report(key: RadioKey): void { if (!this.book[key]?.length || this.queue.some((q) => q.key === key) || this.time - (this.heard.get(key) ?? -1e9) < RADIO_RANK[key].gap) return; this.queue.push({ key, t: 0 }); }
  /** `near`: patrulla viva más cercana. */
  step(dt: number, pursuit: 'none' | 'pursuit' | 'searching', near: Spot | null, spots: Spots = {}): void {
    const at = (s: Source): Spot | null => { const p = s === 'near' ? near : spots[s]; return p && p.d <= REACH[s] ? p : null; };
    if (pursuit === 'pursuit' && at('wall')) this.report('mega-wall');
    this.time += dt; if (this.now && (this.now.left -= dt) <= 0) { this.now = null; this.rest = 0.55; } this.rest -= dt;
    for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i]!.t += dt) > RADIO_RANK[this.queue[i]!.key].ttl) this.queue.splice(i, 1);
    if (pursuit !== 'none' && !this.now && (this.chat -= dt) <= 0) { this.chat = 6 + this.random() * 7; if (pursuit === 'searching') this.report('search'); else if (at('heli') && this.random() < 0.4) this.report('mega-heli'); else if (at('near')) this.report('mega-stop'); else this.report('chase'); }
    if (this.now || this.rest > 0 || !this.queue.length) return; this.queue.sort((a, b) => RADIO_RANK[b.key].rank - RADIO_RANK[a.key].rank); const key = this.queue.shift()!.key, from = SOURCE[key] ?? null, mega = from ? at(from) : null; if (from && !mega) return;
    let all = this.book[key]!; if (mega?.id !== undefined) { const v = [...new Set(all.map((c) => c.voice))], mine = v[mega.id % v.length]; all = all.filter((c) => c.voice === mine); }
    const fresh = all.filter((c) => c.file !== this.last.get(key)), clip = (fresh.length ? fresh : all)[Math.floor(this.random() * (fresh.length || all.length))]!, long = this.voice.say(clip, mega, radioClarity(near?.d ?? 1e9), from !== null && from !== 'near');
    if (long > 0) { this.now = { who: clip.who, text: clip.text, mega: from !== null, from, left: long }; this.heard.set(key, this.time); this.last.set(key, clip.file); }
  }
  clear(): void { this.queue.length = 0; this.now = null; this.chat = 5; this.rest = 0; }
}
