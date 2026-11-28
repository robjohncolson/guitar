import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import type { Exercise } from '../src/piece/exercise';
import { defaultSyllableMode, solfegeFor, syllableForNote, tonicForExercise } from '../src/piece/syllables';
import { buildVocalFoundationsCurriculum, VOCAL_FOUNDATIONS_ID } from '../src/piece/vocal-foundations';

const base: Exercise = {
  id: 'take',
  title: 'Take',
  instrument: 'piano',
  beatsPerBar: 4,
  beats: 4,
  keySig: 0,
  events: [],
  bars: [{ beat: 0, number: 1 }],
  chords: [],
};

const exercise = (over: Partial<Exercise>): Exercise => ({ ...base, ...over });

describe('defaultSyllableMode', () => {
  it("opens pieces on 'la'", () => {
    expect(defaultSyllableMode('gymnopedie-1', { stage: 0 }, false)).toBe('la');
    expect(defaultSyllableMode('gymnopedie-1', { stage: 5 }, false)).toBe('la');
  });

  it('shows user lyrics first when a piece has W: lines', () => {
    expect(defaultSyllableMode('my-song', { stage: 0 }, true)).toBe('lyrics');
  });

  it("keeps warm-ups and holds on 'la'", () => {
    expect(defaultSyllableMode(VOCAL_FOUNDATIONS_ID, { stage: 0, unscored: true }, false)).toBe('la');
    expect(defaultSyllableMode(VOCAL_FOUNDATIONS_ID, { stage: 1 }, false)).toBe('la');
  });

  it('uses movable do for intervals, scales and ear lessons', () => {
    expect(defaultSyllableMode(VOCAL_FOUNDATIONS_ID, { stage: 2 }, false)).toBe('solfege');
    expect(defaultSyllableMode(VOCAL_FOUNDATIONS_ID, { stage: 3 }, false)).toBe('solfege');
    expect(defaultSyllableMode(VOCAL_FOUNDATIONS_ID, { stage: 4 }, false)).toBe('solfege');
    expect(defaultSyllableMode(VOCAL_FOUNDATIONS_ID, { stage: 0, byEar: true }, false)).toBe('solfege');
  });

  it('agrees with every built-in vocal lesson', () => {
    const units = buildVocalFoundationsCurriculum().units;
    for (const unit of units) {
      const expected = unit.stage >= 2 ? 'solfege' : 'la';
      expect(defaultSyllableMode(VOCAL_FOUNDATIONS_ID, unit, false), unit.id).toBe(expected);
    }
  });
});

describe('solfegeFor', () => {
  it('names all twelve movable-do syllables', () => {
    const syllables = Array.from({ length: 12 }, (_, i) => solfegeFor(60 + i, 60));
    expect(syllables).toEqual(['do', 'di', 're', 'me', 'mi', 'fa', 'fi', 'sol', 'le', 'la', 'te', 'ti']);
  });

  it('wraps an octave back to do', () => {
    expect(solfegeFor(72, 60)).toBe('do');
    expect(solfegeFor(59, 60)).toBe('ti');
  });
});

describe('tonicForExercise', () => {
  it('puts do on the key-signature home note', () => {
    const dMajor = exercise({ keySig: 2 });
    expect(tonicForExercise(dMajor)).toBe(2);
    expect(syllableForNote({ midi: 62 }, 'solfege', tonicForExercise(dMajor), dMajor.keySig)).toBe('do');
    expect(syllableForNote({ midi: 64 }, 'solfege', tonicForExercise(dMajor), dMajor.keySig)).toBe('re');
  });

  it('moves with a transpose: D major down two semitones puts do on C', () => {
    const transposed = exercise({ keySig: 2, transposedSemitones: -2 });
    expect(tonicForExercise(transposed)).toBe(0);
    expect(syllableForNote({ midi: 60 }, 'solfege', tonicForExercise(transposed), transposed.keySig)).toBe('do');
    expect(syllableForNote({ midi: 62 }, 'solfege', tonicForExercise(transposed), transposed.keySig)).toBe('re');
  });

  it('takes a Vocal Foundations lesson from its own first note', () => {
    const vocal = exercise({
      instrument: 'voice',
      lessonId: 'vocal-scale:five',
      keySig: 0,
      events: [{ beat: 0, grade: 'pitch', notes: [{ midi: 62, hand: 'R', dur: 1 }] }],
    });
    expect(tonicForExercise(vocal)).toBe(62);
    expect(syllableForNote({ midi: 64 }, 'solfege', tonicForExercise(vocal), vocal.keySig)).toBe('re');
  });

  it('keeps a piece sung in voice mode on its written key', () => {
    const sung = exercise({
      instrument: 'voice',
      keySig: 2,
      transposedSemitones: -2,
      events: [{ beat: 0, grade: 'pitch', notes: [{ midi: 64, hand: 'R', dur: 1 }] }],
    });
    expect(tonicForExercise(sung)).toBe(0);
  });
});

describe('syllableForNote', () => {
  it("returns 'la' for the neutral mode", () => {
    expect(syllableForNote({ midi: 64 }, 'la', 60, 0)).toBe('la');
    expect(syllableForNote({ midi: 64, lyric: 'Hel' }, 'la', 60, 0)).toBe('la');
  });

  it('spells a note name with the key accidentals', () => {
    expect(syllableForNote({ midi: 61 }, 'notes', 60, 0)).toBe('C♯4');
    expect(syllableForNote({ midi: 61 }, 'notes', 60, -2)).toBe('D♭4');
  });

  it('shows a user lyric, falling back to la', () => {
    expect(syllableForNote({ midi: 64, lyric: 'lo' }, 'lyrics', 60, 0)).toBe('lo');
    expect(syllableForNote({ midi: 64 }, 'lyrics', 60, 0)).toBe('la');
  });
});

describe('vocal cues', () => {
  it('gives every lesson and warm-up one short line', () => {
    const units = buildVocalFoundationsCurriculum().units;
    expect(units).toHaveLength(13);
    for (const unit of units) {
      expect(unit.cue, unit.id).toBeTruthy();
      const cue = unit.cue!.trim();
      expect(cue, unit.id).toBe(unit.cue);
      expect(cue.length, unit.id).toBeLessThanOrEqual(90);
      expect(cue, unit.id).not.toContain('\n');
    }
  });

  it('ships no W: lyrics in bundled pieces', () => {
    const dir = new URL('../src/piece/packs/', import.meta.url);
    const pieces = readdirSync(dir).filter((name) => name.endsWith('.piece.txt'));
    expect(pieces.length).toBeGreaterThan(0);
    for (const name of pieces) {
      const text = readFileSync(new URL(name, dir), 'utf8');
      expect(text, name).not.toMatch(/^\s*W:/m);
    }
  });
});
