import { describe, expect, it } from 'vitest';
import {
  checkIntervalLock,
  droneRootMidi,
  INTERVALS,
  intervalsByCategory,
  intervalTarget,
  pickInterval,
} from '../src/music/intervals';

describe('pedal-tone intervals', () => {
  it('filters intervals into consonance, triadic, and tension tiers', () => {
    expect(intervalsByCategory('all')).toHaveLength(13);
    expect(intervalsByCategory('consonant')).toHaveLength(4);
    expect(intervalsByCategory('triadic')).toHaveLength(4);
    expect(intervalsByCategory('tension')).toHaveLength(5);
  });

  it('computes exact ratio targets over the drone pedal', () => {
    expect(droneRootMidi(2)).toBe(38); // D2
    expect(droneRootMidi(0)).toBe(48); // C3
    const maj3 = INTERVALS.find((i) => i.semitones === 4)!;
    const p5 = INTERVALS.find((i) => i.semitones === 7)!;
    const justThird = intervalTarget(maj3, 2, 'just-5', 440);
    const pythThird = intervalTarget(maj3, 2, 'pythagorean', 440);
    const pythFifth = intervalTarget(p5, 2, 'pythagorean', 440);

    expect(justThird.note).toBe('F♯3');
    expect(justThird.ratioLabel).toBe('5:4');
    expect(justThird.centsFromTet).toBeCloseTo(-13.69, 2);

    expect(pythThird.ratioLabel).toBe('81:64');
    expect(pythThird.centsFromTet).toBeCloseTo(7.82, 2);

    expect(pythFifth.note).toBe('A3');
    expect(pythFifth.ratioLabel).toBe('3:2');
    expect(pythFifth.centsFromTet).toBeCloseTo(1.955, 2);
  });

  it('picks intervals without repeating the previous interval when pool allows', () => {
    const pool = intervalsByCategory('triadic');
    const picked = pickInterval(pool, pool[0].semitones, () => 0);
    expect(picked.semitones).not.toBe(pool[0].semitones);
    expect(pickInterval([pool[0]], pool[0].semitones, () => 0)).toEqual(pool[0]);
  });

  it('checks harmonic lock with octave equivalence and sharp/flat direction', () => {
    const targetHz = 220;
    expect(checkIntervalLock(220.4, targetHz, 15)).toMatchObject({ locked: true, direction: 'in' });
    expect(checkIntervalLock(440, targetHz, 15, true)).toMatchObject({ locked: true, direction: 'in' });
    expect(checkIntervalLock(110, targetHz, 15, true)).toMatchObject({ locked: true, direction: 'in' });
    expect(checkIntervalLock(225, targetHz, 15).direction).toBe('sharp');
    expect(checkIntervalLock(215, targetHz, 15).direction).toBe('flat');
    expect(checkIntervalLock(0, targetHz)).toEqual({ locked: false, cents: 0, direction: 'in' });
  });
});
