import { expect, it } from 'vitest';
import { cleanUrl, startAnalytics } from '@/analytics';

it('las analíticas no llevan el código de la sala y no arrancan fuera de la web publicada', () => {
  expect(cleanUrl('https://a.app/?sala=ABCD#x')).toBe('https://a.app/'); expect(cleanUrl('https://a.app/')).toBe('https://a.app/');
  expect(startAnalytics(false, 'https:')).toBe(false); expect(startAnalytics(true, 'http:')).toBe(false);
});
