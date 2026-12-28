// Autos de otras marcas. Van aparte de profiles.mjs para no alterar las reglas de los Koenigsegg.
export const BRANDS = {
  'BMW/1979_bmw_m1.glb': 'bmw-m1', 'BMW/1990_bmw_e30_m3_sport_evolution.glb': 'bmw-m3-e30', 'BMW/2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb': 'bmw-m3-gtr', 'BMW/2015_bmw_i8.glb': 'bmw-i8', 'BMW/2022_bmw_m4_csl.glb': 'bmw-m4-csl', 'BMW/2022_bmw_m5_cs.glb': 'bmw-m5-cs',
  'Bugatti/1992_bugatti_eb110_super_sport.glb': 'bugatti-eb110', 'Bugatti/2016_bugatti_chiron.glb': 'bugatti-chiron', 'Bugatti/2019_bugatti_divo.glb': 'bugatti-divo', 'Bugatti/2020_bugatti_centodieci.glb': 'bugatti-centodieci', 'Bugatti/2026_bugatti_tourbillon.glb': 'bugatti-tourbillon',
  'Ferrari/1987_ferrari_f40.glb': 'ferrari-f40', 'Ferrari/1995_ferrari_f50.glb': 'ferrari-f50', 'Ferrari/2002_ferrari_enzo.glb': 'ferrari-enzo', 'Ferrari/2014_ferrari_laferrari.glb': 'ferrari-laferrari', 'Ferrari/2022_ferrari_daytona_sp3.glb': 'ferrari-daytona-sp3',
  'Lamborghini/1971_lamborghini_miura_sv.glb': 'lamborghini-miura', 'Lamborghini/1978_lamborghini_countach_lp400s.glb': 'lamborghini-countach', 'Lamborghini/2010_lamborghini_murcielago_lp670-4_superveloce.glb': 'lamborghini-murcielago', 'Lamborghini/2013_lamborghini_veneno.glb': 'lamborghini-veneno', 'Lamborghini/2019_lamborghini_aventador_svj.glb': 'lamborghini-aventador-svj',
};
const PAINT = { 'bmw-m3-gtr': /Carpaint_Blue/, 'bugatti-chiron': /1245063001/, 'lamborghini-countach': /1329060001/, 'lamborghini-veneno': /^phong1$/, 'lamborghini-aventador-svj': /^RED_PAINT$/, 'lamborghini-miura': /OEMPaint/, 'ferrari-laferrari': /Carpaint_Red/, 'bugatti-eb110': /^carpaint$/ };
/** Nombre de material sin el prefijo «Marca_Modelo_Año» ni «MI_», que confundiría a las expresiones. */
const clean = (s) => s.replace(/^.*?_(?:19|20)\d{2}_?(?=[A-Z])/, '').replace(/^[A-Za-z]*MI_/, '').replace(/^Miura(?:Body0C|Engine0B|Interior0B)?/, '').replace(/^uv1(?:MAT_)?/, '').replace(/^mMAT_/, '');
export function brandRole(name, id) {
  if (PAINT[id]?.test(name)) return 'paint';
  const n = clean(name);
  if (/LightEmissive/i.test(n)) return 'drop';
  if (/(^|_|chiron)r?ed_?glass|glass_?red/i.test(n) || (id === 'lamborghini-murcielago' && n === 'phong1')) return 'glassRed';
  if (/light_?_?glass|glass_?light|glass_lish?gt|orange_+glass|glass_?amber/i.test(n)) return 'glassLight';
  if (/^window|^glass/i.test(n)) return 'glass';
  if (!PAINT[id] && /^Paint_Material/i.test(n)) return 'paint';
  if (/badge|logo|plate|grill|grid|letter/i.test(n)) return 'detail';
  if (/^Tire_Brake|^Details_Disk/.test(n)) return 'brake';
  if (id === 'bmw-m3-gtr' && /^Details_INT/.test(n)) return 'interior';
  if (/callip?er|caliper/i.test(n)) return 'caliper';
  if (/tyre|^tire/i.test(n)) return 'tire';
  if (/wheel/i.test(n)) return 'wheel';
  if (/^rim/i.test(n)) return 'rim';
  if (/brake/i.test(n)) return 'brake';
  if (/carbon|kevlar/i.test(n)) return 'carbon';
  if (/^light/i.test(n)) return 'light';
  if (/interior|cabin|seat_?belt|^int_|color_int|I0BG|I1AG|in1AG|details_int|dashboard/i.test(n)) return 'interior';
  if (id === 'bugatti-centodieci' && /^Textured2A/.test(n)) return 'interior';
  if (/engine|exhaust/i.test(n)) return 'engine';
  if (/mirror/i.test(n)) return 'mirror';
  return 'trim';
}
