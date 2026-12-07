import { noteNames } from '../music/notes';
import { cueMidi, lessons, openStrings, stages, type Lesson } from '../trainer/curriculum';
import { LADDER, type Curriculum, type Unit } from './curriculum';
import { toEvents, type Exercise, type XNote } from './exercise';
import { FOUNDATIONS_ID } from './foundations-migrate';

/** The built-in guitar course, defined once in `foundations-migrate.ts`. */
export { FOUNDATIONS_ID };
/** The stages of the guitar course, as the Pieces course view shows them. */
export const FOUNDATIONS_STAGES = stages;
export const FOUNDATIONS_TITLE = 'Guitar Foundations';

const BEATS_PER_BAR = 4;
/** Foundations is a guitar-only course: every take is plucked by the right hand. */
const HAND = 'R' as const;

function foundationsUnit(lesson: Lesson): Unit {
  return {
    id: lesson.id,
    kind: 'foundations',
    stage: lesson.stage,
    title: lesson.title,
    goal: lesson.goal,
    why: lesson.theory,
    bars: [],
    hands: [HAND],
    requires: [],
    // Option A: the standard Pieces ladder, scaled to this lesson's own goal tempo.
    rungs: LADDER,
    certify: [0.8, 1],
    goalBpm: lesson.maxBpm,
    technique: lesson.technique,
    create: lesson.create,
    lessonId: lesson.id,
    ...(lesson.byEar ? { byEar: true } : {}),
    ...(lesson.rhythmOnly ? { rhythmOnly: true } : {}),
  };
}

/** Every guitar lesson as one Pieces course, in teaching order. */
export function buildFoundationsCurriculum(): Curriculum {
  const tuning = [...openStrings]
    .reverse()
    .map((midi) => noteNames[midi % 12])
    .join(' ');
  return {
    title: FOUNDATIONS_TITLE,
    key: 'A minor',
    goalBpm: Math.max(...lessons.map((lesson) => lesson.maxBpm)),
    units: lessons.map(foundationsUnit),
    summary: [
      `${lessons.length} lessons in ${stages.length} stages`,
      `Standard tuning: ${tuning}. One small phrase at a time.`,
      'The microphone checks timing and pitch. An unclear take never counts either way.',
    ],
  };
}

/** The take a Foundations step asks for, built from the lesson's own cues. */
export function foundationsExercise(unit: Unit): Exercise {
  const id = unit.lessonId ?? unit.id,
    lesson = lessons.find((candidate) => candidate.id === id);
  if (!lesson) throw new Error(`Unknown Foundations lesson: ${id}`);
  const beatsPerBar = lesson.beatsPerBar ?? BEATS_PER_BAR;
  const notes: (XNote & { beat: number })[] = lesson.notes.map((cue) => ({
    beat: cue.beat,
    midi: cueMidi(cue),
    hand: HAND,
    dur: cue.length,
    string: cue.string,
    fret: cue.fret,
    ...(cue.damp !== undefined ? { damp: cue.damp } : {}),
    ...(cue.accent !== undefined ? { accent: cue.accent } : {}),
  }));
  return {
    id: unit.id,
    title: unit.title,
    instrument: 'guitar',
    beatsPerBar,
    beats: lesson.beats,
    keySig: 0,
    // Strummed lessons are judged on their attacks only; every other lesson checks pitch too.
    events: toEvents(notes, lesson.rhythmOnly ? 'onset' : 'pitch'),
    bars: Array.from({ length: Math.max(1, Math.ceil(lesson.beats / beatsPerBar)) }, (_, bar) => ({
      beat: bar * beatsPerBar,
      number: bar + 1,
    })),
    chords: [],
    lessonId: lesson.id,
    ...(lesson.byEar ? { byEar: true } : {}),
  };
}

/** Wait until the learner has one clean take of a lesson, then the ordinary tempo. Does not start audio or move the ladder. */
export function foundationPace(cleanTakes: number): 'wait' | 'flow' {
  return Number.isFinite(cleanTakes) && cleanTakes > 0 ? 'flow' : 'wait';
}
