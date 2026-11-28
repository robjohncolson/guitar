import type { Exercise } from './exercise';

/**
 * Voice range presets, vocal pitch tolerance and transposition for Singing. Pure and singing-only: nothing here
 * changes the frozen piano or guitar listening thresholds, and none of it grades a take by itself.
 */
export type VoicePreset = 'bass' | 'baritone' | 'tenor' | 'alto' | 'mezzo' | 'soprano' | 'custom';
export interface VoiceRange {
  lowMidi: number;
  highMidi: number;
}
export interface VoiceSettings extends VoiceRange {
  preset: VoicePreset;
  /** How far from the target note still counts as in tune, in cents. Singing only. */
  toleranceCents: number;
}

/** A comfortable written range for each preset (`custom` has no fixed range, so it is null). */
export const VOICE_PRESETS: Record<VoicePreset, VoiceRange | null> = {
  bass: { lowMidi: 40, highMidi: 64 }, // E2–E4
  baritone: { lowMidi: 45, highMidi: 65 }, // A2–F4
  tenor: { lowMidi: 48, highMidi: 69 }, // C3–A4
  alto: { lowMidi: 53, highMidi: 74 }, // F3–D5
  mezzo: { lowMidi: 57, highMidi: 77 }, // A3–F5
  soprano: { lowMidi: 60, highMidi: 81 }, // C4–A5
  custom: null,
};
export const VOICE_PRESET_IDS: readonly VoicePreset[] = [
  'bass',
  'baritone',
  'tenor',
  'alto',
  'mezzo',
  'soprano',
  'custom',
];
/** Vocal tolerances in cents. Kept apart from the piano and guitar LENIENCY and listening windows. */
export const VOICE_TOLERANCES = {
  relaxed: 50,
  standard: 35,
  strict: 20,
} as const;
export type VoiceTolerance = keyof typeof VOICE_TOLERANCES;
/** A middle-of-the-road singer until the learner chooses otherwise. */
export const DEFAULT_VOICE: VoiceSettings = {
  preset: 'baritone',
  lowMidi: 45,
  highMidi: 65,
  toleranceCents: VOICE_TOLERANCES.standard,
};
export const defaultVoiceSettings = (): VoiceSettings => ({ ...DEFAULT_VOICE });

const midiValue = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(127, Math.round(value))) : fallback;
const isTolerance = (value: unknown): value is number =>
  typeof value === 'number' && Object.values(VOICE_TOLERANCES).some((cents) => cents === value);
const isPreset = (value: unknown): value is VoicePreset => VOICE_PRESET_IDS.includes(value as VoicePreset);

/**
 * Reads a saved voice setting into a known, bounded one. A named preset always uses that preset's range; a custom
 * range is clamped to MIDI 0–127 and its two ends are put in order. Unknown presets and tolerances fall back to the
 * standard defaults. Never throws.
 */
export function normalizeVoiceSettings(value: unknown): VoiceSettings {
  const record = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const preset = isPreset(record.preset) ? record.preset : DEFAULT_VOICE.preset;
  const toleranceCents = isTolerance(record.toleranceCents) ? record.toleranceCents : DEFAULT_VOICE.toleranceCents;
  if (preset !== 'custom') {
    const fixed = VOICE_PRESETS[preset]!;
    return { preset, lowMidi: fixed.lowMidi, highMidi: fixed.highMidi, toleranceCents };
  }
  let lowMidi = midiValue(record.lowMidi, DEFAULT_VOICE.lowMidi),
    highMidi = midiValue(record.highMidi, DEFAULT_VOICE.highMidi);
  if (lowMidi > highMidi) [lowMidi, highMidi] = [highMidi, lowMidi];
  return { preset, lowMidi, highMidi, toleranceCents };
}

/**
 * The smallest transposition that puts a melody into a singer's range. A melody that already fits is left alone, and
 * an octave shift is preferred when one fits, so a song keeps its register. Otherwise the melody is centred in the
 * range; when its span is wider than the range it is still centred, and the caller must say it cannot fully fit.
 */
export function transposeSemitones(midis: number[], range: VoiceRange): number {
  const notes = midis.filter((midi) => Number.isFinite(midi));
  if (!notes.length) return 0;
  const low = Math.min(range.lowMidi, range.highMidi),
    high = Math.max(range.lowMidi, range.highMidi),
    min = Math.min(...notes),
    max = Math.max(...notes);
  if (min >= low && max <= high) return 0;
  // An octave shift preserves the melody's shape and register; take the smallest one that fits both ends.
  if (max - min <= high - low) {
    let best: number | null = null;
    for (let octave = -10; octave <= 10; octave++) {
      if (!octave) continue;
      const shift = octave * 12;
      if (min + shift < low || max + shift > high) continue;
      if (best === null || Math.abs(shift) < Math.abs(best)) best = shift;
    }
    if (best !== null) return best;
  }
  // No octave fits (or the melody is wider than the range): centre it, which is the least surprising shift.
  return Math.round((low + high) / 2 - (min + max) / 2);
}

/**
 * Whether the microphone currently hears a steady tone: a confident reading held within 60¢ across the recent frames.
 * A presence cue only — it is never a grade, a target note, a star or a ladder step.
 */
export function isSteadyVoice(recentMidis: readonly number[], confidence: number): boolean {
  if (!(confidence >= 0.55) || recentMidis.length < 4) return false;
  return Math.max(...recentMidis) - Math.min(...recentMidis) <= 0.6;
}

/** The same take, every pitch moved by `semitones`. A zero shift returns the exercise unchanged. */
export function transposeExercise(ex: Exercise, semitones: number): Exercise {
  const shift = Math.round(semitones);
  if (!shift) return ex;
  return {
    ...ex,
    events: ex.events.map((event) => ({
      ...event,
      notes: event.notes.map((note) => ({ ...note, midi: note.midi + shift })),
    })),
  };
}
