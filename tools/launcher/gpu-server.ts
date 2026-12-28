// Una página no puede elegir GPU: Chrome la fija al arrancar. Este complemento de Vite detecta las gráficas,
// guarda la elección y reabre la ventana de APEX con ella. Solo atiende a la propia página en 127.0.0.1.
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { gpuOptions, type GpuInfo, type GpuKind, type GpuOption } from '../../src/shared/gpu.ts';

export const GPU_ROUTE = '/__apex/gpu';
/** Rechaza otras webs (CSRF) y nombres de dominio que apunten a 127.0.0.1. */
export function allowed(h: { host?: string; origin?: string; 'content-type'?: string }, method: string): boolean {
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(h.host ?? '')) return false;
  return method === 'GET' ? !h.origin || h.origin === `http://${h.host}` : method === 'POST' && h.origin === `http://${h.host}` && (h['content-type'] ?? '').startsWith('application/json');
}
const PS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass'];
// Solo adaptadores PCI activos: descarta pantallas virtuales y escritorios remotos.
const QUERY = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-CimInstance Win32_VideoController | Where-Object { $_.PNPDeviceID -like 'PCI\\*' -and $_.ConfigManagerErrorCode -eq 0 } | ForEach-Object { $_.Name }";
const detect = (): Promise<GpuOption[]> => process.platform !== 'win32' ? Promise.resolve([]) : new Promise((ok) => execFile('powershell.exe', [...PS, '-Command', QUERY], { windowsHide: true, timeout: 15_000 }, (e, out) => ok(e ? [] : gpuOptions(out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)))));

export function gpuServer(root: string): Plugin {
  const file = join(root, '.cache', 'gpu.json'); let found: Promise<GpuOption[]> | null = null;
  const saved = (): GpuKind | null => { try { const c: unknown = JSON.parse(readFileSync(file, 'utf8')).choice; return c === 'integrated' || c === 'dedicated' ? c : null; } catch { return null; } };
  const info = async (): Promise<GpuInfo> => { const options = await (found ??= detect()), s = saved(); if (!options.length) found = null; return { options, choice: options.find((o) => o.kind === s)?.kind ?? options[0]?.kind ?? 'dedicated' }; };
  const body = async (q: IncomingMessage): Promise<{ choice?: unknown }> => { let t = ''; for await (const c of q) { t += String(c); if (t.length > 1000) throw new Error('largo'); } return JSON.parse(t) as { choice?: unknown }; };
  const send = (r: ServerResponse, code: number, data: unknown): void => { r.statusCode = code; r.setHeader('Content-Type', 'application/json'); r.setHeader('Cache-Control', 'no-store'); r.end(JSON.stringify(data)); };
  const handle = async (q: IncomingMessage, r: ServerResponse): Promise<void> => {
    // Con la red abierta (-Multijugador), otros equipos nunca tocan la gráfica de este: se decide por la dirección real, no por cabeceras.
    if (!/^(::1|(::ffff:)?127\.)/.test(q.socket.remoteAddress ?? '')) return send(r, q.method === 'GET' ? 200 : 403, { options: [], choice: 'dedicated' });
    if (!allowed(q.headers, q.method ?? '')) return send(r, 403, { error: 'No permitido' });
    const now = await info(); if (q.method === 'GET') return send(r, 200, now);
    let b; try { b = await body(q); } catch { return send(r, 400, { error: 'Petición no válida' }); }
    const pick = now.options.find((o) => o.kind === b.choice); if (!pick) return send(r, 400, { error: 'Esa gráfica no está disponible' });
    mkdirSync(join(root, '.cache'), { recursive: true }); writeFileSync(file, JSON.stringify({ choice: pick.kind }));
    spawn('powershell.exe', [...PS, '-File', join(root, 'tools', 'launcher', 'navegador.ps1'), '-Url', `http://${q.headers.host}/`, '-Reabrir'], { windowsHide: true, stdio: 'ignore' }).on('error', (e) => console.error('[gpu]', e)).unref();
    send(r, 200, { ...now, choice: pick.kind });
  };
  const use = (m: Connect.Server): void => { void info(); m.use(GPU_ROUTE, (q, r) => { handle(q, r).catch((e: unknown) => { console.error('[gpu]', e); if (!r.headersSent) send(r, 500, { error: 'Error interno' }); }); }); };
  return { name: 'apex-gpu', configureServer: (s) => use(s.middlewares), configurePreviewServer: (s) => use(s.middlewares) };
}
