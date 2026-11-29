import { CLEAN, dayOf, initialUnit, progressId, type PieceProgress, type UnitProgress } from './progress';
import { OCTAVE_SHIFTS, type ChoralPart, type OctaveShift } from './choral';
import { noteName } from './score';

/**
 * Choral progress: a sung part is an ordinary unit record in `piece.trainer.v1`, and a part's octave shift is an
 * optional device setting in `piece.input.v1`. Everything here is pure; the page saves the returned values itself, so
 * an unreadable save is never overwritten by these helpers.
 *
 * A part once sung is never removed by a weaker, uncomfortable or interrupted take: a take that does not finish the
 * part writes nothing at all. Only the learner's own reset (`clearPieceProgress`) takes a part away.
 */
const PART_PREFIX = 'choral:';
/** A saved octave shift per piece and voice, e.g. `frere-jacques|bas`. */
export type ChoralShifts = Record<string, OctaveShift>;
/** Bounds for the optional defaults in `piece.input.v1`; far more than any course holds. */
export const CHORAL_SHIFTS_MAX = 200;
export const CHORAL_KEY_MAX = 200;

/**
 * The ordinary unit id a sung choral part lives under, inside the piece's Singing record. The octave shift the part
 * was sung at is part of the id, so singing the same part an octave later adds a variant instead of moving or losing
 * the one already there.
 */
export function choralPartId(piece: string, voice: string, shift: OctaveShift = 0): string {
  return progressId(`${piece}#voice`, `${PART_PREFIX}${voice}@${shift}`);
}

/** True when this part is the voice of a choral piece's saved record (never an ordinary Singing step). */
export function isChoralPartUnit(unit: string): boolean {
  return unit.startsWith(PART_PREFIX);
}

/** Whether one part has been sung at exactly this octave shift. */
function partSungAt(progress: PieceProgress, piece: string, voice: string, shift: OctaveShift): boolean {
  const saved = progress.units[choralPartId(piece, voice, shift)];
  return Boolean(saved && saved.best >= 1 - 1e-9);
}

/** Whether a part has been sung and is kept in the learner's choir, at any octave shift. */
export function partSung(progress: PieceProgress, piece: string, voice: string): boolean {
  return OCTAVE_SHIFTS.some((shift) => partSungAt(progress, piece, voice, shift));
}

/** Every octave shift at which a part has been sung, from the octave down to the octave up. */
export function sungShifts(progress: PieceProgress, piece: string, voice: string): OctaveShift[] {
  return OCTAVE_SHIFTS.filter((shift) => partSungAt(progress, piece, voice, shift));
}

/** The declared parts that have been sung, in the order the piece declares them. */
export function sungVoices(progress: PieceProgress, piece: string, voices: readonly string[]): string[] {
  return voices.filter((voice) => partSung(progress, piece, voice));
}

/** "2 of 4 parts sung": a gain, never a remainder or a deficit. */
export function partsSungText(sung: number, total: number): string {
  return `${sung} of ${total} part${total === 1 ? '' : 's'} sung`;
}

export interface ChoralTake {
  piece: string;
  voice: string;
  now: number;
  result: { trusted: boolean; score: number };
  /** The learner's own comfortable answer, when the flow asks for one. Assumed true when omitted. */
  comfortable?: boolean;
  /** The octave shift the part was sung at. Written pitch when omitted. */
  shift?: OctaveShift;
}
export interface ChoralRecordResult {
  progress: PieceProgress;
  /** The part is sung after this take (including before it). */
  completed: boolean;
  /** This take is the one that first completed the part. */
  first: boolean;
  message: string;
}

/**
 * Record one answered take for one choral part at the octave shift it was sung at. A shift is sung only by a trusted
 * take at 80% or better with a comfortable answer; anything else changes nothing, so a weaker or interrupted take can
 * never undo a sung shift. Singing the same part again at another shift adds that variant and keeps every other one.
 * The saved record is an ordinary unit: best 1 and certified 1 mean "sung", and it is not put on review.
 */
export function recordPartSung(progress: PieceProgress, take: ChoralTake): ChoralRecordResult {
  const shift = take.shift ?? 0,
    id = choralPartId(take.piece, take.voice, shift);
  if (partSungAt(progress, take.piece, take.voice, shift))
    return { progress, completed: true, first: false, message: 'That part is already sung. It stays in your choir.' };
  if (!take.result.trusted)
    return {
      progress,
      completed: partSung(progress, take.piece, take.voice),
      first: false,
      message: 'Not scored, so nothing was recorded.',
    };
  if (take.result.score < CLEAN || take.comfortable === false)
    return {
      progress,
      completed: partSung(progress, take.piece, take.voice),
      first: false,
      message: 'The part is still open. A take at 80% or better, with a comfortable answer, adds it.',
    };
  const before = progress.units[id] ?? initialUnit(),
    day = dayOf(take.now),
    record: UnitProgress = {
      ...before,
      certified: [...new Set([...before.certified, 1])].sort((a, b) => a - b).slice(-10),
      days: before.days.includes(day) ? [...before.days] : [...before.days, day].slice(-10),
      best: 1,
      clean: Math.max(before.clean, 1) as 0 | 1 | 2,
      hard: 0,
      support: 0,
      rung: 0,
      attempts: before.attempts + 1,
      last: take.now,
      due: 0,
      interval: 0,
      // Completion is the saved result, not a review: a finished part is never shown as due or lost.
      learned: false,
    };
  return {
    progress: { ...progress, units: { ...progress.units, [id]: record } },
    completed: true,
    first: true,
    message: 'Part sung.',
  };
}

export const isOctaveShift = (value: unknown): value is OctaveShift =>
  typeof value === 'number' && (OCTAVE_SHIFTS as readonly number[]).includes(value);

/** A saved shift map, bounded and sanitised. Unknown shifts and unusable keys are left out; never throws. */
export function parseChoralShifts(value: unknown): ChoralShifts {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {},
    shifts: ChoralShifts = {};
  for (const [key, shift] of Object.entries(raw).slice(0, CHORAL_SHIFTS_MAX)) {
    if (key.length > CHORAL_KEY_MAX || !isOctaveShift(shift)) continue;
    shifts[key] = shift;
  }
  return shifts;
}

export const choralShiftKey = (piece: string, voice: string): string => `${piece}|${voice}`;

/** The saved shift for one part; the written pitch when the learner has not chosen another. */
export function savedShift(shifts: ChoralShifts, piece: string, voice: string): OctaveShift {
  const shift = shifts[choralShiftKey(piece, voice)];
  return isOctaveShift(shift) ? shift : 0;
}

/** One part's saved shift, set in a copy of the map; the input is never changed. */
export function withShift(shifts: ChoralShifts, piece: string, voice: string, shift: OctaveShift): ChoralShifts {
  return { ...shifts, [choralShiftKey(piece, voice)]: shift };
}

/**
 * The optional choral defaults in a `piece.input.v1` record: `{ choral: { shifts: { ... } } }`. A missing or
 * malformed block means every part is at written pitch.
 */
export function choralShiftsFromInput(input: unknown): ChoralShifts {
  const record =
    input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : undefined;
  const choral =
    record?.choral && typeof record.choral === 'object' && !Array.isArray(record.choral)
      ? (record.choral as Record<string, unknown>)
      : undefined;
  return parseChoralShifts(choral?.shifts);
}

/** A copy of a `piece.input.v1` record with one part's shift saved, leaving every other preference untouched. */
export function withChoralShift(
  input: Record<string, unknown>,
  piece: string,
  voice: string,
  shift: OctaveShift,
): Record<string, unknown> {
  const choral =
    input.choral && typeof input.choral === 'object' && !Array.isArray(input.choral)
      ? (input.choral as Record<string, unknown>)
      : {};
  return {
    ...input,
    choral: { ...choral, shifts: withShift(choralShiftsFromInput(input), piece, voice, shift) },
  };
}

export interface ChoralPartSet {
  piece: string;
  parts: readonly ChoralPart[];
}
export interface SungRange {
  lowMidi: number;
  highMidi: number;
}

/**
 * The lowest and highest pitch the learner has actually sung in completed parts, counting every part variant at the
 * octave shift it was sung at. Changing a part's saved shift therefore never shrinks the range, and only sung shifts
 * count, so the range moves upward as parts are added and never shrinks on a weaker take. Undefined when nothing has
 * been sung yet.
 */
export function sungRange(progress: PieceProgress, sets: readonly ChoralPartSet[]): SungRange | undefined {
  let lowMidi: number | undefined, highMidi: number | undefined;
  for (const set of sets)
    for (const part of set.parts)
      for (const shift of sungShifts(progress, set.piece, part.voice)) {
        const low = part.lowMidi + shift,
          high = part.highMidi + shift;
        lowMidi = lowMidi === undefined ? low : Math.min(lowMidi, low);
        highMidi = highMidi === undefined ? high : Math.max(highMidi, high);
      }
  return lowMidi === undefined || highMidi === undefined ? undefined : { lowMidi, highMidi };
}

export interface ChoralRangeGain extends SungRange {
  /** Parts sung, one per declared part: a part sung at two octaves still counts once. */
  sung: number;
  /** Every declared part across the registered pieces. */
  total: number;
  /** The registered pieces those parts belong to. */
  pieces: number;
}

/**
 * The whole Choir's gain: the range actually sung across every registered piece, plus how many parts that is out of
 * how many the pieces declare. Undefined until a part has been sung, when there is no range to show. A part counts
 * once however many octave variants were sung, and the range follows `sungRange`, so the readout only grows.
 */
export function totalPartsSung(progress: PieceProgress, sets: readonly ChoralPartSet[]): ChoralRangeGain | undefined {
  const range = sungRange(progress, sets);
  if (!range) return undefined;
  let sung = 0,
    total = 0;
  for (const set of sets) {
    total += set.parts.length;
    sung += set.parts.filter((part) => partSung(progress, set.piece, part.voice)).length;
  }
  return { ...range, sung, total, pieces: sets.length };
}

/**
 * One calm, factual line for the whole range gained, e.g. "Your range so far: G2 to D5 · 7 of 31 parts sung across
 * 10 pieces". Gains only: nothing is left, remaining or missed. Empty while no part has been sung.
 */
export function yourRangeText(gain: ChoralRangeGain | undefined): string {
  if (!gain) return '';
  return `Your range so far: ${noteName(gain.lowMidi)} to ${noteName(gain.highMidi)} · ${partsSungText(gain.sung, gain.total)} across ${gain.pieces} piece${gain.pieces === 1 ? '' : 's'}`;
}
