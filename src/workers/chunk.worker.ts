import { RoadNetwork } from '@/world/roads/RoadNetwork';
import { loadWorld } from '@/world/loadWorld';
import { ChunkBuilder, type FarChunk, type NearChunk, type VegChunk } from '@/world/streaming/buildChunk';

export type ChunkRequest = { type: 'init'; base: string } | { type: 'near' | 'veg' | 'far'; id: number; cx: number; cz: number };
export type ChunkResponse = { type: 'ready' } | { type: 'near'; id: number; ms: number; data: NearChunk } | { type: 'veg'; id: number; ms: number; data: VegChunk } | { type: 'far'; id: number; ms: number; data: FarChunk } | { type: 'error'; id: number; message: string };
const scope = self as unknown as DedicatedWorkerGlobalScope;
let builder: ChunkBuilder | null = null;
const buffers = (v: unknown, out: ArrayBuffer[]): ArrayBuffer[] => { if (ArrayBuffer.isView(v)) out.push(v.buffer as ArrayBuffer); else if (v && typeof v === 'object') for (const x of Object.values(v)) buffers(x, out); return out; };
scope.onmessage = async (ev: MessageEvent<ChunkRequest>) => {
  const m = ev.data;
  try {
    if (m.type === 'init') { const { world, heights } = await loadWorld(m.base); builder = new ChunkBuilder(new RoadNetwork(world, heights)); scope.postMessage({ type: 'ready' } satisfies ChunkResponse); return; }
    if (!builder) throw new Error('worker sin inicializar');
    const t = performance.now(), data = m.type === 'near' ? builder.near(m.cx, m.cz) : m.type === 'veg' ? builder.veg(m.cx, m.cz) : builder.far(m.cx, m.cz);
    scope.postMessage({ type: m.type, id: m.id, ms: performance.now() - t, data } as ChunkResponse, buffers(data, []));
  } catch (e) { scope.postMessage({ type: 'error', id: m.type === 'init' ? -1 : m.id, message: e instanceof Error ? e.message : String(e) } satisfies ChunkResponse); }
};
