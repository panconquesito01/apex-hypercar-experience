import type { PursuitHud, RaceKind } from '@/shared/contracts';
import { fmtClock, fmtDistance, fmtInt, fmtTime, speedUnit, toSpeed, type Units } from '../format';
import { KIND } from '../labels';
import { snd } from '../nav';
import { hudFrame, useUi } from '../store';
import { Tach } from './cluster';
import { Minimap } from './minimap';
import { BarSlot, ClassSlot, NumSlot, StrSlot } from './slots';

export const ROWS = 8, TAGS = 7;
const STATE: Record<PursuitHud['state'], string> = { none: '', pursuit: 'Persecución', searching: 'Enfriamiento: escóndete', cooldown: 'Zona despejada' };
const GEAR = ['R', 'N', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const digit = (n: number): string => String(n);
const isScored = (k: RaceKind): boolean => k === 'drift' || k === 'speedtrap';

/** Un único requestAnimationFrame: lee `hudFrame` y escribe nodos ya existentes. */
export function startHud(root: HTMLElement): () => void {
  const q = (n: string): HTMLElement => root.querySelector<HTMLElement>(`[data-h="${n}"]`)!;
  const all = (n: string): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(`[data-h="${n}"]`)];
  let units: Units = 'kmh';
  const dist = (dm: number): string => fmtDistance(dm, units);

  const tach = new Tach(q('tach') as HTMLCanvasElement), mini = new Minimap(q('mini') as HTMLCanvasElement);
  const digits = all('digit').map((e) => ({ n: new NumSlot(e, digit), dim: new ClassSlot(e, 'dim') }));
  const unit = new StrSlot(q('unit')), gear = new StrSlot(q('gear')), gearHot = new ClassSlot(q('gear'), 'hot');
  const nitro = new BarSlot(q('nitro')), nitroOn = new ClassSlot(q('nitrobox'), 'on'), boost = new BarSlot(q('boost')), hand = new ClassSlot(q('hand'), 'on'), drift = new ClassSlot(q('drift'), 'on');
  const pulse = new BarSlot(q('pulse')), pulseOn = new ClassSlot(q('pulsebox'), 'on'), dragBox = new ClassSlot(q('dragbox'), 'gone'), shift = new StrSlot(q('shift')), shiftGo = new ClassSlot(q('shift'), 'go'), shiftLate = new ClassSlot(q('shift'), 'late'), eheat = new BarSlot(q('eheat'));
  const district = new StrSlot(q('district')), clock = new NumSlot(q('clock'), (m) => fmtClock(m / 60));
  const promptBox = new ClassSlot(q('prompt'), 'show'), promptKey = new StrSlot(q('pkey')), promptText = new StrSlot(q('ptext')), promptHasKey = new ClassSlot(q('pkey'), 'gone');
  let promptRaw: string | null = null;

  const raceOn = new ClassSlot(root, 'racing'), raceName = new StrSlot(q('rname')), raceKind = new StrSlot(q('rkind'));
  const pos = new NumSlot(q('pos'), digit), racers = new NumSlot(q('racers'), (n) => `/${n}`), posBox = new ClassSlot(q('posbox'), 'gone');
  const lap = new NumSlot(q('lap'), (n) => `${Math.floor(n / 1000)}/${n % 1000}`), lapBox = new ClassSlot(q('lapbox'), 'gone');
  const time = new NumSlot(q('time'), (n) => fmtTime(n / 10, 1)), timeLabel = new StrSlot(q('tlabel')), timeHot = new ClassSlot(q('time'), 'hot');
  const remain = new NumSlot(q('remain'), dist), remainBox = new ClassSlot(q('remainbox'), 'gone');
  const score = new NumSlot(q('score'), fmtInt), target = new NumSlot(q('target'), (n) => `/ ${fmtInt(n)}`), scoreBox = new ClassSlot(q('scorebox'), 'gone'), targetBox = new ClassSlot(q('target'), 'gone'), scoreBar = new BarSlot(q('scorebar'));
  const rows = all('row').map((e) => ({
    show: new ClassSlot(e, 'gone'), me: new ClassSlot(e, 'me'), p: new NumSlot(e.children[0] as HTMLElement, digit), n: new StrSlot(e.children[1] as HTMLElement),
    g: new NumSlot(e.children[2] as HTMLElement, (v) => (v === 0 ? '—' : `${v < 0 ? '▲' : '▼'} ${dist(Math.abs(v))}`)),
  }));

  const count = new ClassSlot(q('count'), 'show'), countN = new NumSlot(q('countn'), (n) => (n > 0 ? String(n) : '¡YA!')), countGo = new ClassSlot(q('count'), 'go'), countLamps = all('clamp').map((e) => new ClassSlot(e, 'on'));
  const chase = new ClassSlot(q('pursuit'), 'show'), chaseState = new StrSlot(q('pstate')), chaseLamps = all('lamp').map((e) => new ClassSlot(e, 'on')), calm = new ClassSlot(q('pursuit'), 'calm');
  const evade = new BarSlot(q('evade')), bust = new BarSlot(q('bust')), bustHot = new ClassSlot(q('bustbox'), 'hot'), unitsN = new NumSlot(q('units'), digit), dur = new NumSlot(q('dur'), (n) => fmtTime(n, 0)), bounty = new NumSlot(q('bounty'), fmtInt), evLabel = new StrSlot(q('evlabel')), backupBox = new ClassSlot(q('backupbox'), 'gone'), backup = new NumSlot(q('backup'), (n) => `${n} s`), taken = new NumSlot(q('taken'), digit), evaded = new NumSlot(q('evaded'), digit), faults = new NumSlot(q('faults'), digit), cost = new NumSlot(q('cost'), fmtInt);
  const announce = q('announce'), announceText = q('announcetext');

  const tags = all('tag').map((e) => ({ e, show: new ClassSlot(e, 'show'), n: new StrSlot(e.children[0] as HTMLElement), d: new NumSlot(e.children[1] as HTMLElement, dist) }));
  let lastMini = -1e9, lastSlow = -1e9, lastCount = -1, announceAt = -1e9, announceOn = false, lastDistrict = '', raf = 0;
  const resize = (): void => { tach.resize(); mini.resize(); lastMini = -1e9; };
  const ro = new ResizeObserver(resize);
  ro.observe(q('tach')); ro.observe(q('mini'));
  resize();

  const frame = (now: number): void => {
    raf = requestAnimationFrame(frame);
    const st = useUi.getState(), f = hudFrame, t = f.telemetry, r = f.race, p = f.pursuit;
    const u = st.settings?.gameplay.units ?? 'kmh';
    if (u !== units) { units = u; lastSlow = -1e9; }

    // Cuadro de instrumentos
    const v = Math.min(999, Math.round(toSpeed(t.speed, units)));
    digits[0]!.n.set(Math.floor(v / 100)); digits[0]!.dim.set(v < 100);
    digits[1]!.n.set(Math.floor(v / 10) % 10); digits[1]!.dim.set(v < 10);
    digits[2]!.n.set(v % 10); digits[2]!.dim.set(false);
    const limiter = t.rpm >= t.maxRpm * 0.96;
    tach.draw(t.rpm, t.maxRpm, t.nitroActive, limiter);
    gear.set(GEAR[t.gear + 1] ?? 'N'); gearHot.set(limiter);
    nitro.set(t.nitro); nitroOn.set(t.nitroActive); boost.set(t.boost); hand.set(t.handbrake); drift.set(t.drifting); pulse.set(t.pulse); pulseOn.set(t.pulseOn);
    const drag = r?.kind === 'drag'; dragBox.set(!drag); if (r && drag) { shift.set(r.shift === 'ready' ? (r.countdown > 0 ? 'Mantén ahí' : 'Cambia ya') : r.shift === 'late' ? (r.countdown > 0 ? 'Muy alto' : 'Pasado') : r.shift === 'perfect' ? '¡Perfecto!' : 'Motor'); shiftGo.set(r.shift === 'ready' || r.shift === 'perfect'); shiftLate.set(r.shift === 'late'); eheat.set(r.engineHeat); }

    // Carrera
    raceOn.set(r !== null);
    if (r) {
      pos.set(r.position); racers.set(r.racers); posBox.set(r.racers <= 1);
      lap.set(r.lap * 1000 + r.laps); lapBox.set(r.laps <= 1);
      const limited = r.timeLimit > 0, left = limited ? Math.max(0, r.timeLimit - r.time) : r.time;
      time.set(Math.floor(left * 10)); timeLabel.set(limited ? 'Tiempo límite' : 'Tiempo'); timeHot.set(limited && left < 10);
      const scored = isScored(r.kind) || r.targetScore > 0;
      scoreBox.set(!scored);
      if (scored) { score.set(Math.round(r.score)); targetBox.set(r.targetScore <= 0); target.set(Math.round(r.targetScore)); scoreBar.set(r.targetScore > 0 ? r.score / r.targetScore : 0); }
    }
    const c = r ? r.countdown : -1;
    if (c !== lastCount) {
      lastCount = c;
      count.set(c >= 0);
      if (c >= 0) { countN.set(c); countGo.set(c === 0); for (let i = 0; i < countLamps.length; i++) countLamps[i]!.set(c === 0 || i < 4 - c); snd(c > 0 ? 'countdown' : 'go'); }
    }

    // Persecución
    const chased = p.level > 0 && p.state !== 'none';
    chase.set(chased);
    if (chased) {
      chaseState.set(p.hidden ? 'Escondido' : STATE[p.state]); evLabel.set(p.state === 'searching' ? 'Enfriamiento' : 'Escape'); backupBox.set(p.backup <= 0); backup.set(Math.ceil(p.backup)); taken.set(p.taken); evaded.set(p.evaded); faults.set(p.infractions); cost.set(Math.round(p.cost / 100) * 100); calm.set(p.state === 'cooldown');
      for (let i = 0; i < chaseLamps.length; i++) chaseLamps[i]!.set(i < p.level);
      evade.set(p.evade); bust.set(p.bust); bustHot.set(p.bust > 0.55);
      unitsN.set(p.units); dur.set(Math.floor(p.duration)); bounty.set(Math.round(p.bounty / 10) * 10);
    }

    for (let i = 0; i < TAGS; i++) { const g = tags[i]!, v = f.tags[i]; g.show.set(!!v); if (v) { g.n.set(v.name); g.d.set(v.dist < 100 ? Math.round(v.dist) : Math.round(v.dist / 10) * 10); g.e.style.transform = `translate(${(v.x * root.clientWidth).toFixed(1)}px, ${(v.y * root.clientHeight).toFixed(1)}px) translate(-50%, -100%)`; } }
    // Aviso contextual
    if (f.prompt !== promptRaw) {
      promptRaw = f.prompt;
      promptBox.set(promptRaw !== null);
      if (promptRaw !== null) { const cut = promptRaw.indexOf(' — '); promptHasKey.set(cut < 0); promptKey.set(cut < 0 ? '' : promptRaw.slice(0, cut)); promptText.set(cut < 0 ? promptRaw : promptRaw.slice(cut + 3)); }
    }
    // Entrada a un distrito
    if (f.district !== lastDistrict) {
      lastDistrict = f.district; district.set(lastDistrict); 
      if (lastDistrict) { announceText.textContent = lastDistrict; announceAt = now; announceOn = true; announce.classList.add('show'); }
    }
    if (announceOn && now - announceAt > 3600) { announceOn = false; announce.classList.remove('show'); }

    if (now - lastSlow >= 200) {
      lastSlow = now;
      unit.set(speedUnit(units)); clock.set(Math.floor(f.clock * 60));
      if (r) {
        raceName.set(r.name); raceKind.set(KIND[r.kind]);
        remainBox.set(r.remaining <= 0);
        remain.set(r.remaining >= 1000 ? Math.round(r.remaining / 100) * 100 : Math.round(r.remaining / 10) * 10);
        let me = -1;
        for (let i = 0; i < r.standings.length; i++) if (r.standings[i]!.isPlayer) me = i;
        // Si hay más corredores que filas, la ventana sigue al jugador.
        const from = Math.max(0, Math.min(r.standings.length - ROWS, me - (ROWS >> 1)));
        for (let i = 0; i < ROWS; i++) {
          const row = rows[i]!, s = r.racers > 1 ? r.standings[from + i] : undefined;
          row.show.set(!s);
          if (!s) continue;
          row.me.set(s.isPlayer); row.p.set(from + i + 1); row.n.set(s.name);
          // El signo sale del orden de la tabla, no del signo de `gap`.
          row.g.set(s.isPlayer ? 0 : Math.max(1, Math.round(Math.abs(s.gap))) * (from + i < me ? -1 : 1));
        }
      }
    }
    if (now - lastMini >= 64) { lastMini = now; mini.draw(st.map, f, !st.settings?.gameplay.reducedMotion && (now % 600) < 300); }
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
