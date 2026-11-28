import { expect, it } from 'vitest';
import { calibrate, pipOnsets } from '../src/trainer/calibration';

it('measures the audio path from repeated known pips, rejecting ambiguous or absent signals', () => {
  const rate = 16000,
    expected = Array.from({ length: 8 }, (_, i) => 0.5 + i * 0.6),
    samples = new Float32Array(rate * 6);
  for (const t of expected)
    for (let i = 0; i < rate * 0.009; i++)
      samples[Math.round((t + 0.14) * rate) + i] =
        0.2 * Math.sin((2 * Math.PI * 1000 * i) / rate) * Math.min(1, i / (rate * 0.001), (0.009 - i / rate) / 0.002);
  const detected = pipOnsets(samples, rate),
    result = calibrate(expected, detected, 0.04);
  expect(detected.length).toBe(8);
  expect(result.ok).toBe(true);
  expect(result.offset).toBeCloseTo(0.1, 2);
  expect(calibrate(expected, [], 0.04).ok).toBe(false);
  expect(calibrate(expected, expected.slice(0, 3), 0.04).ok).toBe(false);
  expect(pipOnsets(new Float32Array(rate * 6), rate)).toEqual([]);
});
