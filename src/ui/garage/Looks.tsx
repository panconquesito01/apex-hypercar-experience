/** Personalización: solo cambia cómo se ve el auto. */
import { useState } from 'react';
import type { VehicleBuild } from '@/shared/contracts';
import { Slider, Stepper, Swatches } from '../components';
import { hexToHsl, hslToHex, type Hsl } from '../format';
import { CALIPERS, FINISH, PAINTS, RIMS } from '../labels';
import { game } from '../store';

export function Look({ id, build }: { id: string; build: VehicleBuild }) {
  const set = (patch: Partial<VehicleBuild>): void => game().setBuild(id, patch);
  // HSL local: el tono no se pierde al pasar por grises, donde el hexadecimal ya no lo guarda.
  const [mix, setMix] = useState<{ hex: string; hsl: Hsl }>(() => ({ hex: build.paint, hsl: hexToHsl(build.paint) }));
  if (mix.hex !== build.paint) setMix({ hex: build.paint, hsl: hexToHsl(build.paint) });
  const hsl = mix.hsl;
  const blend = (p: Partial<Hsl>): void => { const next = { ...hsl, ...p }, hex = hslToHex(next); setMix({ hex, hsl: next }); set({ paint: hex }); };
  return (
    <>
      <Swatches label="Carrocería" value={build.paint} items={PAINTS} onChange={(paint) => set({ paint })} />
      <Slider label="Tono" value={hsl.h} min={0} max={359} step={3} format={(v) => `${v}°`} onChange={(h) => blend({ h })} track="linear-gradient(90deg,#f33,#ff3,#3f3,#3ff,#33f,#f3f,#f33)" />
      <Slider label="Intensidad" value={hsl.s} min={0} max={100} step={2} format={(v) => `${v} %`} onChange={(s) => blend({ s })} track={`linear-gradient(90deg,${hslToHex({ ...hsl, s: 0 })},${hslToHex({ ...hsl, s: 100 })})`} />
      <Slider label="Luz" value={hsl.l} min={4} max={94} step={2} format={(v) => `${v} %`} onChange={(l) => blend({ l })} track={`linear-gradient(90deg,#0a0a0a,${hslToHex({ ...hsl, l: 50 })},#f4f4f4)`} />
      <Stepper label="Acabado" value={build.finish} options={(Object.keys(FINISH) as VehicleBuild['finish'][]).map((v) => ({ v, t: FINISH[v] }))} onChange={(finish) => set({ finish })} />
      <Slider label="Barniz" value={build.clearcoat} min={0} max={1} step={0.05} onChange={(clearcoat) => set({ clearcoat })} />
      <Swatches label="Rines" value={build.rims} items={RIMS} onChange={(rims) => set({ rims })} />
      <Swatches label="Pinzas de freno" value={build.calipers} items={CALIPERS} onChange={(calipers) => set({ calipers })} />
      <Slider label="Altura" value={build.rideHeight} min={-1} max={1} step={0.1} format={(v) => (v === 0 ? 'De serie' : `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)} %`)} onChange={(rideHeight) => set({ rideHeight })} />
    </>
  );
}
