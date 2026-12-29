import type { Screen } from '@/shared/contracts';
import { useUi } from './store';

/** Pantallas puramente de interfaz: se abren desde menú o pausa y vuelven a donde estaban. */
type Sub = Extract<Screen, 'map' | 'career' | 'stats' | 'settings' | 'credits' | 'party'>;
let origin: Screen = 'menu';

export function openSub(screen: Sub): void {
  const from = useUi.getState().screen;
  if (from === 'menu' || from === 'paused' || from === 'results') origin = from;
  useUi.setState({ screen });
}
export function closeSub(): void { useUi.setState({ screen: origin }); }
export const openedFromPause = (): boolean => origin === 'paused';

export type GarageTab = 'ficha' | 'comparar' | 'apariencia' | 'ajustes' | 'taller';
export const garageEntry: { tab: GarageTab } = { tab: 'ficha' };
