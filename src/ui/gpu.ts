import { gpuKind, gpuOptions, gpuPreference, powerPreference, setGpuPreference, type GpuInfo, type GpuKind } from '@/shared/gpu';
import { useUi } from './store';

const URL_GPU = '/__apex/gpu';
/**
 * Cómo se aplica el cambio:
 * - window: es la ventana de APEX; el servidor local la cierra y la reabre.
 * - tab: pestaña normal; el servidor abre la ventana de APEX, porque Chrome fija la GPU al arrancar.
 * - reload: no hay servidor, pero el navegador sí respeta la preferencia; basta con recargar.
 */
export type GpuMode = 'window' | 'tab' | 'reload';
let server = false;
export const gpuMode = (): GpuMode => (!server ? 'reload' : new URLSearchParams(location.search).has('ventana') ? 'window' : 'tab');

/** Opción de Chrome y Edge en Windows que fija la gráfica dedicada. Una página no puede abrir ni cambiar esta dirección: solo mostrarla. */
export const GPU_FLAG = 'chrome://flags/#force-high-performance-gpu';
export const canGuideGpu = (): boolean => gpuMode() === 'reload' && /Windows/.test(navigator.userAgent) && /Chrome\//.test(navigator.userAgent);

/** Pide un contexto por preferencia: si los nombres difieren, este navegador deja elegir. */
function probe(): GpuInfo {
  const names = (['dedicated', 'integrated'] as const).map((k) => { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: powerPreference(k) }), e = gl?.getExtension('WEBGL_debug_renderer_info'), n = gl ? String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); return n; });
  return { options: gpuOptions(names.filter(Boolean)), choice: gpuPreference() };
}
export async function loadGpu(adapter: string): Promise<void> {
  let gpu: GpuInfo | null = null;
  try { const r = await fetch(URL_GPU, { signal: AbortSignal.timeout(5000) }); if (r.ok && r.headers.get('content-type')?.includes('json')) gpu = await r.json() as GpuInfo; } catch (e) { console.warn('[gpu]', e); }
  server = !!gpu?.options.length; if (!gpu || !server) gpu = probe();
  // Solo avisa si hay una dedicada desaprovechada sin que el jugador lo haya elegido.
  const idle = gpu.choice === 'dedicated' && gpu.options.some((o) => o.kind === 'dedicated') && gpuKind(adapter) === 'integrated';
  useUi.setState({ gpu, gpuWarning: idle ? 'El navegador está usando la gráfica integrada. Puedes cambiar a la dedicada en Configuración → Gráficos.' : null });
}
export async function chooseGpu(choice: GpuKind): Promise<void> {
  if (gpuMode() === 'reload') { setGpuPreference(choice); location.reload(); return; }
  const r = await fetch(URL_GPU, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ choice }) });
  if (!r.ok) throw new Error(`El servidor respondió ${r.status}`);
}
