/** Lo propio de jugar en un teléfono: pantalla completa, horizontal, pantalla encendida y permiso de inclinación. */
import { PHONE } from '@/shared/device';
import { game, toast, useUi } from './store';

const installed = (): boolean => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const canFullscreen = (): boolean => typeof document.documentElement.requestFullscreen === 'function';
let declined = false;
export async function goFullscreen(): Promise<void> {
  declined = false;
  try {
    if (!document.fullscreenElement && canFullscreen()) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch { /* iPhone no lo permite desde Safari: allí se instala en la pantalla de inicio. */ }
}
let tiltAsked = false;
/** iOS exige pedirlo dentro de un toque. Devuelve false si el jugador lo niega. */
export async function askTilt(): Promise<boolean> {
  tiltAsked = true;
  const D = globalThis.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
  if (!D) return false;
  try { return !D.requestPermission || (await D.requestPermission()) === 'granted'; } catch { return false; }
}
export function tiltFailed(): void { if (useUi.getState().settings?.touch.steering !== 'tilt') return; game().updateSettings({ touch: { steering: 'slide' } }); toast('Sin sensor de inclinación', 'El navegador no lo permite. Se gira deslizando el pulgar.', 'bad'); }

export function installPhone(root: HTMLElement): () => void {
  if (!PHONE) return () => undefined;
  root.classList.add('phone');
  const portrait = matchMedia('(orientation: portrait)');
  const tap = (): void => {
    if (!installed() && !document.fullscreenElement && !declined) void goFullscreen();
    if (!tiltAsked && useUi.getState().settings?.touch.steering === 'tilt') void askTilt().then((ok) => { if (!ok) tiltFailed(); });
  };
  const full = (): void => { if (!document.fullscreenElement) declined = true; }; // salió a propósito: no se insiste
  const turn = (): void => { if (!portrait.matches) { useUi.setState({ upright: false }); return; } if (useUi.getState().screen === 'driving') { game().pause(); useUi.setState({ upright: true }); } };
  const block = (e: Event): void => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); };
  let lock: WakeLockSentinel | null = null;
  const awake = (): void => {
    const on = useUi.getState().screen === 'driving' && !document.hidden;
    if (on && (!lock || lock.released)) navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => undefined);
    else if (!on && lock) { void lock.release(); lock = null; }
  };
  const off = useUi.subscribe((s, p) => { if (s.screen !== p.screen) { awake(); turn(); } });
  root.addEventListener('click', tap, true); document.addEventListener('fullscreenchange', full); portrait.addEventListener('change', turn); document.addEventListener('visibilitychange', awake); document.addEventListener('contextmenu', block); document.addEventListener('gesturestart', block);
  return () => { off(); void lock?.release(); root.removeEventListener('click', tap, true); document.removeEventListener('fullscreenchange', full); portrait.removeEventListener('change', turn); document.removeEventListener('visibilitychange', awake); document.removeEventListener('contextmenu', block); document.removeEventListener('gesturestart', block); };
}
