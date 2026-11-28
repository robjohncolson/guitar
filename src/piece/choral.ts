import { performedBeat, type Score, type ScoreNote } from './score';
import type { MelodyNote } from './singing';
import { transposeSemitones, type VoiceRange } from './voice-range';

/**
 * Choral parts: one monophonic line per named voice of a `kind: choral` piece. Pure helpers only — nothing here
 * grades a take, touches the microphone or changes an ordinary piano or guitar piece.
 *
 * A choral part is moved only by whole octaves, so its shape and register stay as written. No lyrics are ever read
 * or carried here: choral mode sings la, solfège or note names, never words.
 */
export type OctaveShift = -12 | 0 | 12;

/** The only shifts a choral part may take. */
export const OCTAVE_SHIFTS: readonly OctaveShift[] = [-12, 0, 12];

export interface ChoralPart {
  /** The voice name from the piece's `voices:` header. */
  voice: string;
  /** One note per onset, in performance order, with no lyrics. */
  notes: MelodyNote[];
  /** The part's lowest sounding pitch, in MIDI. */
  lowMidi: number;
  /** The part's highest sounding pitch, in MIDI. */
  highMidi: number;
}

export interface ChoralSuggestion {
  voice: string;
  /** How far the suggested part is moved: an octave down, as written, or an octave up. */
  octaveShift: OctaveShift;
  /** The suggested part's range after the shift. */
  lowMidi: number;
  highMidi: number;
}

/** Whether this piece was written as a choral arrangement (`kind: choral`). */
export function isChoral(score: Score): boolean {
  return score.meta.kind === 'choral';
}

/**
 * One named voice as a monophonic line, in the requested bars (by default the piece's performance order).
 * Only that voice's notes are read, so an inner or lower part is never collapsed into the top right-hand note.
 * A malformed part with a chord at one onset contributes its highest note there, so the line stays monophonic.
 * Any lyric on a score note is deliberately left behind.
 */
export function partMelody(score: Score, voice: string, bars: number[] = score.playOrder): MelodyNote[] {
  const melody: MelodyNote[] = [];
  let offset = 0;
  for (const index of bars) {
    const bar = score.bars[index];
    if (!bar) continue;
    const at = new Map<number, ScoreNote>();
    for (const note of score.notes) {
      if (note.bar !== index || note.voice !== voice) continue;
      const found = at.get(note.tick);
      if (!found || note.midi > found.midi) at.set(note.tick, note);
    }
    for (const tick of [...at.keys()].sort((a, b) => a - b)) {
      const note = at.get(tick)!,
        start = performedBeat(bar, note.tick, score.ppq),
        end =
          note.tick + note.dur <= bar.ticks
            ? performedBeat(bar, note.tick + note.dur, score.ppq)
            : (note.tick + note.dur) / score.ppq;
      melody.push({
        bar: index,
        tick: note.tick,
        beat: offset + start,
        dur: Math.max(0.05, end - start),
        midi: note.midi,
      });
    }
    offset += bar.ticks / score.ppq;
  }
  for (const note of melody) note.dur = Math.min(note.dur, offset - note.beat);
  return melody;
}

/** The lowest and highest pitch of a part's notes, or undefined when it has none. */
export function partRange(notes: readonly MelodyNote[]): { lowMidi: number; highMidi: number } | undefined {
  if (!notes.length) return undefined;
  let lowMidi = notes[0].midi,
    highMidi = notes[0].midi;
  for (const note of notes) {
    if (note.midi < lowMidi) lowMidi = note.midi;
    if (note.midi > highMidi) highMidi = note.midi;
  }
  return { lowMidi, highMidi };
}

/** Every declared voice that has notes, in the order the piece declares its voices. Empty voices are left out. */
export function choralParts(score: Score, bars: number[] = score.playOrder): ChoralPart[] {
  const parts: ChoralPart[] = [];
  for (const def of score.voices) {
    const notes = partMelody(score, def.name, bars),
      range = partRange(notes);
    if (range) parts.push({ voice: def.name, notes, ...range });
  }
  return parts;
}

/**
 * Move one part by whole octaves. Beats, lengths, bars and ticks are untouched, so the rhythm and every other part
 * line up exactly as before; the reported pitch range moves with the notes. A zero shift returns the part unchanged.
 */
export function shiftPart(part: ChoralPart, octaveShift: OctaveShift): ChoralPart {
  if (!octaveShift) return part;
  const notes = part.notes.map((note) => ({ ...note, midi: note.midi + octaveShift }));
  return { ...part, notes, ...partRange(notes)! };
}

/**
 * The octave shift that puts a part inside a singer's range, or undefined when no octave shift fits. The part is left
 * as written when it already fits, and the smallest octave move wins otherwise.
 */
export function octaveShiftFor(part: Pick<ChoralPart, 'notes'>, target: VoiceRange): OctaveShift | undefined {
  if (!part.notes.length) return undefined;
  const low = Math.min(target.lowMidi, target.highMidi),
    high = Math.max(target.lowMidi, target.highMidi),
    shift = transposeSemitones(
      part.notes.map((note) => note.midi),
      { lowMidi: low, highMidi: high },
    );
  if (shift !== -12 && shift !== 0 && shift !== 12) return undefined;
  // transposeSemitones centres a part it cannot fit, and a centring shift can happen to be 0 or 12: check the fit.
  const range = partRange(part.notes)!;
  return range.lowMidi + shift >= low && range.highMidi + shift <= high ? shift : undefined;
}

/**
 * The lowest part that fits a singer's range, moving it by an octave when that is what makes it fit. Walking parts
 * from the lowest upward is the choral progression: start on the lowest part the learner can sing and work upward.
 * Returns undefined only when no part can be made to fit with an octave shift (or there are no parts at all).
 */
export function suggestStartingPart(parts: readonly ChoralPart[], target: VoiceRange): ChoralSuggestion | undefined {
  const low = Math.min(target.lowMidi, target.highMidi),
    high = Math.max(target.lowMidi, target.highMidi),
    fitting = { lowMidi: low, highMidi: high },
    sorted = parts.filter((part) => part.notes.length).sort((a, b) => a.lowMidi - b.lowMidi || a.highMidi - b.highMidi);
  for (const part of sorted) {
    const octaveShift = octaveShiftFor(part, fitting);
    if (octaveShift === undefined) continue;
    return {
      voice: part.voice,
      octaveShift,
      lowMidi: part.lowMidi + octaveShift,
      highMidi: part.highMidi + octaveShift,
    };
  }
  return undefined;
}
