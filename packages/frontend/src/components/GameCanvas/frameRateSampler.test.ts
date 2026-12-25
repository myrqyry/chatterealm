import { expect, it, vi } from 'vitest';
import { createFrameRateSampler } from './frameRateSampler';

it('reports actual draw intervals and discards gaps after suspension', () => {
  const report = vi.fn();
  const sample = createFrameRateSampler(report);
  for (let i = 0; i <= 50; i++) sample(14560 + i * 20);
  expect(report.mock.calls).toEqual([[50]]);
  sample(20_000);
  for (let i = 1; i <= 25; i++) sample(20_000 + i * 40);
  expect(report.mock.calls).toEqual([[50], [25]]);
});
