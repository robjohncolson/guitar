import { describe, expect, it } from 'vitest';
import { LADDER } from '../src/piece/curriculum';
import { clearPieceProgress, initialUnit, parsePieceProgress } from '../src/piece/progress';
import {
  buildVocalFoundationsCurriculum,
  VOCAL_FOUNDATIONS_ID,
  VOCAL_FOUNDATIONS_TITLE,
  VOCAL_STAGES,
  vocalCentre,
  vocalFoundationsExercise,
} from '../src/piece/vocal-foundations';
import { VOICE_PRESETS, type VoicePreset, type VoiceRange } from '../src/piece/voice-range';

const curriculum = buildVocalFoundationsCurriculum(),
  units = curriculum.units,
  unitOf = (id: string) => units.find((unit) => unit.id === id)!,
  PRESETS = ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano'] as const,
  ranges = PRESETS.map((preset) => [preset, VOICE_PRESETS[preset]!] as [VoicePreset, VoiceRange]);

describe('Vocal Foundations curriculum', () => {
  it('names the course and its five stages', () => {
    expect(VOCAL_FOUNDATIONS_ID).toBe('vocal-foundations');
    expect(VOCAL_FOUNDATIONS_TITLE).toBe('Vocal Foundations');
    expect(VOCAL_STAGES).toEqual(['Warm-up', 'Steady pitch & hold', 'Intervals', 'Scales & arpeggios', 'Match by ear']);
    expect(curriculum.title).toBe(VOCAL_FOUNDATIONS_TITLE);
    expect(curriculum.goalBpm).toBeGreaterThan(20);
  });

  it('teaches two warm-ups, then three lessons in each of the next stages and two by ear', () => {
    expect(units).toHaveLength(13);
    expect(new Set(units.map((unit) => unit.id)).size).toBe(units.length);
    expect(VOCAL_STAGES.map((_, stage) => units.filter((unit) => unit.stage === stage).length)).toEqual([
      2, 3, 3, 3, 2,
    ]);
    expect(units.map((unit) => unit.stage)).toEqual([...units.map((unit) => unit.stage)].sort((a, b) => a - b));
    expect(units.filter((unit) => unit.byEar).map((unit) => unit.id)).toEqual(['vocal-ear:call', 'vocal-ear:interval']);
    expect(units.filter((unit) => unit.byEar).every((unit) => unit.stage === 4)).toBe(true);
  });

  it('keeps the warm-up gentle and unscored while the lessons use the standard ladder', () => {
    const warmups = units.filter((unit) => unit.unscored);
    expect(warmups.map((unit) => unit.id)).toEqual(['vocal-warmup:hum', 'vocal-warmup:hold']);
    for (const unit of warmups) {
      expect(unit.kind).toBe('warmup');
      expect(unit.certify).toEqual([]);
      expect(unit.rungs).toBe(LADDER);
    }
    for (const unit of units.filter((candidate) => !candidate.unscored)) {
      expect(unit.kind).toBe('vocal-foundations');
      expect(unit.rungs).toBe(LADDER);
      expect(unit.certify).toEqual([0.8, 1]);
      expect(unit.hands).toEqual(['R']);
      expect(unit.bars).toEqual([]);
      expect(unit.goalBpm).toBeGreaterThan(20);
      expect(unit.goal).not.toBe('');
      expect(unit.technique).not.toBe('');
      expect(unit.lessonId).toBe(unit.id);
    }
  });
});

describe('Vocal Foundations exercises', () => {
  it('builds one vocal note at a time for every lesson and preset', () => {
    for (const [preset, range] of ranges) {
      for (const unit of units) {
        const exercise = vocalFoundationsExercise(unit, range),
          midis = exercise.events.flatMap((event) => event.notes.map((note) => note.midi));
        expect(exercise.id, `${preset}/${unit.id}`).toBe(unit.id);
        expect(exercise.title, unit.id).toBe(unit.title);
        expect(exercise.lessonId, unit.id).toBe(unit.lessonId);
        expect(exercise.instrument, unit.id).toBe('voice');
        expect(exercise.beatsPerBar, unit.id).toBe(4);
        expect(exercise.beats, unit.id).toBeGreaterThan(0);
        expect(exercise.events.length, unit.id).toBeGreaterThan(0);
        expect(
          exercise.events.every((event) => event.grade === 'pitch'),
          unit.id,
        ).toBe(true);
        expect(
          exercise.events.every((event) => event.notes.length === 1 && event.notes[0].hand === 'R'),
          unit.id,
        ).toBe(true);
        expect(
          exercise.events.every((event) => event.notes[0].dur > 0),
          unit.id,
        ).toBe(true);
        expect(Math.min(...midis), `${preset}/${unit.id}`).toBeGreaterThanOrEqual(range.lowMidi);
        expect(Math.max(...midis), `${preset}/${unit.id}`).toBeLessThanOrEqual(range.highMidi);
        expect(exercise.bars.length, unit.id).toBe(Math.ceil(exercise.beats / 4));
      }
    }
  });

  it('puts the centre-note holds on the singer’s comfortable centre pitch', () => {
    for (const [preset, range] of ranges) {
      const exercise = vocalFoundationsExercise(unitOf('vocal-hold:long'), range);
      expect(exercise.events[0].notes[0].midi, preset).toBe(vocalCentre(range));
      expect(exercise.transposedSemitones, preset).toBeUndefined();
    }
  });

  it('keeps each lesson’s interval shape in every voice range', () => {
    const shape = (unit: (typeof units)[number], range: VoiceRange) => {
      const midis = vocalFoundationsExercise(unit, range).events.map((event) => event.notes[0].midi);
      return midis.map((midi, index) => (index ? midi - midis[index - 1] : 0));
    };
    for (const unit of units) {
      const base = shape(unit, ranges[1][1]);
      for (const [preset, range] of ranges) {
        expect(shape(unit, range), `${preset}/${unit.id}`).toEqual(base);
        const shift = vocalFoundationsExercise(unit, range).transposedSemitones;
        if (shift !== undefined) expect(Number.isInteger(shift), `${preset}/${unit.id}`).toBe(true);
      }
    }
  });

  it('keeps the by-ear lessons hidden during the take', () => {
    for (const unit of units.filter((candidate) => candidate.byEar)) {
      expect(vocalFoundationsExercise(unit, ranges[1][1]).byEar).toBe(true);
    }
    for (const unit of units.filter((candidate) => !candidate.byEar)) {
      expect(vocalFoundationsExercise(unit, ranges[1][1]).byEar).toBeUndefined();
    }
  });

  it('stays inside a custom range narrower than an octave, and refuses an unknown lesson', () => {
    const custom: VoiceRange = { lowMidi: 60, highMidi: 64 };
    for (const unit of units) {
      const exercise = vocalFoundationsExercise(unit, custom),
        midis = exercise.events.flatMap((event) => event.notes.map((note) => note.midi));
      expect(Math.min(...midis), unit.id).toBeGreaterThanOrEqual(60);
      expect(Math.max(...midis), unit.id).toBeLessThanOrEqual(64);
    }
    expect(() =>
      vocalFoundationsExercise({ ...unitOf('vocal-hold:long'), id: 'nope', lessonId: 'nope' }, custom),
    ).toThrow(/Unknown Vocal Foundations lesson/);
  });

  it('clears every Vocal Foundations step and leaves other pieces alone', () => {
    const progress = parsePieceProgress(null),
      unit = { ...initialUnit(), rung: 2, attempts: 1, last: 1000 },
      weak = { unit: 'vocal-hold:long', from: 0, to: 1, hands: ['R'] as ('L' | 'R')[], due: 1000, count: 1 };
    // Both possible keys are covered: the plain built-in course key today, and the older singing tag.
    progress.units[`${VOCAL_FOUNDATIONS_ID}|vocal-hold:long`] = unit;
    progress.units[`${VOCAL_FOUNDATIONS_ID}#voice|vocal-hold:long`] = unit;
    progress.units['gymnopedie-1|listen'] = unit;
    progress.bests[`${VOCAL_FOUNDATIONS_ID}|vocal-hold:long`] = {
      score: 0.8,
      tight: 20,
      last: 0.5,
      memory: false,
      date: 1000,
    };
    progress.bests['gymnopedie-1|listen'] = { score: 0.5, tight: 30, last: 0.4, memory: false, date: 1000 };
    progress.today[VOCAL_FOUNDATIONS_ID] = { day: '2026-11-28', rows: [] };
    progress.today['gymnopedie-1'] = { day: '2026-11-28', rows: [] };
    progress.goals[VOCAL_FOUNDATIONS_ID] = 72;
    progress.weakSpots[VOCAL_FOUNDATIONS_ID] = [weak];
    progress.history = [
      { date: 1000, piece: VOCAL_FOUNDATIONS_ID, unit: 'vocal-hold:long', bpm: 60, score: 0.8, trusted: true },
      { date: 1000, piece: 'gymnopedie-1', unit: 'listen', bpm: 60, score: 0.5, trusted: true },
    ];

    clearPieceProgress(progress, VOCAL_FOUNDATIONS_ID);

    expect(Object.keys(progress.units)).toEqual(['gymnopedie-1|listen']);
    expect(Object.keys(progress.bests)).toEqual(['gymnopedie-1|listen']);
    expect(progress.today[VOCAL_FOUNDATIONS_ID]).toBeUndefined();
    expect(progress.today['gymnopedie-1']).toBeDefined();
    expect(progress.goals[VOCAL_FOUNDATIONS_ID]).toBeUndefined();
    expect(progress.weakSpots[VOCAL_FOUNDATIONS_ID]).toBeUndefined();
    expect(progress.history.map((take) => take.piece)).toEqual(['gymnopedie-1']);
  });
});

describe('unscored warm-up steps', () => {
  it('never change ladder progress, whatever the take scored', async () => {
    const { advanceUnit } = await import('../src/piece/progress');
    const { initialUnit } = await import('../src/piece/progress');
    const warm = buildVocalFoundationsCurriculum().units.find((u) => u.unscored)!;
    const before = initialUnit();
    for (const score of [0, 0.5, 1]) {
      const out = advanceUnit(warm, before, { trusted: true, score }, true, Date.now(), true);
      expect(out.progress).toEqual(before);
      expect(out.event.kind).toBe('uncounted');
    }
  });
});
