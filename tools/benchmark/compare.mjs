// Compara los dos últimos resultados guardados de escenarios: node tools/benchmark/compare.mjs [scenarios]
import { readFileSync, readdirSync } from 'node:fs';
const k = process.argv[2] ?? 'scenarios', f = readdirSync('reports/benchmarks').filter((x) => x.startsWith(`history-${k}-`)).sort().slice(-2); if (f.length < 2) { console.log('Hacen falta dos ejecuciones para comparar.'); process.exit(0); }
const [a, b] = f.map((x) => JSON.parse(readFileSync(`reports/benchmarks/${x}`, 'utf8'))); console.log(f.join('  →  ')); for (const o of b.out) { const p = a.out.find((x) => x.name === o.name); if (p) console.log(o.name.padEnd(28), `mediana ${p.frameMedian} → ${o.frameMedian} ms`, `P99 ${p.p99} → ${o.p99}`, `dc ${p.draws} → ${o.draws}`); }
