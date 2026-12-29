import * as THREE from 'three';
/** El alfa del destino de escena distingue auto, piso normal y piso mojado: un efecto translúcido no debe tocarlo, o deja manchas de reflejo sobre los autos y borra el del asfalto. */
export const KEEP_MASK = { blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
/** Convierte la mezcla de un material a su equivalente que conserva el alfa del destino. */
export function keepMask(o: THREE.Object3D): void {
  o.traverse((q) => { const list = (q as THREE.Mesh).material; for (const m of Array.isArray(list) ? list : list ? [list] : []) { if (!m.transparent) continue; if (m.blending === THREE.NormalBlending || m.blending === THREE.AdditiveBlending) { m.blendDst = m.blending === THREE.AdditiveBlending ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrc = m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor; m.blendEquation = THREE.AddEquation; m.blending = THREE.CustomBlending; } if (m.blending === THREE.CustomBlending) Object.assign(m, KEEP_MASK); } });
}
