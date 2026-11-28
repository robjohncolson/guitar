import { describe, expect, it } from 'vitest';
import type { Exercise } from '../src/piece/exercise';
import {
  DEFAULT_VOICE,
  VOICE_PRESETS,
  VOICE_PRESET_IDS,
  VOICE_TOLERANCES,
  defaultVoiceSettings,
  isSteadyVoice,
  normalizeVoiceSettings,
  transposeExercise,
  transposeSemitones,
} from '../src/piece/voice-range';

describe('voice presets and tolerances', () => {
  it('lists the six written ranges plus a custom choice', () => {
    expect(VOICE_PRESET_IDS).toEqual(['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano', 'custom']);
    expect(VOICE_PRESETS.bass).toEqual({ lowMidi: 40, highMidi: 64 }); // E2–E4
    expect(VOICE_PRESETS.baritone).toEqual({ lowMidi: 45, highMidi: 65 }); // A2–F4
    expect(VOICE_PRESETS.tenor).toEqual({ lowMidi: 48, highMidi: 69 }); // C3–A4
    expect(VOICE_PRESETS.alto).toEqual({ lowMidi: 53, highMidi: 74 }); // F3–D5
    expect(VOICE_PRESETS.mezzo).toEqual({ lowMidi: 57, highMidi: 77 }); // A3–F5
    expect(VOICE_PRESETS.soprano).toEqual({ lowMidi: 60, highMidi: 81 }); // C4–A5
    expect(VOICE_PRESETS.custom).toBeNull();
  });

  it('offers relaxed, standard and strict singing tolerances, apart from piano and guitar settings', () => {
    expect(VOICE_TOLERANCES).toEqual({ relaxed: 50, standard: 35, strict: 20 });
    expect(DEFAULT_VOICE).toEqual({ preset: 'baritone', lowMidi: 45, highMidi: 65, toleranceCents: 35 });
    expect(defaultVoiceSettings()).not.toBe(DEFAULT_VOICE);
  });

  it('clamps a custom range, orders its ends and falls back on an unknown choice', () => {
    expect(normalizeVoiceSettings({ preset: 'custom', lowMidi: -5, highMidi: 300, toleranceCents: 999 })).toEqual({
      preset: 'custom',
      lowMidi: 0,
      highMidi: 127,
      toleranceCents: 35,
    });
    expect(normalizeVoiceSettings({ preset: 'custom', lowMidi: 72, highMidi: 60, toleranceCents: 50 })).toEqual({
      preset: 'custom',
      lowMidi: 60,
      highMidi: 72,
      toleranceCents: 50,
    });
    // A named preset always uses its own range, whatever was saved beside it.
    expect(normalizeVoiceSettings({ preset: 'soprano', lowMidi: 0, highMidi: 127, toleranceCents: 20 })).toEqual({
      preset: 'soprano',
      lowMidi: 60,
      highMidi: 81,
      toleranceCents: 20,
    });
    expect(normalizeVoiceSettings('nonsense')).toEqual(DEFAULT_VOICE);
  });
});

describe('transposition into a singer’s range', () => {
  const baritone = { lowMidi: 45, highMidi: 65 };

  it('leaves a melody that already fits alone, and an empty melody at zero', () => {
    expect(transposeSemitones([], baritone)).toBe(0);
    expect(transposeSemitones([45, 60, 65], baritone)).toBe(0);
  });

  it('moves a melody by an octave when that fits', () => {
    // E4–G4–A4 sits above the bass range; one octave down fits.
    expect(transposeSemitones([64, 67, 69], { lowMidi: 40, highMidi: 64 })).toBe(-12);
    // C3–E3 sits below the soprano range; one octave up fits.
    expect(transposeSemitones([48, 52], { lowMidi: 60, highMidi: 81 })).toBe(12);
  });

  it('centres a melody when no octave shift fits', () => {
    // C4–A5 cannot drop by an octave inside E2–E4, so it is centred at 42–63.
    const shift = transposeSemitones([60, 81], { lowMidi: 40, highMidi: 64 });
    expect(shift).toBe(-18);
    expect(shift % 12).not.toBe(0);
  });

  it('still returns a finite, centred shift for a melody wider than the whole range', () => {
    const shift = transposeSemitones([40, 81], baritone);
    expect(shift).toBe(-5);
    expect(Number.isInteger(shift)).toBe(true);
  });

  it('puts a middle-register melody inside every named preset that can hold it', () => {
    for (const preset of VOICE_PRESET_IDS) {
      const range = VOICE_PRESETS[preset];
      if (!range) continue;
      const shift = transposeSemitones([60, 64, 67], range),
        low = Math.min(...[60, 64, 67]) + shift,
        high = Math.max(...[60, 64, 67]) + shift;
      expect(low, preset).toBeGreaterThanOrEqual(range.lowMidi);
      expect(high, preset).toBeLessThanOrEqual(range.highMidi);
    }
  });
});

describe('a steady voice, as a presence cue only', () => {
  it('is heard when a confident reading holds within 60¢ across the recent frames', () => {
    expect(isSteadyVoice([60, 60.1, 59.9, 60.2], 0.8)).toBe(true);
    expect(isSteadyVoice([57, 57.3, 56.9, 57.2, 57.1, 57], 0.55)).toBe(true);
  });

  it('is not heard when the tone wobbles by more than 60¢', () => {
    expect(isSteadyVoice([60, 61, 59.9, 60.1], 0.9)).toBe(false);
    expect(isSteadyVoice([60, 60.61, 60.1, 60.2], 0.9)).toBe(false);
  });

  it('is not heard on a low-confidence reading, however steady', () => {
    expect(isSteadyVoice([60, 60, 60, 60], 0.54)).toBe(false);
    expect(isSteadyVoice([60, 60, 60, 60], Number.NaN)).toBe(false);
  });

  it('waits for enough recent frames', () => {
    expect(isSteadyVoice([], 0.99)).toBe(false);
    expect(isSteadyVoice([60, 60.1, 60.2], 0.99)).toBe(false);
  });
});

describe('transposing an exercise', () => {
  const exercise = (): Exercise => ({
    id: 'take',
    title: 'Take',
    instrument: 'piano',
    beatsPerBar: 4,
    beats: 4,
    keySig: 0,
    events: [
      { beat: 0, notes: [{ midi: 60, hand: 'R', dur: 1 }], grade: 'pitch' },
      {
        beat: 2,
        notes: [
          { midi: 55, hand: 'L', dur: 1, finger: 2 },
          { midi: 64, hand: 'R', dur: 2 },
        ],
        grade: 'onset',
      },
    ],
    bars: [{ beat: 0, number: 1 }],
    chords: [{ beat: 0, symbol: 'C' }],
  });

  it('moves every pitch and leaves the written take, grades and shapes untouched', () => {
    const original = exercise(),
      up = transposeExercise(original, 12);

    expect(up.events[0].notes[0].midi).toBe(72);
    expect(up.events[1].notes.map((note) => note.midi)).toEqual([67, 76]);
    expect(up.events[1].notes[0].finger).toBe(2);
    expect(up.events.map((event) => event.grade)).toEqual(['pitch', 'onset']);
    expect(up.bars).toBe(original.bars);
    expect(up.chords).toBe(original.chords);
    expect(original.events[0].notes[0].midi).toBe(60);
  });

  it('returns the same exercise for a zero shift', () => {
    const original = exercise();
    expect(transposeExercise(original, 0)).toBe(original);
  });
});
