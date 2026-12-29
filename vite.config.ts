import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { gpuServer } from './tools/launcher/gpu-server.ts';
import { bootScreen } from './tools/boot/plugin.ts';
import { LAN, roomsServer } from './tools/multiplayer/rooms-server.ts';

export default defineConfig({
  plugins: [react(), bootScreen(fileURLToPath(new URL('.', import.meta.url))), gpuServer(fileURLToPath(new URL('.', import.meta.url))), roomsServer()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5273, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/reports/**', '**/.apex/**', '**/.cache/**', '**/docs/**'] } },
  preview: { port: Number(process.env.APEX_PORT ?? 5274), strictPort: true, host: LAN ? '0.0.0.0' : '127.0.0.1' },
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 3500, rollupOptions: { output: { manualChunks: (id) => (id.includes('rapier') ? 'rapier' : id.includes('node_modules/three') ? 'three' : id.includes('node_modules/react') ? 'react' : undefined) } } },
  test: { include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'], environment: 'node' },
});
