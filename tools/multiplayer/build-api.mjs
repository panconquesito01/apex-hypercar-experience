// Empaqueta el servidor de salas en api/salas.js. Se guarda en git: Vercel busca las funciones antes de compilar.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
export async function bundle() {
  const b = await rolldown({ input: 'tools/multiplayer/vercel.ts', platform: 'node', external: ['ws', /^node:/] }), { output } = await b.generate({ format: 'esm' }); await b.close();
  return `// Generado por tools/multiplayer/build-api.mjs: no editar a mano.\n${output[0].code}`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync('api/salas.js', await bundle());
