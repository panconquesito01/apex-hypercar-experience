import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Une la plantilla, el rótulo y el mapa (este último lo escribe `npm run world:generate`). */
export function bootMarkup(root: string): string {
  const at = (f: string): string => readFileSync(join(root, 'src/ui/boot', f), 'utf8'), T = JSON.parse(at('type.json')) as { apex: string; apexW: number; apexH: number; font: string }, v: Record<string, string> = { ...(JSON.parse(at('map.json')) as Record<string, string>), FONT: T.font, APEX: T.apex, APEXW: String(T.apexW + 100), APEXH: String(T.apexH) };
  return at('boot.html').replace(/%([A-Z]+)%/g, (m, k: string) => v[k] ?? m);
}
/** Incrusta la pantalla de arranque en el HTML: se pinta con el primer byte, sin esperar al código del juego. */
export const bootScreen = (root: string): Plugin => ({ name: 'apex-arranque', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('<!--arranque-->', () => bootMarkup(root)) } });
