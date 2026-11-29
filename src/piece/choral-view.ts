import type { ChoralSetting } from './choral-playback';
import {
  choralParts,
  isChoral,
  octaveShiftFor,
  OCTAVE_SHIFTS,
  shiftPart,
  suggestStartingPart,
  type ChoralPart,
  type ChoralSuggestion,
  type OctaveShift,
} from './choral';
import { savedShift, type ChoralShifts } from './choral-progress';
import { CHOIR_PACKS, type Unit } from './curriculum';
import { toEvents, type Exercise, type XNote } from './exercise';
import { compile } from './notation';
import { noteName, type Score } from './score';
import type { MelodyNote } from './singing';
import type { VoiceRange } from './voice-range';

/**
 * The Choir section under Singing: the choral packs offered there, the parts of one pack as practice steps, the take
 * one part asks for, and the small pieces of HTML the page paints. Everything here is pure; the page owns the
 * microphone, the saves and the audio.
 *
 * Choral packs are kept out of the piano and guitar piece picker (isChoralText) and reached only through this section.
 * A part is sung from its own named voice, at the learner's chosen octave shift, never from melodyFromScore: that would
 * collapse an inner or lower voice into the top note. No lyrics are read or shown; syllables are la, solfège or names.
 */
export interface ChoirPackRef {
  id: string;
  text: string;
}
export interface ChoirEntry {
  id: string;
  title: string;
  composer: string;
  parts: number;
  /** Index into `CHOIR_TIERS`: rounds first, then hymns and chorales. */
  tier: number;
  score: Score;
}

const choralCache = new Map<string, boolean>();
/** Whether a piece text is a `kind: choral` pack, read once per text. Never throws. */
export function isChoralText(text: string): boolean {
  const hit = choralCache.get(text);
  if (hit !== undefined) return hit;
  const value = compile(text).score?.meta.kind === 'choral';
  if (choralCache.size >= 64) choralCache.delete(choralCache.keys().next().value!);
  choralCache.set(text, value);
  return value;
}

/**
 * The packs the Choir section offers, in `CHOIR_PACKS` order (the teaching order). A registered pack that is missing
 * or no longer compiles as choral is left out; nothing is invented and no other pack is pulled in.
 */
export function choirEntries(packs: readonly ChoirPackRef[]): ChoirEntry[] {
  const byId = new Map(packs.map((pack) => [pack.id, pack])),
    entries: ChoirEntry[] = [];
  for (const ref of CHOIR_PACKS) {
    const pack = byId.get(ref.id);
    if (!pack) continue;
    const score = compile(pack.text).score;
    if (!score || !isChoral(score)) continue;
    entries.push({
      id: pack.id,
      title: score.meta.title,
      composer: score.meta.composer,
      parts: choralParts(score).length,
      tier: ref.tier,
      score,
    });
  }
  return entries;
}

/** The practice step one named part opens: `choral:<voice>`. */
export const choralUnitId = (voice: string): string => `choral:${voice}`;
export const choralVoiceOf = (id: string | undefined): string | undefined =>
  id && id.startsWith('choral:') ? id.slice('choral:'.length) : undefined;
export const CHOIR_STACK_ID = 'choir-stack';

const NAMED_VOICES: Record<string, string> = { sop: 'Soprano', alt: 'Alto', ten: 'Tenor', bas: 'Bass' };
/** A part's plain name: Part 1, Part 2 … for p1/p2, or Soprano, Alto, Tenor, Bass for the usual SATB names. */
export function partTitle(index: number, voice: string): string {
  const named = NAMED_VOICES[voice.toLowerCase()];
  if (named) return named;
  const numbered = /^p(\d+)$/i.exec(voice);
  return numbered ? `Part ${Number(numbered[1])}` : `Part ${index + 1}`;
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A pitch span in the piece's spelling, e.g. `G3–A4`. */
export const choralRangeText = (lowMidi: number, highMidi: number, key = 0): string =>
  `${noteName(Math.min(lowMidi, highMidi), key)}–${noteName(Math.max(lowMidi, highMidi), key)}`;
export const octaveShiftText = (shift: OctaveShift): string =>
  shift === -12 ? 'an octave down' : shift === 12 ? 'an octave up' : 'as written';

/** Parts from the lowest upward: the choral progression starts at the lowest part that fits and works up. */
export function lowToHighParts(parts: readonly ChoralPart[]): ChoralPart[] {
  return parts
    .filter((part) => part.notes.length)
    .slice()
    .sort((a, b) => a.lowMidi - b.lowMidi || a.highMidi - b.highMidi || a.voice.localeCompare(b.voice));
}

/**
 * The next part to offer: the lowest part that fits and is not yet sung, walking upward from the suggested starting
 * part; once every fitting part is sung, the first other part still open. Undefined when every part is sung.
 */
export function suggestNextPart(
  parts: readonly ChoralPart[],
  sung: readonly string[],
  range: VoiceRange,
): ChoralSuggestion | undefined {
  const ordered = lowToHighParts(parts),
    start = suggestStartingPart(parts, range),
    from = start
      ? Math.max(
          0,
          ordered.findIndex((part) => part.voice === start.voice),
        )
      : 0,
    open = [...ordered.slice(from), ...ordered.slice(0, from)].find((part) => !sung.includes(part.voice));
  if (!open) return undefined;
  const octaveShift = octaveShiftFor(open, range) ?? 0;
  return {
    voice: open.voice,
    octaveShift,
    lowMidi: open.lowMidi + octaveShift,
    highMidi: open.highMidi + octaveShift,
  };
}

/**
 * One choral pack as a Singing course: a listen step for the whole stack, then one step per part, from the lowest
 * upward. The tempo rung is the piece's own, so a part is sung at the written speed and there is no ladder to climb:
 * a part is simply sung or still open.
 */
export function choralUnits(score: Score, goalBpm = score.tempo.bpm): Unit[] {
  const parts = lowToHighParts(choralParts(score)),
    listen: Unit = {
      id: CHOIR_STACK_ID,
      kind: 'listen',
      stage: 0,
      title: 'Hear the stack',
      goal: 'Listen to every part together. A sung part sings on the choir; the parts still open keep the guitar.',
      why: `${score.meta.title}${score.meta.composer ? ` · ${score.meta.composer}` : ''}. One voice per part, on one beat.`,
      bars: score.playOrder,
      hands: ['R'],
      requires: [],
      rungs: [1],
      certify: [],
      goalBpm,
    },
    units: Unit[] = [listen];
  parts.forEach((part, index) =>
    units.push({
      id: choralUnitId(part.voice),
      kind: 'hand',
      stage: 1,
      title: partTitle(index, part.voice),
      goal: `Sing this part from the first bar to the last, in tune and in time, on la, solfège or note names.`,
      why: `${choralRangeText(part.lowMidi, part.highMidi, score.key)} at written pitch. The other parts stay audible while you learn this one.`,
      bars: score.playOrder,
      hands: ['R'],
      requires: [],
      rungs: [1],
      certify: [],
      goalBpm,
    }),
  );
  return units;
}

const melodyClock = (score: Score): { marks: Exercise['bars']; beats: number; keySig: number; beatsPerBar: number } => {
  const marks: Exercise['bars'] = [];
  let offset = 0;
  for (const index of score.playOrder) {
    const bar = score.bars[index];
    if (!bar) continue;
    marks.push({ beat: offset, number: bar.number });
    offset += bar.ticks / score.ppq;
  }
  const first = score.bars[score.playOrder[0]];
  return {
    marks,
    beats: Math.max(1e-6, offset),
    keySig: first.key,
    beatsPerBar: first.ticks / score.ppq,
  };
};

const voiceNotes = (notes: readonly MelodyNote[]): (XNote & { beat: number })[] =>
  notes.map((note) => ({ beat: note.beat, midi: note.midi, hand: 'R' as const, dur: note.dur }));

/** One part's take at the chosen octave shift: its own notes, its rhythm unchanged, never a lyric. */
export function choralExercise(score: Score, unit: Unit, shift: OctaveShift = 0): Exercise {
  const voice = choralVoiceOf(unit.id),
    part = choralParts(score).find((candidate) => candidate.voice === voice),
    shifted = part ? shiftPart(part, shift) : undefined,
    clock = melodyClock(score);
  return {
    id: unit.id,
    title: unit.title,
    instrument: 'voice',
    beatsPerBar: clock.beatsPerBar,
    beats: clock.beats,
    keySig: clock.keySig,
    events: shifted ? toEvents(voiceNotes(shifted.notes), 'pitch') : [],
    bars: clock.marks,
    chords: [],
    ...(shift ? { transposedSemitones: shift } : {}),
  };
}

/** The whole stack as a read-only lane: every part's notes together. It is never graded. */
export function choralStackExercise(score: Score): Exercise {
  const clock = melodyClock(score),
    notes = choralParts(score).flatMap((part) => voiceNotes(part.notes));
  return {
    id: CHOIR_STACK_ID,
    title: 'Hear the stack',
    instrument: 'voice',
    beatsPerBar: clock.beatsPerBar,
    beats: clock.beats,
    keySig: clock.keySig,
    events: toEvents(notes, 'none'),
    bars: clock.marks,
    chords: [],
  };
}

export interface ChoirPartView {
  parts: readonly ChoralPart[];
  /** Voice names already sung, at any octave. */
  sung: readonly string[];
  /** Saved per-part octave shifts from `piece.input.v1`. */
  shifts: ChoralShifts;
  piece: string;
  selected: string;
  /** The part offered next, if any. */
  suggested?: string;
  range: VoiceRange;
  /** The piece's key signature, for spelling ranges. */
  key?: number;
}

/** The part list: one button per part, lowest first, marking the sung ones and the next part to offer. */
export function choirPartsHtml(view: ChoirPartView): string {
  return lowToHighParts(view.parts)
    .map((part, index) => {
      const shift = savedShift(view.shifts, view.piece, part.voice),
        sung = view.sung.includes(part.voice),
        next = view.suggested === part.voice && !sung;
      return `<button type="button" class="choir-part${sung ? ' sung' : ''}${next ? ' next' : ''}" data-part="${escape(part.voice)}" aria-pressed="${part.voice === view.selected}"><span class="choir-part-name">${escape(partTitle(index, part.voice))}</span><span class="choir-part-range">${escape(choralRangeText(part.lowMidi + shift, part.highMidi + shift, view.key))}</span><span class="choir-part-status">${sung ? `sung · ${escape(octaveShiftText(shift))}` : next ? 'next part' : 'open'}</span></button>`;
    })
    .join('');
}

/** The octave menu for one part, each choice showing the range it would sound. */
export function choirShiftOptions(part: ChoralPart, shift: OctaveShift, key = 0): string {
  return OCTAVE_SHIFTS.map(
    (value) =>
      `<option value="${value}"${value === shift ? ' selected' : ''}>${escape(octaveShiftText(value))} · ${escape(choralRangeText(part.lowMidi + value, part.highMidi + value, key))}</option>`,
  ).join('');
}

/** The Choir section of the Singing course list: the registered choral packs, grouped by tier. */
export function choirListHtml(entries: readonly ChoirEntry[], currentId: string, tiers: readonly string[]): string {
  if (!entries.length) return '';
  const groups = tiers
    .map((name, tier) => {
      const members = entries.filter((entry) => entry.tier === tier);
      if (!members.length) return '';
      return `<div class="course-stage">Choir · ${escape(name)}</div>${members
        .map(
          (entry) =>
            `<button type="button" class="course-lesson choir-piece" data-choir="${escape(entry.id)}" aria-current="${entry.id === currentId}"><span>${escape(entry.title)}</span><span>${entry.parts} part${entry.parts === 1 ? '' : 's'} · ${escape(entry.composer)}</span></button>`,
        )
        .join('')}`;
    })
    .join('');
  return groups ? `<div class="choir-list" aria-label="Choir">${groups}</div>` : '';
}

/**
 * The song menu on the Choir stage: every offered pack, grouped by tier, with the open one marked. Every song is
 * selectable and none is ever disabled; choosing one only loads that pack.
 */
export function choirSongOptionsHtml(
  entries: readonly ChoirEntry[],
  currentId: string,
  tiers: readonly string[],
): string {
  return tiers
    .map((name, tier) => {
      const members = entries.filter((entry) => entry.tier === tier);
      if (!members.length) return '';
      return `<optgroup label="${escape(name)}">${members
        .map(
          (entry) =>
            `<option value="${escape(entry.id)}"${entry.id === currentId ? ' selected' : ''}>${escape(entry.title)} (${entry.parts} part${entry.parts === 1 ? '' : 's'})</option>`,
        )
        .join('')}</optgroup>`;
    })
    .join('');
}

/** The stack setting for the Hear stack button: sung parts on the choir, everything else on the guitar. */
export function choirSetting(
  view: Pick<ChoirPartView, 'parts' | 'sung' | 'shifts' | 'piece' | 'range'>,
): ChoralSetting {
  const shifts: Record<string, OctaveShift> = {};
  for (const part of view.parts) shifts[part.voice] = savedShift(view.shifts, view.piece, part.voice);
  return {
    sung: view.sung,
    shifts,
    // A part the learner has actually sung has proven reachable, so it always sings; only open parts the range
    // cannot reach stay on the guitar.
    unreachable: view.parts
      .filter((part) => !view.sung.includes(part.voice) && octaveShiftFor(part, view.range) === undefined)
      .map((part) => part.voice),
  };
}
