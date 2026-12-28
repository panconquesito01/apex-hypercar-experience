import { describe, expect, it } from 'vitest';
import { cleanGpuName, gpuKind, gpuOptions } from '@/shared/gpu';
import { allowed } from '../../tools/launcher/gpu-server';

describe('gráficas', () => {
  it('limpia el nombre que da ANGLE', () => {
    expect(cleanGpuName('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 (0x00001F99) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce GTX 1650');
    expect(cleanGpuName('ANGLE (Intel, Intel(R) UHD Graphics (0x00009BC4) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel UHD Graphics');
    expect(cleanGpuName('ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('AMD Radeon Graphics');
  });
  it.each(['Intel(R) UHD Graphics', 'Intel(R) Iris(R) Xe Graphics', 'Intel(R) Arc(TM) Graphics', 'Intel(R) Arc(TM) 140V GPU (16GB)', 'AMD Radeon(TM) Graphics', 'AMD Radeon(TM) RX Vega 10 Graphics', 'AMD Radeon 780M', 'AMD Radeon(TM) 780M Graphics'])('%s es integrada', (n) => expect(gpuKind(n)).toBe('integrated'));
  it.each(['NVIDIA GeForce GTX 1650', 'NVIDIA GeForce RTX 4060 Laptop GPU', 'AMD Radeon RX 6600M', 'AMD Radeon RX 7800 XT', 'Radeon RX Vega 56', 'Intel(R) Arc(TM) A770 Graphics', 'Intel(R) Arc(TM) B580 Graphics'])('%s es dedicada', (n) => expect(gpuKind(n)).toBe('dedicated'));
  it('ofrece solo las que existen, con la dedicada primero', () => {
    expect(gpuOptions(['Intel(R) UHD Graphics', 'NVIDIA GeForce GTX 1650']).map((o) => o.kind)).toEqual(['dedicated', 'integrated']);
    expect(gpuOptions(['Intel(R) UHD Graphics'])).toEqual([{ kind: 'integrated', name: 'Intel UHD Graphics' }]);
    expect(gpuOptions([])).toEqual([]);
  });
  it('el servidor solo obedece a la propia página', () => {
    const host = '127.0.0.1:5274', json = 'application/json';
    expect(allowed({ host, origin: `http://${host}`, 'content-type': json }, 'POST')).toBe(true);
    expect(allowed({ host }, 'GET')).toBe(true);
    expect(allowed({ host, 'content-type': json }, 'POST')).toBe(false);
    expect(allowed({ host, origin: 'https://otra.example', 'content-type': json }, 'POST')).toBe(false);
    expect(allowed({ host, origin: `http://${host}`, 'content-type': 'text/plain' }, 'POST')).toBe(false);
    expect(allowed({ host: 'otra.example:5274', origin: 'http://otra.example:5274', 'content-type': json }, 'POST')).toBe(false);
  });
});
