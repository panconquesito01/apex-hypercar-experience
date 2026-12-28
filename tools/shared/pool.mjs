// Ejecuta un script Node por elemento con concurrencia limitada.
import { spawn } from 'node:child_process';
export async function runPool(script, argLists, concurrency = 4) {
  const queue = [...argLists]; let failed = 0;
  const worker = async () => {
    while (queue.length) {
      const args = queue.shift();
      const code = await new Promise((res) => spawn(process.execPath, [script, ...args], { stdio: 'inherit' }).on('exit', res));
      if (code !== 0) { failed++; console.error(`[fallo] ${args.join(' ')}`); }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return failed;
}
