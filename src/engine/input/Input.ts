import type { ActionId, GamepadSettings, KeyBindings } from '@/shared/contracts';
import { clamp, damp } from '@/shared/random';
import { touchInput as T } from './touch';
export const DEFAULT_KEYS: KeyBindings = { throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], handbrake: ['Space'], nitro: ['ShiftLeft', 'ShiftRight'], pulse: ['KeyX'], camera: ['KeyC'], lookBack: ['KeyB'], reset: ['KeyR'], lights: ['KeyL'], map: ['KeyM'], pause: ['Escape', 'KeyP'], diagnostics: ['F3'], interact: ['Enter', 'KeyF'], shiftUp: ['KeyE'], shiftDown: ['KeyQ'], horn: ['KeyH'] };
const PAD: Partial<Record<ActionId, number>> = { pulse: 4, handbrake: 0, nitro: 2, camera: 3, reset: 8, pause: 9, lookBack: 11, lights: 12, map: 13, interact: 1, shiftUp: 5, shiftDown: 4, horn: 10 };
/** Velocidad del volante con teclas (1/s): responde al instante, afina cerca del tope y cruza rápido al contravolantear. */
export const keyRate = (into: number, speed: number): number => (into < 0 ? 13 : into < 0.45 ? 9 : 5.6 - Math.min(1.6, speed * 0.022));
/** Teclado (código físico) + mando estándar. Dirección de teclado suavizada; mando con zona muerta y curva. */
export class Input {
  throttle = 0; brake = 0; steer = 0; handbrake = false; nitro = false; lookBack = false; horn = false; lookX = 0; lookY = 0; padActive = false; enabled = false;
  private readonly down = new Set<string>(); private readonly pressed = new Set<ActionId>(); private padPrev = 0; private key = new Map<string, ActionId[]>(); private rumble = 0;
  touchVibration = true; onAction: ((a: ActionId, pad: boolean) => void) | null = null; onPad: ((c: boolean) => void) | null = null;
  constructor(private pad: GamepadSettings, keys: KeyBindings) {
    this.bind(keys); addEventListener('keydown', this.kd); addEventListener('keyup', this.ku); addEventListener('blur', this.clear); addEventListener('gamepadconnected', this.gc); addEventListener('gamepaddisconnected', this.gc); document.addEventListener('visibilitychange', this.clear);
  }
  bind(k: KeyBindings): void { this.key.clear(); for (const [a, codes] of Object.entries(k) as [ActionId, string[]][]) for (const c of codes) this.key.set(c, [...(this.key.get(c) ?? []), a]); }
  setPad(p: GamepadSettings): void { this.pad = p; }
  private readonly gc = (): void => this.onPad?.((navigator.getGamepads?.() ?? []).some((g) => g !== null));
  private readonly clear = (): void => { this.down.clear(); };
  private readonly kd = (e: KeyboardEvent): void => { const a = this.key.get(e.code); if (!a) return; if (e.code === 'F3') e.preventDefault(); if (this.enabled && !(e.target instanceof HTMLInputElement)) { if (!e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault(); this.down.add(e.code); } if (!e.repeat) for (const x of a) if (this.enabled || x === 'diagnostics') this.onAction?.(x, false); };
  private readonly ku = (e: KeyboardEvent): void => { this.down.delete(e.code); };
  private held(a: ActionId): boolean { for (const c of this.down) if (this.key.get(c)?.includes(a)) return true; return false; }
  update(dt: number, speed: number): void {
    let t = this.held('throttle') ? 1 : 0, b = this.held('brake') ? 1 : 0, hb = this.held('handbrake'), ni = this.held('nitro'), lb = this.held('lookBack'), ho = this.held('horn'); let l = this.held('left') ? 1 : 0, r = this.held('right') ? 1 : 0, analog: number | null = null; this.lookX = this.lookY = 0;
    const g = navigator.getGamepads?.()?.find((p) => p?.connected && p.mapping === 'standard') ?? null;
    if (g && this.enabled) {
      const dz = this.pad.deadzone, ax = (v: number): number => (Math.abs(v) < dz ? 0 : ((Math.abs(v) - dz) / (1 - dz)) * Math.sign(v)); const sx = ax(g.axes[0] ?? 0); analog = Math.sign(sx) * Math.pow(Math.abs(sx), this.pad.steerCurve); this.lookX = ax(g.axes[2] ?? 0); this.lookY = ax(g.axes[3] ?? 0); t = Math.max(t, g.buttons[7]?.value ?? 0); b = Math.max(b, g.buttons[6]?.value ?? 0);
      let mask = 0; g.buttons.forEach((q, i) => { if (q.pressed) mask |= 1 << i; }); for (const [a, i] of Object.entries(PAD) as [ActionId, number][]) if (mask & (1 << i) && !(this.padPrev & (1 << i))) this.onAction?.(a, true); this.padPrev = mask; const h = (a: ActionId): boolean => (mask & (1 << PAD[a]!)) !== 0; hb ||= h('handbrake'); ni ||= h('nitro'); lb ||= h('lookBack'); ho ||= h('horn'); if (mask || sx) this.padActive = true;
    }
    if (T.active && this.enabled) { t ||= T.throttle ? 1 : 0; b ||= T.brake ? 1 : 0; hb ||= T.handbrake; ni ||= T.nitro; l ||= T.left ? 1 : 0; r ||= T.right ? 1 : 0; if (T.steer) analog = T.steer; }
    if (l || r || (!analog && !this.padActive)) { const tgt = l - r; this.steer = tgt === 0 ? damp(this.steer, 0, 22, dt) : clamp(this.steer + tgt * dt * keyRate(this.steer * tgt, speed), -1, 1); if (tgt) this.padActive = false; if (Math.abs(this.steer) < 0.004) this.steer = 0; } else this.steer = -(analog ?? 0);
    this.throttle = t > this.throttle ? Math.min(t, this.throttle + dt * 9) : t; this.brake = b > this.brake ? Math.min(b, this.brake + dt * 9) : b; this.handbrake = hb; this.nitro = ni; this.lookBack = lb; this.horn = ho; this.rumble = Math.max(0, this.rumble - dt);
  }
  vibrate(strong: number, weak: number, ms: number): void {
    if (T.active && this.touchVibration && this.rumble <= 0) { this.rumble = 0.12; navigator.vibrate?.(Math.round(clamp(ms * Math.max(strong, weak), 10, 120))); return; }
    if (!this.padActive || this.pad.vibration <= 0 || this.rumble > 0) return; const g = navigator.getGamepads?.().find((p) => p?.connected); const k = this.pad.vibration; this.rumble = ms / 1000; void g?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong * k, 0, 1), weakMagnitude: clamp(weak * k, 0, 1) }).catch(() => undefined); }
  reset(): void { this.clear(); this.throttle = this.brake = this.steer = 0; this.handbrake = this.nitro = false; this.pressed.clear(); }
  dispose(): void { removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); removeEventListener('blur', this.clear); removeEventListener('gamepadconnected', this.gc); removeEventListener('gamepaddisconnected', this.gc); document.removeEventListener('visibilitychange', this.clear); }
}
