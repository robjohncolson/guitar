import type { Exercise } from './exercise';
import type { Unit } from './curriculum';
import { mod12, noteName } from './score';
import { VOCAL_FOUNDATIONS_ID } from './vocal-foundations';

/**
 * What is written under each vocal note. `la` is the neutral syllable, `solfege` is movable do, `notes` names the
 * pitch, and `lyrics` shows a user-supplied `W:` syllable. No lyrics of our own ship with the app.
 */
export type SyllableMode = 'la' | 'solfege' | 'notes' | 'lyrics';

const CHROMATIC = ['do', 'di', 're', 'me', 'mi', 'fa', 'fi', 'sol', 'le', 'la', 'te', 'ti'] as const;

/**
 * The syllable mode a step opens in. A user-imported piece with `W:` lyrics sings its own words; the built-in vocal
 * course moves to movable do for intervals, scales and ear work, and keeps a neutral `la` for pieces and warm-ups.
 */
export function defaultSyllableMode(
  courseId: string,
  unit: Pick<Unit, 'stage' | 'byEar' | 'unscored'>,
  hasLyrics: boolean,
): SyllableMode {
  if (hasLyrics) return 'lyrics';
  if (courseId !== VOCAL_FOUNDATIONS_ID) return 'la';
  if (unit.unscored) return 'la';
  if (unit.stage === 2 || unit.stage === 3) return 'solfege';
  if (unit.byEar || unit.stage === 4) return 'solfege';
  return 'la';
}

/** Movable-do chromatic syllables relative to the tonic: do, di, re, me, mi, fa, fi, sol, le, la, te, ti. */
export function solfegeFor(midi: number, tonicMidi: number): string {
  return CHROMATIC[mod12(midi - tonicMidi)]!;
}

/**
 * The tonic a take is sung against. A piece's key signature gives its home note, moved by any transpose; a Vocal
 * Foundations lesson already carries its own pitches, so its first note is home. A piece sung in voice mode keeps its
 * written key (`singingExercise` copies no lesson id), so it follows the same key-signature rule as any other piece.
 */
export function tonicForExercise(ex: Exercise): number {
  if (ex.instrument === 'voice' && ex.lessonId) return ex.events[0]?.notes[0]?.midi ?? 60;
  return mod12(ex.keySig * 7) + (ex.transposedSemitones ?? 0);
}

/** The syllable shown under one vocal note, in the chosen mode. */
export function syllableForNote(
  note: { midi: number; lyric?: string },
  mode: SyllableMode,
  tonicMidi: number,
  keySig: number,
): string {
  if (mode === 'solfege') return solfegeFor(note.midi, tonicMidi);
  if (mode === 'notes') return noteName(note.midi, keySig);
  if (mode === 'lyrics') return note.lyric ?? 'la';
  return 'la';
}
