import { expect, test } from './fixture';
test('motor: el sintetizador publicado suena en el navegador con voces distintas', async ({ game: p }) => {
  const r = await p.evaluate(async () => {
    const run = async (voice: object): Promise<number[]> => {
      const c = new OfflineAudioContext(2, 48000, 48000); await c.audioWorklet.addModule('/assets/audio/engine-worklet.js'); const n = new AudioWorkletNode(c, 'apex-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] }); n.port.postMessage(voice);
      n.parameters.get('rpm')!.value = 6000; n.parameters.get('load')!.value = 1; n.parameters.get('throttle')!.value = 1; n.connect(c.destination); await new Promise((f) => setTimeout(f, 60)); const d = (await c.startRendering()).getChannelData(0); return Array.from(d.slice(24000));
    }; const a = await run({ cylinders: 12, bank: '01', formant: 1500 }), b = await run({ cylinders: 8, bank: '01101001', formant: 760 }), rms = (x: number[]): number => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length); return { a: rms(a), b: rms(b), ok: [...a, ...b].every(Number.isFinite), d: rms(a.map((v, i) => v - b[i]!)) };
  });
  expect(r.ok).toBe(true); expect(r.a).toBeGreaterThan(0.05); expect(r.b).toBeGreaterThan(0.05); expect(r.d).toBeGreaterThan(0.1);
});
