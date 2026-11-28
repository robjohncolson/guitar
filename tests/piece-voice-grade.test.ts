import { describe, expect, it } from 'vitest';
import type { Pitch } from '../src/audio/crepe';
import type { Exercise } from '../src/piece/exercise';
import { VOICE_TOLERANCES } from '../src/piece/voice-range';
import { VOICE_READING, extractVocalContour, gradeVoice, type VocalFrame } from '../src/piece/voice-grade';

const take = { coverage: 1, clipped: 0, interrupted: false };

const exercise = (dur = 4): Exercise => ({
  id: 'sing',
  title: 'Sing',
  instrument: 'voice',
  beatsPerBar: 4,
  beats: 4,
  keySig: 0,
  events: [{ beat: 0, notes: [{ midi: 60, hand: 'R', dur }], grade: 'pitch' }],
  bars: [{ beat: 0, number: 1 }],
  chords: [],
});

/** Frames every 30 ms from 0 to `until`, at `midi` plus `cents`, outside `silent` where the voice is unclear. */
function contour(
  until: number,
  cents = 0,
  options: { from?: number; silent?: (t: number) => boolean; confidence?: number } = {},
): VocalFrame[] {
  const frames: VocalFrame[] = [];
  for (let i = 0; i * VOICE_READING.hop <= until + 1e-9; i++) {
    const t = i * VOICE_READING.hop,
      quiet = t < (options.from ?? 0) || (options.silent?.(t) ?? false);
    frames.push({
      t,
      midi: 60 + cents / 100,
      confidence: quiet ? 0.1 : (options.confidence ?? 0.9),
    });
  }
  return frames;
}

describe('extractVocalContour', () => {
  const pitch: Pitch = { hz: 440, confidence: 0.9 };

  it('reads one 16 kHz CREPE frame every 30 ms across the requested span', async () => {
    const frames: Float32Array[] = [],
      samples = new Float32Array(16000 * 3);
    const readings = await extractVocalContour(samples, 16000, 1, 0.09, async (frame) => {
      frames.push(frame);
      return pitch;
    });
    expect(frames).toHaveLength(4);
    expect(frames.every((frame) => frame.length === 1024)).toBe(true);
    expect(readings.map((reading) => reading.t)).toEqual([0, 0.03, 0.06, 0.09]);
    expect(readings[0].midi).toBeCloseTo(69, 6);
    expect(readings[0].confidence).toBe(0.9);
  });

  it('uses the batch reader when the model is batch-ready, in the order given', async () => {
    const batches: number[] = [];
    const readings = await extractVocalContour(
      new Float32Array(16000 * 3),
      16000,
      0.5,
      0.06,
      async () => {
        throw new Error('the single-frame reader must not run');
      },
      async (frames) => {
        batches.push(frames.length);
        return frames.map(() => pitch);
      },
    );
    expect(batches).toEqual([3]);
    expect(readings).toHaveLength(3);
  });

  it('rejects a batch answer that does not cover every frame', async () => {
    await expect(
      extractVocalContour(
        new Float32Array(16000),
        16000,
        0,
        0.06,
        async () => pitch,
        async () => [pitch],
      ),
    ).rejects.toThrow('wrong number of readings');
  });
});

describe('grading an in-tune take', () => {
  it('scores the note, its hold and a near-zero cents error', () => {
    const result = gradeVoice(exercise(), 60, contour(4), take, 0, VOICE_TOLERANCES.standard);
    expect(result.trusted).toBe(true);
    expect(result.reason).toBe('');
    expect(result.timing).toBe(1);
    expect(result.pitch).toBe(1);
    expect(result.hold).toBe(1);
    expect(result.score).toBe(1);
    expect(Math.abs(result.centsError!)).toBeLessThan(1);
    expect(result.events[0].mark).toBe('good');
    expect(result.events[0].notes[0].verdict).toBe('heard');
    expect(result.feedback).toBe('In tune and held. Listen back to how the phrase felt.');
    expect(result.contour!.length).toBeGreaterThan(0);
    expect(result.contour![0]).toMatchObject({ beat: 0, midi: 60 });
  });

  it('follows the calibrated offset rather than assuming the first beat is at zero', () => {
    const shifted = contour(4).map((frame) => ({ ...frame, t: frame.t + 0.3 }));
    expect(gradeVoice(exercise(), 60, contour(4), take, 0, 35).timing).toBe(1);
    expect(gradeVoice(exercise(), 60, shifted, take, 0.3, 35).timing).toBe(1);
    expect(gradeVoice(exercise(), 60, shifted, take, 0, 35).timing).toBe(0);
  });
});

describe('singing tolerance', () => {
  const result = (cents: number, tolerance: number) =>
    gradeVoice(exercise(), 60, contour(4, cents), take, 0, tolerance);

  it('counts 28¢ as in tune at Standard but flat at Strict', () => {
    expect(result(28, VOICE_TOLERANCES.standard).pitch).toBe(1);
    expect(result(28, VOICE_TOLERANCES.strict).pitch).toBe(0);
    expect(result(28, VOICE_TOLERANCES.strict).centsError).toBeCloseTo(28, 6);
    expect(result(28, VOICE_TOLERANCES.strict).feedback).toBe('At bar 1, beat 1 you were 28¢ sharp.');
  });

  it('names a flat note in cents and says how far it was', () => {
    const flat = result(-45, VOICE_TOLERANCES.standard);
    expect(flat.events[0].notes[0]).toMatchObject({ verdict: 'wrong', heardAs: 60 });
    expect(flat.feedback).toBe('At bar 1, beat 1 you were 45¢ flat.');
    expect(result(-45, VOICE_TOLERANCES.relaxed).pitch).toBe(1);
  });

  it('leaves the standard as the widest gap between Relaxed and Strict', () => {
    expect(VOICE_TOLERANCES).toEqual({ relaxed: 50, standard: 35, strict: 20 });
    expect(result(45, VOICE_TOLERANCES.relaxed).pitch).toBe(1);
    expect(result(45, VOICE_TOLERANCES.standard).pitch).toBe(0);
    expect(result(45, VOICE_TOLERANCES.strict).pitch).toBe(0);
  });
});

describe('onset timing', () => {
  it('marks a late entry as late and takes no timing credit', () => {
    const result = gradeVoice(exercise(), 60, contour(4, 0, { from: 0.3 }), take, 0, 35);
    expect(result.trusted).toBe(true);
    expect(result.events[0].mark).toBe('late');
    expect(result.events[0].offset).toBeCloseTo(0.3, 6);
    expect(result.timing).toBe(0);
    expect(result.feedback).toContain('late');
  });

  it('keeps a slightly late entry on time inside the window', () => {
    const result = gradeVoice(exercise(), 60, contour(4, 0, { from: 0.1 }), take, 0, 35);
    expect(result.events[0].mark).toBe('good');
    expect(result.timing).toBe(1);
  });

  it('calls a take with no voice at all not scored, with a clear reason', () => {
    const result = gradeVoice(exercise(), 60, contour(4, 0, { from: Infinity }), take, 0, 35);
    expect(result.trusted).toBe(false);
    expect(result.reason).toBe('No singing was heard in this take. Wait for the count-in, then sing.');
    expect(result.events[0].mark).toBe('missed');
    expect(result.events[0].notes[0].verdict).toBe('not-heard');
  });

  it('says a weak, unclear voice is not scored either', () => {
    const result = gradeVoice(exercise(), 60, contour(4, 0, { confidence: 0.4 }), take, 0, 35);
    expect(result.trusted).toBe(false);
    expect(result.events[0].mark).toBe('unsure');
    expect(result.events[0].notes[0].verdict).toBe('unclear');
    expect(result.reason).toBe('Some notes were unclear. This take will not change your progress.');
  });
});

describe('hold', () => {
  it('measures a note that stops early and names it in the feedback', () => {
    const result = gradeVoice(exercise(4), 60, contour(4, 0, { silent: (t) => t > 2 }), take, 0, 35);
    expect(result.trusted).toBe(true);
    expect(result.events[0].notes[0].verdict).toBe('heard');
    expect(result.hold).not.toBeNull();
    expect(result.hold!).toBeLessThan(0.6);
    expect(result.score).toBeLessThan(result.pitch!);
    expect(result.feedback).toBe('Hold the note at bar 1, beat 1 for its full length.');
  });

  it('does not call a note short when it is held for its written length', () => {
    const result = gradeVoice(exercise(2), 60, contour(2), take, 0, 35);
    expect(result.hold).toBe(1);
    expect(result.feedback).not.toContain('Hold the note');
  });
});

describe('takes that cannot be judged', () => {
  const judged = (extra: Partial<typeof take>) => gradeVoice(exercise(), 60, contour(4), { ...take, ...extra }, 0, 35);

  it('refuses interrupted audio, a gappy recording and distorted input', () => {
    const interrupted = judged({ interrupted: true });
    expect(interrupted.trusted).toBe(false);
    expect(interrupted.reason).toBe('Audio timing was interrupted. This take will not change your progress.');
    expect(interrupted.hold).toBeDefined();

    const gappy = judged({ coverage: 0.5 });
    expect(gappy.trusted).toBe(false);
    expect(gappy.reason).toBe('The microphone recording had gaps. This take could not be judged.');

    const clipped = judged({ clipped: 0.02 });
    expect(clipped.trusted).toBe(false);
    expect(clipped.reason).toContain('Move the microphone');
  });
});
