import type { Lot } from '../types';
/** Losa transitable en el marco local de la parcela: y = y0 + gu·u + gv·v (u, v desde el centro de la parcela). */
export interface Slab { u: number; v: number; hw: number; hd: number; y0: number; gu: number; gv: number; kind: 'park' | 'lane' | 'drive' }
/** Cota de la losa sobre el solar nivelado. */
const LIFT = 0.06;
export const DRIVE_U = 0.3;
/** Pavimentos de una parcela. La malla, el suelo físico y la vegetación usan esta misma descripción. */
export function slabsOf(l: Lot): Slab[] {
  const out: Slab[] = [], sx = l.sx ?? 0, sz = l.sz ?? 0, b = l.b ?? 0, front = -l.d / 2, rise = (l.f ?? 0) + sz * front;
  // Tramo entre el frente de la parcela (cota h0) y la acera: entra un poco bajo ella para no dejar rendija.
  const lane = (u: number, hw: number, h0: number, kind: Slab['kind'], gu = 0): void => { if (b < 0.05) return; const gv = -(rise - h0) / b, z1 = front - b - 0.25; out.push({ u, v: (front + z1) / 2, hw, hd: (front - z1) / 2, y0: h0 - gv * front - gu * u, gu, gv, kind }); };
  if (l.kind === 'winery') { out.push({ u: 0, v: 0, hw: l.w / 2, hd: l.d / 2, y0: LIFT, gu: 0, gv: 0, kind: 'park' }); lane(0, 4.6, LIFT, 'lane'); }
  else if (l.kind === 'parking' || l.kind === 'yard') {
    out.push({ u: 0, v: 0, hw: l.w / 2, hd: l.d / 2, y0: LIFT, gu: sx, gv: sz, kind: 'park' });
    lane(0, b < 3 ? l.w / 2 : 4, LIFT + sz * front, 'lane', b < 3 ? sx : 0);
  } else if (l.kind === 'house') lane(l.w * DRIVE_U, 2.6, 0.05, 'drive');
  else if (l.kind === 'warehouse') lane(0, l.w / 2, 0.05, 'lane', sx);
  return out;
}
