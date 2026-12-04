import { describe, expect, it } from 'vitest';
import {
  isAccentedBeat,
  isBarSilent,
  planWindowTicks,
  polySpec,
  rhythmStateAt,
  type RhythmConfig,
} from '../src/audio/rhythm';

const baseConfig: RhythmConfig = {
  bpm: 120,
  beatsPerBar: 4,
  accentMode: 'downbeat',
  polyrhythm: 'off',
  polyVolume: 0.6,
  dropChance: 0,
  dropDownbeat: false,
  barsOn: 3,
  barsOff: 0,
  volume: 0.7,
};

describe('organic rhythm planner', () => {
  it('handles structured silent bar gaps accurately', () => {
    expect(isBarSilent(0, 3, 0)).toBe(false);
    expect(isBarSilent(5, 3, 0)).toBe(false);
    // 3 bars on, 1 bar off
    expect([0, 1, 2, 3, 4, 7].map((b) => isBarSilent(b, 3, 1))).toEqual([false, false, false, true, false, true]);
    // 2 bars on, 2 bars off
    expect([0, 1, 2, 3, 4].map((b) => isBarSilent(b, 2, 2))).toEqual([false, false, true, true, false]);
  });

  it('places accents per mode and meter', () => {
    expect([0, 1, 2, 3].map((b) => isAccentedBeat(b, 4, 'downbeat'))).toEqual([true, false, false, false]);
    expect([0, 1, 2, 3].map((b) => isAccentedBeat(b, 4, 'backbeat'))).toEqual([false, true, false, true]);
    expect([0, 1, 2, 3].map((b) => isAccentedBeat(b, 4, 'none'))).toEqual([false, false, false, false]);
  });

  it('plans primary beats and skips on-beat duplicates for simple subdivisions', () => {
    const ticks = planWindowTicks(0, 2, 0, { ...baseConfig, bpm: 60, polyrhythm: '2' });
    const primary = ticks.filter((t) => t.layer === 'primary');
    const poly = ticks.filter((t) => t.layer === 'poly');
    expect(primary.map((t) => t.time)).toEqual([0, 1]);
    expect(poly.map((t) => t.time)).toEqual([0.5, 1.5]);
  });

  it('plans 3:2 cross-rhythm ticks across two beats', () => {
    expect(polySpec('3:2')).toEqual({ num: 3, den: 2, skipOnBeat: false });
    const ticks = planWindowTicks(0, 2, 0, { ...baseConfig, bpm: 60, polyrhythm: '3:2' });
    const poly = ticks.filter((t) => t.layer === 'poly');
    expect(poly).toHaveLength(3);
    expect(poly[0].time).toBeCloseTo(0, 6);
    expect(poly[1].time).toBeCloseTo(2 / 3, 6);
    expect(poly[2].time).toBeCloseTo(4 / 3, 6);
  });

  it('mutes silent bars and honors dropDownbeat protection', () => {
    const silentBar = planWindowTicks(0, 8, 0, { ...baseConfig, bpm: 120, barsOn: 1, barsOff: 1 });
    expect(silentBar.filter((t) => t.bar === 0).every((t) => !t.muted && !t.barSilent)).toBe(true);
    expect(silentBar.filter((t) => t.bar === 1).every((t) => t.muted && t.barSilent)).toBe(true);

    const dropProtected = planWindowTicks(0, 2, 0, {
      ...baseConfig,
      bpm: 120,
      dropChance: 1,
      dropDownbeat: false,
    });
    expect(dropProtected.filter((t) => t.beat === 0).every((t) => !t.muted)).toBe(true);
    expect(dropProtected.filter((t) => t.beat !== 0).every((t) => t.muted)).toBe(true);
  });

  it('computes continuous rhythm state and polyphase', () => {
    const state = rhythmStateAt(2.75, 0, {
      ...baseConfig,
      bpm: 120,
      beatsPerBar: 4,
      polyrhythm: '3:2',
      barsOn: 1,
      barsOff: 1,
    });
    // At 120 BPM (0.5s/beat), 2.75s = 5.5 beats -> bar 1 (silent), beat 1, beatProgress 0.5
    expect(state.bar).toBe(1);
    expect(state.beat).toBe(1);
    expect(state.beatProgress).toBeCloseTo(0.5, 6);
    expect(state.barSilent).toBe(true);
    expect(state.polyCount).toBe(3);
  });
});
