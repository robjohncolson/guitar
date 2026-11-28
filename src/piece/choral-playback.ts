import { choralParts, shiftPart, type ChoralPart, type OctaveShift } from './choral';
import type { PiecePlan, Sound } from './plan';
import type { Score } from './score';
import type { PieceVoice } from './voice';

/**
 * The choral stack: every part of a `kind: choral` piece sounds together on one beat grid. A part the learner has
 * sung switches to the choir timbre; every other part, and any part the learner's range cannot reach, keeps the
 * guitar so the harmony is always complete. Pure planning here; nothing listens, grades or saves.
 */
export interface ChoralSetting {
  /** Voice names the learner has completed: these parts sing on the choir timbre. */
  sung?: readonly string[];
  /** Per-part octave shift; anything else is as written. */
  shifts?: Readonly<Record<string, OctaveShift>>;
  /** Parts no octave shift can bring into the learner's range: these stay on the guitar even when marked sung. */
  unreachable?: readonly string[];
}

export interface ChoralStackPart extends ChoralPart {
  /** How far this part is moved from the page: -12, 0 or +12. */
  octaveShift: OctaveShift;
  /** A sung part sings; an unsung or unreachable one is played on the guitar. */
  timbre: 'choir' | 'guitar';
}

export interface ChoralPlanOptions {
  /** Bars of count-in clicks before the stack: one by default, the same beat grid as an ordinary take. */
  countInBars?: number;
  /** The level shared by every part, so no line drowns another. */
  level?: number;
}

const wholeOctave = (value: OctaveShift | undefined): OctaveShift => (value === 12 || value === -12 ? value : 0);

/** The timbre one part plays on: choir when it has been sung and can be reached, guitar otherwise. */
export function choralTimbre(voice: string, setting: ChoralSetting = {}): 'choir' | 'guitar' {
  return setting.sung?.includes(voice) && !setting.unreachable?.includes(voice) ? 'choir' : 'guitar';
}

/**
 * Every part with its timbre and octave shift applied. Beats, lengths, bars and ticks are untouched, so all parts
 * stay on one grid; the returned parts are new objects and the input is never changed.
 */
export function choralStack(parts: readonly ChoralPart[], setting: ChoralSetting = {}): ChoralStackPart[] {
  return parts.map((part) => {
    const octaveShift = wholeOctave(setting.shifts?.[part.voice]),
      shifted = shiftPart(part, octaveShift);
    return { ...shifted, octaveShift, timbre: choralTimbre(part.voice, setting) };
  });
}

/**
 * A demonstration plan for the whole stack, on the same grid as `planExercise`: a count-in bar of clicks, then every
 * part's notes at its beat from the start of the performance order. A completed part sounds on the choir timbre at
 * its saved octave shift; the rest sound on the guitar. Nothing is recorded or scored, and no lyrics are involved.
 */
export function choralStackPlan(
  score: Score,
  setting: ChoralSetting = {},
  bpm = score.tempo.bpm,
  now = 0,
  options: ChoralPlanOptions = {},
): PiecePlan {
  const parts = choralStack(choralParts(score), setting),
    first = score.bars[score.playOrder[0]],
    beatsPerBar = first ? first.ticks / score.ppq : 4,
    beats = score.playOrder.reduce((sum, index) => sum + (score.bars[index]?.ticks ?? 0) / score.ppq, 0),
    period = 60 / bpm,
    start = now + 0.4,
    countInBars = Math.max(0, Math.floor(options.countInBars ?? 1)),
    countInBeats = Math.round(countInBars * beatsPerBar),
    playAt = start + countInBeats * period,
    end = playAt + beats * period,
    level = options.level ?? 0.55,
    sounds: Sound[] = [];
  for (let i = 0; i < countInBeats; i++)
    sounds.push({
      at: start + i * period,
      kind: 'click',
      length: 0.01,
      accent: Math.abs(i % beatsPerBar) < 1e-9,
    });
  for (const part of parts)
    for (const note of part.notes)
      sounds.push({
        at: playAt + note.beat * period,
        kind: 'note',
        midi: note.midi,
        length: Math.min(6, Math.max(0.12, note.dur * period)),
        level,
        timbre: part.timbre,
      });
  return {
    kind: 'demo',
    start,
    playAt,
    end,
    finish: end + 1.2,
    period,
    support: 0,
    beatsPerBar,
    sounds: sounds.sort((a, b) => a.at - b.at),
  };
}

/** Sound a prepared stack plan now, through the given voice (clicks included). */
export function playChoralStack(piece: Pick<PieceVoice, 'play' | 'click'>, plan: PiecePlan): void {
  for (const sound of plan.sounds) {
    if (sound.kind === 'click') {
      piece.click(sound.at, Boolean(sound.accent), sound.level ?? 1);
      continue;
    }
    if (sound.kind !== 'note' || sound.midi === undefined) continue;
    piece.play(sound.midi, sound.at, sound.length, sound.level ?? 0.7, sound.timbre ?? 'piano');
  }
}
