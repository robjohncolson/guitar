import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LADDER } from '../src/piece/curriculum';
import {
  buildFoundationsCurriculum,
  FOUNDATIONS_ID,
  FOUNDATIONS_STAGES,
  foundationPace,
  foundationsExercise,
} from '../src/piece/foundations';
import { cueMidi, lessons, stages, type Lesson } from '../src/trainer/curriculum';
import { gradeFoundationsLesson } from '../src/piece/grade';
import { planExercise } from '../src/piece/plan';
import { canPlace, initialUnit } from '../src/piece/progress';
import { takeAction } from '../src/piece/view';

const curriculum = buildFoundationsCurriculum();
const unitOf = (id: string) => curriculum.units.find((unit) => unit.id === id)!;
const notesByBeat = (exercise: ReturnType<typeof foundationsExercise>) =>
  new Map(exercise.events.map((event) => [event.beat, event.notes]));

/**
 * main.ts is the page entry and runs the whole page when imported, so its pure helpers are read from the file and run
 * with only their own dependencies. This runs the real code in main.ts, not a copy of it.
 */
function mainHelper(name: string, params: string, deps: Record<string, unknown>): (...args: any[]) => any {
  const source = readFileSync(new URL('../src/piece/main.ts', import.meta.url), 'utf8'),
    start = source.indexOf(`function ${name}(`);
  expect(start, `${name} is in main.ts`).toBeGreaterThan(-1);
  const open = source.indexOf('{', start);
  let depth = 0,
    end = open;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) {
      end = i + 1;
      break;
    }
  }
  expect(end, `${name} closes its body`).toBeGreaterThan(open);
  return new Function(...Object.keys(deps), `return function ${name}(${params}) ${source.slice(open, end)};`)(
    ...Object.values(deps),
  ) as (...args: any[]) => any;
}

describe('Foundations curriculum', () => {
  it('builds every guitar lesson, in order, across the twelve stages', () => {
    expect(FOUNDATIONS_ID).toBe('foundations');
    expect(FOUNDATIONS_STAGES).toBe(stages);
    expect(curriculum.units.map((unit) => unit.id)).toEqual(lessons.map((lesson) => lesson.id));
    expect(curriculum.units).toHaveLength(22);
    expect(new Set(curriculum.units.map((unit) => unit.stage))).toEqual(new Set(lessons.map((lesson) => lesson.stage)));
    expect(new Set(curriculum.units.map((unit) => unit.stage))).toHaveLength(12);
    expect(lessons.slice(0, 13).map((lesson) => lesson.id)).toEqual([
      'pulse',
      'quarters',
      'two-notes',
      'crossing',
      'rests',
      'phrase',
      'minor',
      'major',
      'offbeats',
      'strum',
      'fingerpick',
      'ear',
      'transfer',
    ]);
    expect(lessons.slice(13).map((lesson) => lesson.id)).toEqual([
      'open-six',
      'first-frets',
      'chromatic-one',
      'chromatic-cross',
      'waltz-arp',
      'dyad-stagger',
      'gym-dmaj7',
      'gym-gmaj7',
      'gym-waltz',
    ]);
  });

  it('keeps the bridge lessons in three where the waltz needs it and four elsewhere', () => {
    expect(foundationsExercise(unitOf('pulse')).beatsPerBar).toBe(4);
    expect(foundationsExercise(unitOf('waltz-arp')).beatsPerBar).toBe(3);
    expect(foundationsExercise(unitOf('gym-waltz')).beatsPerBar).toBe(3);
  });

  it('waits for a first clean take before the ordinary tempo', () => {
    expect(foundationPace(0)).toBe('wait');
    expect(foundationPace(Number.NaN)).toBe('wait');
    expect(foundationPace(1)).toBe('flow');
  });

  it('carries each lesson’s text, goal tempo and the standard Pieces ladder', () => {
    for (const lesson of lessons) {
      const unit = unitOf(lesson.id);
      expect(unit).toMatchObject({
        kind: 'foundations',
        stage: lesson.stage,
        title: lesson.title,
        goal: lesson.goal,
        why: lesson.theory,
        technique: lesson.technique,
        create: lesson.create,
        lessonId: lesson.id,
        goalBpm: lesson.maxBpm,
        rungs: LADDER,
        certify: [0.8, 1],
        hands: ['R'],
      });
      expect(unit.byEar).toBe(lesson.byEar);
      expect(unit.rhythmOnly).toBe(lesson.rhythmOnly);
    }
  });

  it('builds a playable guitar exercise for every lesson', () => {
    for (const lesson of lessons) {
      const unit = unitOf(lesson.id),
        exercise = foundationsExercise(unit);
      expect(exercise).toMatchObject({
        id: lesson.id,
        instrument: 'guitar',
        beats: lesson.beats,
        lessonId: lesson.id,
      });
      expect(exercise.beatsPerBar).toBe(lesson.beatsPerBar ?? 4);
      expect(exercise.title).toBe(lesson.title);
      expect(exercise.events).toHaveLength(lesson.notes.length);
      expect(exercise.events.every((event) => event.grade === (lesson.rhythmOnly ? 'onset' : 'pitch'))).toBe(true);
      expect(exercise.bars.length).toBeGreaterThan(0);
    }
  });

  it('keeps every cue’s MIDI, string, fret, length and short-note marks', () => {
    for (const lesson of lessons) {
      const exercise = foundationsExercise(unitOf(lesson.id)),
        byBeat = notesByBeat(exercise);
      for (const cue of lesson.notes) {
        const notes = byBeat.get(cue.beat);
        expect(notes).toHaveLength(1);
        expect(notes![0]).toMatchObject({
          midi: cueMidi(cue),
          hand: 'R',
          dur: cue.length,
          string: cue.string,
          fret: cue.fret,
        });
        expect(notes![0].damp).toBe(cue.damp);
        expect(notes![0].accent).toBe(cue.accent);
      }
    }
  });

  it('grades strum timing only, keeps rests damped and hides cues for the ear lesson', () => {
    const strum = unitOf('strum'),
      strumExercise = foundationsExercise(strum);
    expect(strum.rhythmOnly).toBe(true);
    expect(strumExercise.events.every((event) => event.grade === 'onset')).toBe(true);

    const rests = foundationsExercise(unitOf('rests'));
    expect(rests.events.flatMap((event) => event.notes).every((note) => note.damp === true)).toBe(true);

    const ear = unitOf('ear'),
      earExercise = foundationsExercise(ear);
    expect(ear.byEar).toBe(true);
    expect(earExercise.byEar).toBe(true);
    expect(earExercise.events.every((event) => event.grade === 'pitch')).toBe(true);
  });
});

/** The same take the guitar course grades: each cue played exactly on its beat, with a chosen release length. */
const takeLesson = (lesson: Lesson, duration: number | undefined, bpm = 60, coverage = 1) => {
  const period = 60 / bpm;
  return gradeFoundationsLesson(
    lesson,
    bpm,
    lesson.notes.map((cue) => ({
      t: cue.beat * period,
      midi: cueMidi(cue),
      confidence: 1,
      duration,
    })),
    { coverage, clipped: 0 },
    0,
  );
};

describe('creative takes', () => {
  it('plans a count-in and the full click track with no demonstration, support or backing', () => {
    const ex = foundationsExercise(unitOf('pulse')),
      plan = planExercise(ex, 60, 0, 'creative', 2, true, ex.events);
    expect(plan.kind).toBe('creative');
    expect(plan.support).toBe(0);
    expect(plan.sounds.every((sound) => sound.kind === 'click')).toBe(true);
    expect(plan.playAt - plan.start).toBeCloseTo(4, 6);
    expect(plan.end - plan.playAt).toBeCloseTo(ex.beats, 6);
    expect(plan.sounds.filter((sound) => sound.kind === 'click' && sound.at >= plan.playAt - 1e-9)).toHaveLength(
      ex.beats,
    );
  });
});

describe('Foundations grading', () => {
  it('scores damped releases from the guitar course’s own articulation rule', () => {
    const rests = lessons.find((lesson) => lesson.id === 'rests')!;
    const good = takeLesson(rests, 0.75),
      short = takeLesson(rests, 0.3),
      long = takeLesson(rests, 1.2);
    expect(good.articulation).toBe(1);
    expect(good.score).toBe(1);
    expect(good.trusted).toBe(true);
    expect(good.events.every((event) => event.mark === 'good')).toBe(true);
    expect(short.articulation).toBe(0);
    expect(short.score).toBe(0);
    expect(short.feedback).toBe('Let the short notes last a little longer before muting.');
    expect(long.articulation).toBe(0);
    expect(long.score).toBe(0);
    expect(long.feedback).toBe('Touch the string sooner so the marked rests become quiet.');
  });

  it('keeps strum rhythm-only: no pitch score and no articulation', () => {
    const strum = lessons.find((lesson) => lesson.id === 'strum')!;
    const graded = takeLesson(strum, undefined);
    expect(graded.pitch).toBeNull();
    expect(graded.articulation).toBeNull();
    expect(graded.trusted).toBe(true);
    expect(graded.events.every((event) => event.mark === 'good')).toBe(true);
    expect(graded.events.every((event) => event.notes[0].verdict === 'unchecked')).toBe(true);
    expect(graded.events.every((event) => event.notes[0].reason === 'timing only')).toBe(true);
    expect(graded.checked).toBe(0);
  });

  it('names a wrong pitch and never invents a score for unclear or untrusted input', () => {
    const pulse = lessons.find((lesson) => lesson.id === 'pulse')!,
      period = 1,
      wrong = gradeFoundationsLesson(
        pulse,
        60,
        pulse.notes.map((cue) => ({ t: cue.beat * period, midi: cueMidi(cue) + 1, confidence: 1, duration: 0.5 })),
        { coverage: 1, clipped: 0 },
        0,
      );
    expect(wrong.events.every((event) => event.mark === 'good')).toBe(true);
    expect(wrong.events[0].notes[0]).toMatchObject({ verdict: 'wrong' });
    expect(wrong.events[0].notes[0].heardAs).toBe(cueMidi(pulse.notes[0]) + 1);
    expect(wrong.pitch).toBe(0);
    expect(wrong.score).toBe(0);
    expect(wrong.checked).toBe(pulse.notes.length);

    const unclear = gradeFoundationsLesson(
      pulse,
      60,
      pulse.notes.map((cue) => ({ t: cue.beat * period, midi: cueMidi(cue), confidence: 0.2, duration: 0.5 })),
      { coverage: 1, clipped: 0 },
      0,
    );
    expect(unclear.trusted).toBe(false);
    expect(unclear.events.every((event) => event.mark === 'unsure')).toBe(true);
    expect(unclear.events.every((event) => event.notes[0].verdict === 'unclear')).toBe(true);
    expect(unclear.checked).toBe(0);
    expect(unclear.unclear).toBe(pulse.notes.length);

    const gappy = takeLesson(pulse, 0.5, 60, 0.5);
    expect(gappy.trusted).toBe(false);
    expect(gappy.reason).toMatch(/gaps/);
    const interrupted = gradeFoundationsLesson(
      pulse,
      60,
      pulse.notes.map((cue) => ({ t: cue.beat * period, midi: cueMidi(cue), confidence: 1, duration: 0.5 })),
      { coverage: 1, clipped: 0, interrupted: true },
      0,
    );
    expect(interrupted.trusted).toBe(false);
    expect(interrupted.reason).toMatch(/interrupted/);
  });
});

describe('“Make it yours” free takes and the starting-point check', () => {
  it('keeps a creative take as free play: shown to hear back, never scored or saved as progress', () => {
    expect(takeAction({ kind: 'creative' })).toBe('free');
    // Even a stray result can never turn a creative answer into a scored take.
    expect(takeAction({ kind: 'creative', result: { score: 1 } })).toBe('free');
    expect(takeAction({ kind: 'practice', result: { score: 1 } })).toBe('scored');
    expect(takeAction({ kind: 'practice' })).toBe('none');

    const source = readFileSync(new URL('../src/piece/main.ts', import.meta.url), 'utf8'),
      a = source.indexOf("if (takeAction(take) === 'free')"),
      b = source.indexOf('progress.log = logDay', a);
    expect(a, 'the free-take branch is in main.ts').toBeGreaterThan(-1);
    expect(b, 'the day log follows it').toBeGreaterThan(a);
    const block = source.slice(a, b);
    expect(block).toMatch(/showTake\(take\)/);
    expect(block).toMatch(/el\('piece-result'\)\.hidden = true/);
    expect(block).toMatch(/openDrawer\('piece-last'/);
    // No progress write, no score card and no comfort answer in the free-take path.
    expect(block).not.toMatch(/progress\.|persist\(\)|hidden = false|comfort/);
  });

  it('offers the starting-point check on every fresh Foundations lesson, never after it is learned', () => {
    for (const unit of curriculum.units) {
      expect(canPlace(unit, initialUnit(), unit.rungs.length - 1), unit.id).toBe(true);
      expect(canPlace(unit, { ...initialUnit(), learned: true }, unit.rungs.length - 1), unit.id).toBe(false);
    }
  });
});

describe('wrong-pitch timing', () => {
  it('keeps early and late attacks on a wrong pitch, so the strip still shows the timing', () => {
    const pulse = lessons.find((lesson) => lesson.id === 'pulse')!,
      offsets = [0, -0.25, 0.25, 0],
      graded = gradeFoundationsLesson(
        pulse,
        60,
        pulse.notes.map((cue, i) => ({
          t: cue.beat + offsets[i],
          midi: cueMidi(cue) + 1,
          confidence: 1,
          duration: 0.5,
        })),
        { coverage: 1, clipped: 0 },
        0,
      );
    // The pitch is still named wrong in each verdict; only the timing mark recovers the early/late attack.
    expect(graded.events.every((event) => event.notes[0].verdict === 'wrong')).toBe(true);
    expect(graded.events.map((event) => event.mark)).toEqual(['good', 'early', 'late', 'good']);
    expect(graded.events.map((event) => event.offset)).toEqual(offsets);
  });
});

describe('deep links', () => {
  const resolve = mainHelper('resolveBootCourse', 'search, hash, saved', { FOUNDATIONS_ID });

  it('opens the course and step that an old /piece.html address asks for', () => {
    expect(resolve('?course=foundations', '#pulse', '')).toEqual({ course: 'foundations', step: 'pulse' });
    expect(resolve('?course=gymnopedie-1', '#R:5-8', 'other')).toEqual({ course: 'gymnopedie-1', step: 'R:5-8' });
    expect(resolve('?course=%20foundations%20', '', '')).toEqual({ course: 'foundations' });
    expect(resolve('', '#pulse', 'gymnopedie-1')).toEqual({ course: 'gymnopedie-1', step: 'pulse' });
    expect(resolve('', '', '')).toEqual({ course: 'foundations' });
    expect(resolve('', '', 'gymnopedie-1')).toEqual({ course: 'gymnopedie-1' });
    expect(resolve('', '#', 'gymnopedie-1')).toEqual({ course: 'gymnopedie-1' });
    // A malformed hash names no step, so the course opens as it would have without it.
    expect(resolve('', '#%E0%A4%A', '')).toEqual({ course: 'foundations' });
  });

  it('selects the hashed step only when the opened course holds it', () => {
    const source = readFileSync(new URL('../src/piece/main.ts', import.meta.url), 'utf8');
    expect(source).toMatch(
      /if \(boot\.step && progress\.selected\.piece && units\(\)\.some\(\(u\) => u\.id === boot\.step\)\) selectUnit\(boot\.step\)/,
    );
  });
});
