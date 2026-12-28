/** Clasificación de gráficas compartida por el juego y por el servidor local (tools/launcher/gpu-server.ts). */
export type GpuKind = 'integrated' | 'dedicated';
export interface GpuOption { kind: GpuKind; name: string }
export interface GpuInfo { options: GpuOption[]; choice: GpuKind }

/** «ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 (0x00001F99) Direct3D11 …)» → «NVIDIA GeForce GTX 1650». */
export function cleanGpuName(raw: string): string {
  const m = /^ANGLE \([^,]*, (.+?)(?: \(0x[0-9a-f]+\))?(?: Direct3D| OpenGL| Vulkan|, |\)$)/i.exec(raw);
  return (m?.[1] ?? raw).replace(/\((?:R|TM|C)\)/gi, '').replace(/\s+/g, ' ').trim();
}
export function gpuKind(raw: string): GpuKind {
  const n = cleanGpuName(raw);
  if (/swiftshader|basic render|llvmpipe/i.test(n)) return 'integrated';
  if (/intel|\buhd\b|\biris\b/i.test(n)) return /\barc (?:pro )?[ab]\d{2,3}/i.test(n) ? 'dedicated' : 'integrated';
  // AMD: las integradas se llaman «Radeon Graphics», «Radeon RX Vega 10 Graphics» o «Radeon 780M».
  if (/radeon|\bamd\b/i.test(n)) return /graphics$/i.test(n) || /radeon \d{3}M$/i.test(n) ? 'integrated' : 'dedicated';
  return /adreno|mali/i.test(n) ? 'integrated' : 'dedicated';
}
/** Una opción por tipo: Chrome solo distingue entre «alto rendimiento» y «bajo consumo». */
export function gpuOptions(names: string[]): GpuOption[] {
  return (['dedicated', 'integrated'] as const).flatMap((kind) => { const n = [...new Set(names.filter((x) => gpuKind(x) === kind).map(cleanGpuName))]; return n.length ? [{ kind, name: n.join(' / ') }] : []; });
}

const KEY = 'apex-hypercar:gpu';
/** Preferencia de este navegador. Es una sugerencia: Chrome en Windows la ignora; otros navegadores y sistemas pueden respetarla. */
export function gpuPreference(): GpuKind { try { return localStorage.getItem(KEY) === 'integrated' ? 'integrated' : 'dedicated'; } catch { return 'dedicated'; } }
export function setGpuPreference(k: GpuKind): void { localStorage.setItem(KEY, k); }
export const powerPreference = (k: GpuKind): WebGLPowerPreference => (k === 'integrated' ? 'low-power' : 'high-performance');
