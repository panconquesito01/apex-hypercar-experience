// Servidor de salas de la web publicada. Vercel sirve WebSockets desde un http.Server exportado.
import { createServer } from 'node:http';
import { attachRooms } from './rooms-server.ts';

const server = createServer((_q, r) => { r.writeHead(426, { 'content-type': 'text/plain; charset=utf-8' }); r.end('Salas de APEX: esta ruta solo atiende conexiones del juego.'); });
attachRooms(server, false, true);
export default server;
