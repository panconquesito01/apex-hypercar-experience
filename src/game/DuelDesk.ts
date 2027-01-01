/** Retos entre jugadores, del lado de quien juega: arma la ruta, entra a la parrilla y obedece al servidor. */
import { toast } from '@/ui/store';
import { useNet } from '@/net/Online';
import type { DuelSay, DuelSpec, DuelView } from '@/net/challenge';
import { RaceManager } from '@/gameplay/races/RaceManager';
import { duelDef, honest, planDuel, type DuelPlan } from '@/gameplay/races/duel';
import type { DuelApi } from '@/shared/contracts';
import type { Game } from './Game';

const OVER = new Set(['FINISHED', 'CANCELLED', 'EXPIRED', 'DISCONNECTED']);
export class DuelDesk {
  /** Carrera del reto en curso en este equipo. */ private race: RaceManager | null = null; private spec: DuelSpec | null = null; private loading = ''; private paid = ''; private at = NaN; private goal = -1; private lagT = 0;
  constructor(private readonly g: Game) {}
  /** En la parrilla o corriendo un reto. */ get on(): boolean { return this.race !== null && this.g.race === this.race; }
  /** Sin nitro por las reglas del reto. */ get dry(): boolean { return this.on && !this.spec!.nitro; }
  /** El tráfico de los vecinos no se mezcla con el reto. */ get quiet(): boolean { return this.on && !this.spec!.traffic; }
  /** ¿El auto de este jugador es sólido para mí ahora? */ readonly solid = (id: number): boolean => !this.on || (this.spec!.collisions && !!useNet.getState().duel?.racers.some((r) => r.id === id && !r.out));
  private get view(): DuelView | null { return useNet.getState().duel; }

  readonly api: DuelApi = {
    plan: (pts, loop, rule, laps) => { const p = planDuel(this.g.graph, pts, loop, rule, laps); return typeof p === 'string' ? { error: p } : { pts: p.pts, cps: p.cps, length: p.length, line: p.line, start: [p.path.x[0]!, p.path.z[0]!] }; },
    send: (s) => this.g.net$.send({ t: 'challenge:create', spec: s }),
    accept: () => { const v = this.view; if (!v) return; if (this.g.police.active) { toast('Ahora no se puede', 'Primero escapa de la policía.', 'bad'); return; } this.g.net$.send({ t: 'challenge:accept', id: v.id }); },
    decline: (change) => { const v = this.view; if (!v) return; this.g.net$.send({ t: 'challenge:decline', id: v.id, ...(change && { change }) }); useNet.setState({ duel: null }); },
    cancel: () => { const v = this.view; if (v) this.g.net$.send({ t: 'challenge:cancel', id: v.id }); if (this.on) this.leave(); },
    rematch: () => { const v = this.view; if (v) this.g.net$.send({ t: 'challenge:rematch', id: v.id }); },
    close: () => useNet.setState({ duel: null }),
  };

  hear(m: DuelSay): void {
    const v = this.view, me = useNet.getState().me; switch (m.t) {
      case 'challenge:error': toast('Reto', m.text, 'bad'); return;
      case 'challenge:invite': { const p = this.plan(m.c.spec); if (!p) { this.g.net$.send({ t: 'challenge:decline', id: m.c.id }); useNet.setState({ duel: null }); toast('Reto descartado', 'La ruta que llegó no coincide con las calles.', 'bad'); return; } this.g.audio.play('checkpoint', { gain: 0.7 }); return; }
      case 'challenge:countdown': this.at = m.at; return;
      case 'challenge:start': return;
      case 'challenge:checkpoint': case 'challenge:finish': if (v?.id === m.id) { useNet.setState({ duel: { ...v, racers: v.racers.map((r) => (r.id === m.who ? { ...r, cp: m.cp, ...(m.t === 'challenge:finish' && { time: m.time }) } : r)) } }); if (m.t === 'challenge:finish' && m.who !== me) toast(`${v.racers.find((r) => r.id === m.who)?.name ?? 'Tu rival'} llegó a la meta`, undefined, 'info'); } return;
      case 'challenge:results': { const mine = m.c.racers.find((r) => r.id === me); if (mine?.reward && this.paid !== m.c.id) { this.paid = m.c.id; this.g.profile.credits += mine.reward; this.g.publish(); void this.g.save(); } this.g.audio.play(mine?.place === 1 ? 'win' : 'checkpoint'); return; }
      case 'challenge:state': { const c = m.c, mine = c.racers.find((r) => r.id === me), fresh = v?.id !== c.id; if (OVER.has(c.phase) && c.phase !== 'FINISHED') { if (c.reason) toast(c.phase === 'EXPIRED' ? 'El reto venció' : 'Reto cancelado', c.reason, 'info'); useNet.setState({ duel: null }); this.stop(); return; } if (!mine) { if (!fresh) useNet.setState({ duel: null }); return; } if (c.phase === 'FINISHED' && fresh) return; useNet.setState({ duel: c }); this.g.net$.sync(); if (c.phase === 'PREPARING' && !mine.ready && !mine.out && this.loading !== c.id) { this.loading = c.id; void this.enter(c); } if (c.phase === 'COUNTDOWN') this.at = c.at; if (c.phase === 'FINISHED' || mine.out) { if (mine.out && mine.out !== 'abandono' && this.on) toast('Quedaste fuera del reto', c.reason, 'bad'); this.stop(); } return; }
    }
  }
  private plan(s: DuelSpec): DuelPlan | null { const p = planDuel(this.g.graph, s.pts, s.loop, s.rule, s.laps); return typeof p !== 'string' && honest(p, s) ? p : null; }
  private async enter(c: DuelView): Promise<void> {
    const g = this.g, p = this.plan(c.spec), me = useNet.getState().me, i = c.racers.findIndex((r) => r.id === me), id = c.id; this.at = NaN; this.goal = -1; if (!p) { this.api.cancel(); return; } g.clearWaypoint(); this.spec = c.spec;
    const ok = await g.enterWorld('Preparando el reto', (car) => { const r = (this.race = g.race = new RaceManager(duelDef(p, c.spec, c.racers.length), p.path, g.lib, g.physics, g.net, 'normal')); r.onCheckpoint = (last) => g.audio.play(last ? 'win' : 'checkpoint'); r.prepareOnline(car, i, c.racers.length, () => this.others()); g.net$.sync(); });
    if (!ok || this.view?.id !== id || !this.on) { g.net$.send({ t: 'challenge:cancel', id }); this.stop(); return; } g.police.enabled = false; g.traffic.enabled = c.spec.traffic; if (!c.spec.traffic) g.traffic.clear(); g.net$.send({ t: 'challenge:ready', id });
  }
  private others(): { name: string; progress: number; done: number }[] { const v = this.view; if (!v) return []; const done = v.racers.filter((r) => r.time !== null).sort((a, b) => a.time! - b.time!); return v.racers.filter((r) => r.id !== useNet.getState().me && !r.out).map((r) => ({ name: r.name, progress: this.g.net$.remotes.get(r.id)?.buffer.pose.progress ?? 0, done: done.indexOf(r) + 1 })); }

  /** Cada cuadro: la cuenta regresiva sale del reloj del servidor y los controles se cotejan con los que él vio. */
  tick(dt: number): void {
    const r = this.race; if (!r) return; if (!this.on) { this.forget(); return; } if (r.locked) { const s = this.g.net$.until(this.at) / 1000; if (s <= 3) r.startIn(s); return; } if (r.done) return;
    const seen = this.view?.racers.find((q) => q.id === useNet.getState().me)?.cp ?? r.passed; this.lagT = seen < r.passed ? this.lagT + dt : 0; if (this.lagT > 4) { this.lagT = 0; r.rewind(seen); toast('Falta un control', 'La red se cortó al cruzarlo: vuelve a pasar por él.', 'bad'); }
    if (r.def.rule === 'free' && this.goal !== r.passed) { this.goal = r.passed; const n = r.next; this.g.gps.set(n.x, n.z); }
  }
  /** La carrera de aquí terminó: se sigue rodando mientras llegan los demás. */
  arrived(): void { const o = this.race?.outcome; this.leave(); if (o && this.view?.phase === 'RACING') toast('Cruzaste la meta', 'Los resultados salen cuando lleguen los demás.', 'good'); }
  /** El servidor dio por terminado el reto. Si ya se cruzó la meta, se deja ver la llegada. */
  private stop(): void { if (this.on && !this.race!.done) this.leave(); }
  private leave(): void { const g = this.g; if (this.on) { g.endRace(); g.freeStreets(); } this.forget(); }
  private forget(): void { const was = this.race; this.race = null; this.spec = null; this.at = NaN; if (was?.def.rule === 'free') this.g.gps.clear(); this.g.net$.sync(); }
  /** Se cerró la partida compartida. */
  cut(): void { this.stop(); useNet.setState({ duel: null }); }
}
