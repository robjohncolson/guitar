import { describe, expect, it } from 'vitest';
import { LADDER } from '../src/piece/curriculum';
import {
  buildFoundationsCurriculum,
  FOUNDATIONS_ID,
  FOUNDATIONS_STAGES,
  foundationsExercise,
} from '../src/piece/foundations';
import { cueMidi, lessons, stages } from '../src/trainer/curriculum';

const curriculum = buildFoundationsCurriculum();
const unitOf = (id: string) => curriculum.units.find((unit) => unit.id === id)!;
const notesByBeat = (exercise: ReturnType<typeof foundationsExercise>) =>
  new Map(exercise.events.map((event) => [event.beat, event.notes]));

describe('Foundations curriculum', () => {
  it('builds every guitar lesson, in order, across the six stages', () => {
    expect(FOUNDATIONS_ID).toBe('foundations');
    expect(FOUNDATIONS_STAGES).toBe(stages);
    expect(curriculum.units.map((unit) => unit.id)).toEqual(lessons.map((lesson) => lesson.id));
    expect(curriculum.units).toHaveLength(13);
    expect(new Set(curriculum.units.map((unit) => unit.stage))).toEqual(new Set(lessons.map((lesson) => lesson.stage)));
    expect(new Set(curriculum.units.map((unit) => unit.stage))).toHaveLength(6);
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
        beatsPerBar: 4,
        beats: lesson.beats,
        lessonId: lesson.id,
      });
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
