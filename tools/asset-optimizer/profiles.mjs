// Reglas por modelo. `length` (m) solo se usa cuando la escala del archivo no es 1/100.
export const PROFILES = {
  'ccx': { scale: 100 }, 'one-1': { scale: 100 }, 'agera-rs': { length: 4.293 }, 'regera': { scale: 100 },
  'gemera': { scale: 100 }, 'jesko-absolut': { scale: 100 }, 'cc850': { scale: 100 }, 'jesko-attack': { scale: 100 },
};
/** Triángulos objetivo por nivel. lod0 conserva el original salvo que supere el tope. */
export const LODS = [
  { id: 'lod0', target: 320000, error: 0.0015, tex: 1024, interior: true },
  { id: 'lod1', target: 75000, error: 0.006, tex: 512, interior: true },
  { id: 'lod2', target: 22000, error: 0.02, tex: 256, interior: false },
  { id: 'lod3', target: 5000, error: 0.08, tex: 0, interior: false },
];
export function roleOf(name, id) {
  const n = name.replace(/Koenigsegg_[A-Za-z0-9]+_\d{4}/g, '');
  if (/LightEmissive/i.test(n)) return 'drop';
  if (/red_?glass|GlassRed|^phong1$/i.test(n) && !(id === 'agera-rs')) return 'glassRed';
  if (id === 'agera-rs' && n === 'phong1') return 'light';
  if (/Glass_Light|GLASS_LIGHTS|GlassClear/i.test(n)) return 'glassLight';
  if (/window|(^|_)glass1?$|^GLASS$|BLACK_GLASS/i.test(n)) return /BLACK_GLASS/.test(n) ? 'trim' : 'glass';
  if (/^(bodyKit1_Paint|_?Paint_Material|MAIN_COLOR|AttackMI_1361040001|gemeraCSR2_CarPaint|PAINT$)/.test(n) || /Paint_Material1?$/.test(n)) return 'paint';
  if (id === 'gemera' && n === 'Paint') return 'accent';
  if (/caliper_color|Calliper(Gloss|A_Zone)/i.test(n) || /CalliperGloss/i.test(n)) return 'caliper';
  if (/tyre|tire3/i.test(n)) return 'tire';
  if (/3DWheel/i.test(n)) return 'wheel';
  if (/rim/i.test(n)) return 'rim';
  if (/CALIP_BREAK|Change_Brake/i.test(n)) return 'brake';
  if (/carbon/i.test(n)) return 'carbon';
  if (/LightA|LightB|_Light1$|LIGHTS_MET/i.test(n)) return 'light';
  if (/badge|logo|plate|stitch|costura|grill|grid|gruid/i.test(n)) return 'detail';
  if (/interior|cabin|seatbelt|tela|cloth|belt|INTE_|INT_|int_|dashboard|suede/i.test(n)) return 'interior';
  if (/engine|motor|exhaust/i.test(n)) return 'engine';
  if (/mirror/i.test(n)) return 'mirror';
  return 'trim';
}
