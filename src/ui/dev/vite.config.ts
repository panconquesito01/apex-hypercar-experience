/** Servidor propio del banco de pruebas: caché aparte para no pisar la del servidor principal.
    npx vite --config src/ui/dev/vite.config.ts --bypass-lock  ->  http://127.0.0.1:5391/src/ui/dev/harness.html */
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { bootScreen } from '../../../tools/boot/plugin.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
export default defineConfig({
  root, cacheDir: `${root}node_modules/.vite-ui`, plugins: [react(), bootScreen(root)],
  resolve: { alias: { '@': `${root}src` } },
  optimizeDeps: { entries: ['src/ui/dev/harness.html'] },
  server: { port: 5391, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/reports/**', '**/public/**', '**/.cache/**'] } },
});
