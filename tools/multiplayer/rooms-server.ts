// Servidor de salas dentro del mismo servidor local del juego: sin servicios externos ni cuentas.
// En la web publicada lo usa la función api/salas.js (ver tools/multiplayer/vercel.ts).
// En local solo se abre a la red cuando se pide (APEX_LAN=1, lo pone Iniciar-APEX.ps1 -Multijugador).
import type { IncomingMessage } from 'node:http';
import { networkInterfaces } from 'node:os';
import type { Duplex } from 'node:stream';
import type { Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { Hub } from '../../src/net/Hub.ts';
import { WS_PATH } from '../../src/net/protocol.ts';
import { DRIVE, performanceOf, tuned } from '../../src/vehicles/config/specs';

export const LAN = process.env.APEX_LAN === '1';
const MAX_CLIENTS = 64, BEAT = 15_000;
/** La página debe venir de este mismo servidor, abierto por IP: descarta otras webs y dominios que apunten aquí. */
export function sameSite(h: { host?: string; origin?: string }): boolean { return /^(localhost|\d{1,3}(\.\d{1,3}){3}):\d+$/.test(h.host ?? '') && h.origin === `http://${h.host}`; }
/** Prefijos de VirtualBox, VMware y Hyper-V: redes internas del equipo a las que nadie más llega. */
const virtual = (mac: string): number => Number(/^(0a:00:27|08:00:27|00:50:56|00:0c:29|00:15:5d)/.test(mac));
/** En internet: la página y las salas comparten dominio, siempre por https. */
export const sameDomain = (h: IncomingMessage['headers']): boolean => { const host = String(h['x-forwarded-host'] ?? h.host ?? ''); return host !== '' && h.origin === `https://${host}`; };
/** Direcciones privadas de esta máquina, para invitar; primero las de adaptadores reales. */
export const lanUrls = (port: number): string[] => Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).sort((a, b) => virtual(a!.mac) - virtual(b!.mac)).map((a) => `http://${a!.address}:${port}/`);

interface Upgradable { on(e: 'upgrade', f: (q: IncomingMessage, s: Duplex, head: Buffer) => void): unknown; on(e: 'close', f: () => void): unknown; address(): unknown }
export function attachRooms(http: Upgradable, lan = LAN, /** Vercel corta cada conexión a los 300 s: se renueva antes. */ web = false): void {
  const port = (): number => { const a = http.address(); return a && typeof a === 'object' && 'port' in a ? Number(a.port) : 0; };
  const hub = new Hub(Date.now, Math.random, () => (lan ? lanUrls(port()) : []), web ? 230 : 0, (id, b) => { const d = DRIVE.get(id); return d ? performanceOf(tuned(d, b)) : null; }), wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false }), alive = new WeakSet<WebSocket>();
  http.on('upgrade', (q, s, head) => {
    if (q.url?.split('?')[0] !== WS_PATH) return; // lo demás (recarga de Vite) no es nuestro
    if (!(web ? sameDomain : sameSite)(q.headers) || wss.clients.size >= MAX_CLIENTS) { s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    wss.handleUpgrade(q, s, head, (w) => {
      const id = hub.connect((m) => { if (w.readyState === w.OPEN && ((m.t !== 's' && m.t !== 'w') || w.bufferedAmount < 65_536)) w.send(JSON.stringify(m)); }, () => w.close()); alive.add(w);
      w.on('pong', () => alive.add(w)); w.on('close', (code) => hub.disconnect(id, code !== 1000 && code !== 1001)); // 1000 y 1001: se fue o cerró la pestaña
      w.on('error', () => w.terminate());
      w.on('message', (d, bin) => { if (bin) { w.close(); return; } let m: unknown; try { m = JSON.parse((d as Buffer).toString('utf8')); } catch { w.close(); return; } hub.receive(id, m); });
    });
  });
  const tick = setInterval(() => hub.tick(), 1000), beat = setInterval(() => { for (const w of wss.clients) { if (!alive.has(w)) { w.terminate(); continue; } alive.delete(w); w.ping(); } }, BEAT);
  http.on('close', () => { clearInterval(tick); clearInterval(beat); for (const w of wss.clients) w.terminate(); });
}
export function roomsServer(): Plugin { return { name: 'apex-salas', configureServer: (s) => { if (s.httpServer) attachRooms(s.httpServer as Upgradable, false); }, configurePreviewServer: (s) => attachRooms(s.httpServer as Upgradable) }; }
