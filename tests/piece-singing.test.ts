import { describe, expect, it } from 'vitest';
import gymnopedie from '../src/piece/packs/gymnopedie-1.piece.txt?raw';
import { compile } from '../src/piece/notation';
import { LADDER } from '../src/piece/curriculum';
import { fromBars, type Exercise } from '../src/piece/exercise';
import { SINGING_STAGES, melodyFromScore, singingBacking, singingExercise, singingUnits } from '../src/piece/singing';
import { voiceSyllables } from '../src/piece/voice-lane';

const score = compile(gymnopedie).score!;
const bars = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const lyricPiece = () =>
  compile(
    'title: t\npitch-mode: sounding\nkey: 0\ntime: 4/4\nvoices: rh@1:R lh@2:L\n== 1\nrh: c4:4 d4:4 e4:4 g4:4\nlh: R\nW: Hel- lo _ world\n',
  ).score!;

describe('melody extraction', () => {
  it('takes the top right-hand line from the Gymnopédie, one note at each onset', () => {
    const melody = melodyFromScore(score, bars(4, 7));
    expect(melody).toHaveLength(9);
    expect(melody.map((note) => note.midi)).toEqual([78, 81, 79, 78, 73, 71, 73, 74, 69]);
    expect(melody.map((note) => note.beat)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(melody.at(-1)!.dur).toBe(3);
    expect(new Set(melody.map((note) => `${note.bar}:${note.tick}`)).size).toBe(melody.length);
  });

  it('keeps the highest note of a chord on the melody staff', () => {
    const chordBar = melodyFromScore(score, [37]); // bar 38: <c♮4 e4 a4 c♮5>
    expect(chordBar).toHaveLength(1);
    expect(chordBar[0].midi).toBe(72);
  });

  it('keeps written lengths and user-supplied lyrics with their notes', () => {
    const sung = melodyFromScore(lyricPiece(), [0]);
    expect(sung.map((note) => note.lyric ?? null)).toEqual(['Hel-', 'lo', null, 'world']);
    expect(sung.map((note) => note.dur)).toEqual([1, 1, 1, 1]);
  });

  it('returns nothing when the requested bars have no melody', () => {
    expect(melodyFromScore(score, bars(0, 3))).toEqual([]); // the introduction is accompaniment only
  });
});

describe('singing course', () => {
  const units = singingUnits(score),
    phrases = units.filter((unit) => unit.kind === 'hand');

  it('names the four singing stages', () => {
    expect(SINGING_STAGES).toEqual(['Hear the melody', 'Phrases', 'Joins', 'Sections and the whole piece']);
  });

  it('starts by hearing the melody and ends with the whole melody', () => {
    expect(units[0]).toMatchObject({
      id: 'sing-listen',
      kind: 'listen',
      stage: 0,
      bars: score.playOrder,
      rungs: [1],
      certify: [],
    });
    expect(units.at(-1)).toMatchObject({
      id: 'sing-performance',
      kind: 'performance',
      stage: 3,
      bars: score.playOrder,
    });
  });

  it('walks phrases, joins and sections on the standard ladder without inventing a melody', () => {
    expect(phrases.length).toBeGreaterThan(0);
    // The introduction has no melody, so it is not a phrase step.
    expect(phrases.some((unit) => unit.id === 'sing-phrase:1-4')).toBe(false);
    for (const unit of units.filter((unit) => unit.kind !== 'listen')) {
      expect(unit.rungs, unit.id).toEqual(LADDER);
      expect(unit.certify, unit.id).toEqual([0.8, 1]);
      expect(unit.hands, unit.id).toEqual(['R']);
      expect(unit.goalBpm, unit.id).toBe(score.tempo.bpm);
      expect(melodyFromScore(score, unit.bars).length, unit.id).toBeGreaterThan(0);
    }
    const ids = new Set(units.map((unit) => unit.id));
    for (const unit of units)
      for (const need of unit.requires) expect(ids.has(need.id), `${unit.id} needs ${need.id}`).toBe(true);
    expect(units.filter((unit) => unit.kind === 'seam').every((unit) => unit.stage === 2)).toBe(true);
    expect(units.filter((unit) => unit.kind === 'section').every((unit) => unit.stage === 3)).toBe(true);
  });
});

describe('singing exercises', () => {
  const units = singingUnits(score),
    tenor = { lowMidi: 48, highMidi: 69 };

  it('makes every step one vocal note at a time, in the singer’s range', () => {
    for (const unit of units) {
      const exercise = singingExercise(score, unit, tenor);
      expect(exercise.instrument, unit.id).toBe('voice');
      expect(
        exercise.events.every((event) => event.grade === 'pitch'),
        unit.id,
      ).toBe(true);
      expect(
        exercise.events.every((event) => event.notes.length === 1),
        unit.id,
      ).toBe(true);
      expect(
        exercise.events.every((event) => event.notes[0].hand === 'R'),
        unit.id,
      ).toBe(true);
      for (const event of exercise.events) {
        expect(event.notes[0].midi, unit.id).toBeGreaterThanOrEqual(tenor.lowMidi);
        expect(event.notes[0].midi, unit.id).toBeLessThanOrEqual(tenor.highMidi);
      }
    }
  });

  it('moves one phrase into a bass or a soprano range, keeping its shape', () => {
    const phrase = units.find((unit) => unit.id === 'sing-phrase:5-8')!,
      bass = singingExercise(score, phrase, { lowMidi: 40, highMidi: 64 }),
      soprano = singingExercise(score, phrase, { lowMidi: 60, highMidi: 81 }),
      bassMidis = bass.events.flatMap((event) => event.notes.map((note) => note.midi));
    expect(bass.transposedSemitones).toBe(-24);
    expect(soprano.transposedSemitones).toBeUndefined();
    expect(bassMidis).toEqual(soprano.events.flatMap((event) => event.notes.map((note) => note.midi - 24)));
    expect(Math.min(...bassMidis)).toBeGreaterThanOrEqual(40);
    expect(Math.max(...bassMidis)).toBeLessThanOrEqual(64);
  });

  it('keeps a user-supplied lyric on the note it belongs to', () => {
    const sung = lyricPiece(),
      exercise = singingExercise(sung, singingUnits(sung)[0], { lowMidi: 60, highMidi: 72 });
    expect(exercise.events.map((event) => event.lyric ?? null)).toEqual(['Hel-', 'lo', null, 'world']);
    expect(exercise.events.map((event) => event.notes[0].lyric ?? null)).toEqual(['Hel-', 'lo', null, 'world']);
    // The lyric is what the lane writes under the bars; a note with no word falls back to the neutral syllable.
    expect(voiceSyllables(exercise, 'lyrics')).toEqual(['Hel-', 'lo', 'la', 'world']);
    expect(voiceSyllables(exercise, 'la')).toEqual(['la', 'la', 'la', 'la']);
    expect(voiceSyllables(exercise, 'solfege')).toEqual(['do', 're', 'mi', 'sol']);
    expect(voiceSyllables(exercise, 'notes')).toEqual(['C4', 'D4', 'E4', 'G4']);
  });

  it('records the shift on the take', () => {
    const exercise: Exercise = singingExercise(
      score,
      units.find((unit) => unit.id === 'sing-phrase:5-8')!,
      { lowMidi: 40, highMidi: 64 },
    );
    expect(exercise.instrument).toBe('voice');
    expect(exercise.transposedSemitones).toBe(-24);
  });
});

describe('singing backing', () => {
  it('moves only the left hand, never grades it, and follows the same shift', () => {
    const plain = fromBars(score, [4, 5], ['L'], 'backing', 'Backing').events.flatMap((event) =>
        event.notes.map((note) => note.midi),
      ),
      backing = singingBacking(score, [4, 5], -12);
    expect(plain.length).toBeGreaterThan(0);
    expect(backing.flatMap((event) => event.notes.map((note) => note.midi))).toEqual(plain.map((midi) => midi - 12));
    expect(backing.every((event) => event.grade === 'none')).toBe(true);
    expect(backing.every((event) => event.notes.every((note) => note.hand === 'L'))).toBe(true);
  });

  it('leaves the accompaniment alone at a zero shift and returns nothing for no bars', () => {
    const plain = fromBars(score, [4], ['L'], 'backing', 'Backing').events.flatMap((event) =>
      event.notes.map((note) => note.midi),
    );
    expect(singingBacking(score, [4], 0).flatMap((event) => event.notes.map((note) => note.midi))).toEqual(plain);
    expect(singingBacking(score, [], 7)).toEqual([]);
  });
});
