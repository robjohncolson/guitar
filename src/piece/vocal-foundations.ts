import { LADDER, type Curriculum, type Unit } from './curriculum';
import { toEvents, type Exercise, type XNote } from './exercise';
import { transposeSemitones, type VoiceRange } from './voice-range';

/**
 * The built-in vocal course: a short unscored warm-up, then steady pitch and hold, intervals, scales and arpeggios,
 * and matching by ear. Every lesson is written relative to the singer's comfortable centre note and moved into their
 * own range when the take is built, so the same course works for a bass and a soprano. It uses the standard Pieces
 * tempo ladder and the same saved progress as every other course; there is no separate vocal grading or progress.
 */

export const VOCAL_FOUNDATIONS_ID = 'vocal-foundations';
export const VOCAL_FOUNDATIONS_TITLE = 'Vocal Foundations';
export const VOCAL_STAGES = ['Warm-up', 'Steady pitch & hold', 'Intervals', 'Scales & arpeggios', 'Match by ear'];

const BEATS_PER_BAR = 4;
/** Voice takes are melody lines; the guitar course's right-hand lane already carries a single vocal line. */
const HAND = 'R' as const;
const GOAL_BPM = 72;

interface VocalCue {
  /** Semitones above the singer's comfortable centre note. */
  offset: number;
  beat: number;
  dur: number;
}

interface VocalLesson {
  id: string;
  stage: number;
  title: string;
  goal: string;
  why: string;
  /** One short line shown on the stage: how to sing this step today. */
  cue: string;
  technique: string;
  bpm: number;
  /** A gentle warm-up: it is sung for comfort, never scored, and never moves the ladder. */
  unscored?: boolean;
  /** The target line is hidden during the take: match it by ear. */
  byEar?: boolean;
  cues: VocalCue[];
}

/** A stepwise line, one cue per `step` beats. */
const line = (offsets: number[], step = 1, dur = 1, start = 0): VocalCue[] =>
  offsets.map((offset, index) => ({ offset, beat: start + index * step, dur }));

const LESSONS: VocalLesson[] = [
  {
    id: 'vocal-warmup:hum',
    stage: 0,
    title: 'Gentle five-note hum',
    goal: 'Hum or sing a soft five-note rise and fall on “mm”. Stay loose and quiet; the point is comfort, not volume.',
    why: 'A gentle slide wakes up the voice without asking it for anything it has not done yet today.',
    cue: "Hum on 'mm' or sing on 'la' — stay loose and quiet",
    technique: 'Let the jaw hang loose and keep the breath easy. If the top feels tight, sing the whole shape lower.',
    bpm: 60,
    unscored: true,
    cues: line([0, 1, 2, 3, 4, 3, 2, 1, 0]),
  },
  {
    id: 'vocal-warmup:hold',
    stage: 0,
    title: 'Sustained breath hold',
    goal: 'Sing one comfortable note for four beats, breathe, then sing it again. Keep the tone even and the shoulders down.',
    why: 'A long, quiet note shows how steady the breath is before any interval asks for more.',
    cue: "Sing on 'la' — the L marks each note",
    technique: 'Breathe low and slowly. Stop the sound when the breath runs out rather than pushing it.',
    bpm: 60,
    unscored: true,
    cues: [
      { offset: 0, beat: 0, dur: 4 },
      { offset: 0, beat: 5, dur: 4 },
    ],
  },
  {
    id: 'vocal-hold:long',
    stage: 1,
    title: 'Long holds on the centre note',
    goal: 'Hold the centre note for four beats at a time, four times. Let each note fill its length evenly.',
    why: 'Pitch that stays still is the foundation every interval and phrase is built on.',
    cue: "Sing on 'la' — the L marks each note",
    technique: 'Aim for one steady stream of air. If the pitch drifts, sing softer and listen for the centre.',
    bpm: 60,
    cues: [
      { offset: 0, beat: 0, dur: 4 },
      { offset: 0, beat: 4, dur: 4 },
      { offset: 0, beat: 8, dur: 4 },
      { offset: 0, beat: 12, dur: 4 },
    ],
  },
  {
    id: 'vocal-hold:breath',
    stage: 1,
    title: 'Two-note breath and release',
    goal: 'Sing the centre note, breathe, then sing the fifth above it. Let the second note start on a fresh breath.',
    why: 'A breath between two notes keeps the second one from being pushed out of tune.',
    cue: "Sing on 'la' — breathe in the gap, then take the fifth",
    technique: 'Plan the breath in the gap. Keep the throat open as the pitch rises.',
    bpm: 66,
    cues: [
      { offset: 0, beat: 0, dur: 3.5 },
      { offset: 7, beat: 4, dur: 4 },
    ],
  },
  {
    id: 'vocal-hold:pulse',
    stage: 1,
    title: 'Steady pulse on the root and fifth',
    goal: 'Alternate the centre note and the fifth above it, one note per beat, keeping every note the same length.',
    why: 'Moving between two stable pitches teaches the voice to arrive without sliding.',
    cue: "Sing on 'la' — let the beat keep every note even",
    technique: 'Let the beat do the work. Do not lean on either note.',
    bpm: GOAL_BPM,
    cues: line([0, 7, 0, 7, 0, 7, 0, 7], 1, 0.75),
  },
  {
    id: 'vocal-interval:thirds',
    stage: 2,
    title: 'Major and minor 2nds and 3rds',
    goal: 'From the centre note, touch the note above, return, then try the next one. Hear each gap before singing it.',
    why: 'Seconds and thirds are the smallest intervals and the ones most often sung a little wide or narrow.',
    cue: "Sing in movable do (do–re–mi) — or switch to 'la' above",
    technique: 'Keep the centre note as home. Return to it after each interval so the starting pitch stays honest.',
    bpm: GOAL_BPM,
    cues: line([0, 1, 0, 2, 0, 3, 0, 4], 1, 0.75),
  },
  {
    id: 'vocal-interval:fifths',
    stage: 2,
    title: 'Fourths and fifths',
    goal: 'Sing the fourth, return to the centre, then sing the fifth and return. Keep both leaps clean and unforced.',
    why: 'Fourths and fifths are wide enough to show whether a leap is placed or slid into.',
    cue: 'Sing in movable do — think the leap before you sing',
    technique: 'Think the interval before you sing it. The breath should start before the leap, not during it.',
    bpm: GOAL_BPM,
    cues: line([0, 5, 0, 7, 0, 5, 0, 7], 1, 0.75),
  },
  {
    id: 'vocal-interval:octave',
    stage: 2,
    title: 'Octave leap and return',
    goal: 'Sing the centre note, leap to the octave above, then come home. Keep the tone light at the top.',
    why: 'An octave is the widest interval this course asks for and the one most likely to pull the voice sharp.',
    cue: 'Sing in movable do — keep the top octave light',
    technique: 'Do not shout the top note. If it feels high, let the whole exercise sit a step lower.',
    bpm: GOAL_BPM,
    cues: [
      { offset: 0, beat: 0, dur: 1.5 },
      { offset: 12, beat: 2, dur: 1.5 },
      { offset: 0, beat: 4, dur: 2 },
    ],
  },
  {
    id: 'vocal-scale:five',
    stage: 3,
    title: 'Five-note major scale',
    goal: 'Sing up and down the first five notes of the major scale, one note at a time, without stopping.',
    why: 'Five notes are enough to hear the scale shape and short enough to keep every step even.',
    cue: 'Sing in movable do — do to sol and back, evenly',
    technique: 'Keep the vowel the same on every note. Listen for the top note being as relaxed as the bottom.',
    bpm: GOAL_BPM,
    cues: line([0, 2, 4, 5, 7, 5, 4, 2, 0], 1, 0.75),
  },
  {
    id: 'vocal-scale:full',
    stage: 3,
    title: 'Full major and minor scale',
    goal: 'Sing a full major scale up and down, then a natural minor scale, one note per beat.',
    why: 'The full scale is the map of the key: every interval in the music is a step or a skip on it.',
    cue: 'Sing in movable do — hear the key all the way up',
    technique: 'Keep the breath moving through the top of the scale. Do not speed up on the way down.',
    bpm: 66,
    cues: line(
      [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0, 0, 2, 3, 5, 7, 8, 10, 12, 10, 8, 7, 5, 3, 2, 0],
      1,
      0.6,
    ),
  },
  {
    id: 'vocal-arpeggio:triads',
    stage: 3,
    title: 'Major and minor triad arpeggios',
    goal: 'Sing a major triad up to the octave and back, pause, then sing a minor triad the same way.',
    why: 'A triad is the shape of a chord heard one note at a time; singing it trains the ear for harmony.',
    cue: 'Sing in movable do — hear the chord before you start',
    technique: 'Hear the chord in your head first. Keep the leap to the octave as light as the other notes.',
    bpm: 66,
    cues: [...line([0, 4, 7, 12, 7, 4, 0], 1, 0.75), ...line([0, 3, 7, 12, 7, 3, 0], 1, 0.75, 8)],
  },
  {
    id: 'vocal-ear:call',
    stage: 4,
    title: 'Four-note call and response',
    goal: 'Listen once, then sing the four-note call back without the target notes showing during your take.',
    why: 'Matching a short phrase by ear joins pitch and memory, which is what singing a song asks for.',
    cue: 'Sing in movable do — listen first, then answer the call',
    technique: 'Sing the shape back to yourself silently before the count-in. Start on the first note you heard.',
    bpm: 66,
    byEar: true,
    cues: line([0, 4, 2, 0], 1, 1),
  },
  {
    id: 'vocal-ear:interval',
    stage: 4,
    title: 'Interval ear matching',
    goal: 'Hear each interval, then sing it back: the fifth, the centre note, the fourth and the minor third.',
    why: 'Intervals are the pieces a melody is made from; recognising them by ear makes learning a song faster.',
    cue: 'Sing in movable do — name each interval before singing',
    technique: 'Name the interval to yourself before singing. If it is not clear, listen again before starting.',
    bpm: 66,
    byEar: true,
    cues: [
      { offset: 0, beat: 0, dur: 1 },
      { offset: 7, beat: 2, dur: 1 },
      { offset: 0, beat: 4, dur: 1 },
      { offset: 5, beat: 6, dur: 1 },
    ],
  },
];

const lowOf = (range: VoiceRange) => Math.min(range.lowMidi, range.highMidi);
const highOf = (range: VoiceRange) => Math.max(range.lowMidi, range.highMidi);

/** The singer's comfortable centre note, always inside their own range. */
export function vocalCentre(range: VoiceRange): number {
  const low = lowOf(range),
    high = highOf(range);
  return Math.max(low, Math.min(high, Math.round((low + high) / 2)));
}

/**
 * Places a lesson's cues around the centre note, then moves the whole line by the smallest shift that fits the
 * singer's range. Every returned pitch is inside the range. The shift is recorded so the lane can say how far the
 * exercise moved.
 */
function fittedCues(
  lesson: VocalLesson,
  range: VoiceRange,
): { cues: (VocalCue & { midi: number })[]; semitones: number } {
  const low = lowOf(range),
    high = highOf(range),
    centre = vocalCentre(range),
    raw = lesson.cues.map((cue) => ({ ...cue, midi: centre + cue.offset })),
    semitones = transposeSemitones(
      raw.map((cue) => cue.midi),
      { lowMidi: low, highMidi: high },
    );
  return {
    cues: raw.map((cue) => ({ ...cue, midi: Math.max(low, Math.min(high, cue.midi + semitones)) })),
    semitones,
  };
}

function vocalUnit(lesson: VocalLesson): Unit {
  return {
    id: lesson.id,
    kind: lesson.unscored ? 'warmup' : 'vocal-foundations',
    stage: lesson.stage,
    title: lesson.title,
    goal: lesson.goal,
    why: lesson.why,
    bars: [],
    hands: [HAND],
    requires: [],
    rungs: LADDER,
    certify: lesson.unscored ? [] : [0.8, 1],
    goalBpm: lesson.bpm,
    technique: lesson.technique,
    cue: lesson.cue,
    lessonId: lesson.id,
    ...(lesson.byEar ? { byEar: true } : {}),
    ...(lesson.unscored ? { unscored: true } : {}),
  };
}

/** The full vocal course, in teaching order. */
export function buildVocalFoundationsCurriculum(): Curriculum {
  return {
    title: VOCAL_FOUNDATIONS_TITLE,
    key: 'your voice',
    goalBpm: GOAL_BPM,
    units: LESSONS.map(vocalUnit),
    summary: [
      `${LESSONS.length} short lessons in ${VOCAL_STAGES.length} stages`,
      'Every lesson sits around your comfortable centre note and is moved into your own range.',
      'Warming up is never scored. An unclear take never counts either way.',
    ],
  };
}

/**
 * The take a Vocal Foundations step asks for: its target notes, moved into the singer's range. Warm-up steps keep
 * their pitches so the guide and demonstration still work; the `unscored` flag on the unit is what keeps them off the
 * ladder.
 */
export function vocalFoundationsExercise(unit: Unit, range: VoiceRange): Exercise {
  const id = unit.lessonId ?? unit.id,
    lesson = LESSONS.find((candidate) => candidate.id === id);
  if (!lesson) throw new Error(`Unknown Vocal Foundations lesson: ${id}`);
  const { cues, semitones } = fittedCues(lesson, range),
    notes: (XNote & { beat: number })[] = cues.map((cue) => ({
      beat: cue.beat,
      midi: cue.midi,
      hand: HAND,
      dur: cue.dur,
    })),
    beats = Math.max(1, ...cues.map((cue) => cue.beat + cue.dur)),
    bars = Array.from({ length: Math.max(1, Math.ceil(beats / BEATS_PER_BAR)) }, (_, bar) => ({
      beat: bar * BEATS_PER_BAR,
      number: bar + 1,
    }));
  return {
    id: unit.id,
    title: unit.title,
    instrument: 'voice',
    beatsPerBar: BEATS_PER_BAR,
    beats,
    keySig: 0,
    events: toEvents(notes, 'pitch'),
    bars,
    chords: [],
    lessonId: lesson.id,
    ...(semitones ? { transposedSemitones: semitones } : {}),
    ...(lesson.byEar ? { byEar: true } : {}),
  };
}
