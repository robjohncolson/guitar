import { mod } from '../audio/grid';
import { centsBetween, tuneMidi, type Temperament } from './tuning';

export type IntervalCategory = 'consonant' | 'triadic' | 'tension';

export interface IntervalSpec {
  semitones: number;
  name: string;
  short: string;
  category: IntervalCategory;
  feel: string;
}

export interface IntervalTarget extends IntervalSpec {
  midi: number;
  note: string;
  hz: number;
  tetHz: number;
  centsFromTet: number;
  ratioLabel: string;
}

export const INTERVALS: readonly IntervalSpec[] = [
  {
    semitones: 0,
    name: 'Unison',
    short: '1',
    category: 'consonant',
    feel: 'Complete acoustic fusion; zero beating when locked.',
  },
  {
    semitones: 1,
    name: 'Minor 2nd',
    short: '♭2',
    category: 'tension',
    feel: 'Close semitone rub against the root; pulls strongly back to 1.',
  },
  {
    semitones: 2,
    name: 'Major 2nd',
    short: '2',
    category: 'tension',
    feel: 'Suspended openness (9:8); brightens the fifth without resolving.',
  },
  {
    semitones: 3,
    name: 'Minor 3rd',
    short: '♭3',
    category: 'triadic',
    feel: 'Inward minor colour; 6:5 sings warmly, 32:27 leans darker.',
  },
  {
    semitones: 4,
    name: 'Major 3rd',
    short: '3',
    category: 'triadic',
    feel: '5:4 locks beatlessly into the overtone series (−13.7 ¢ vs 12-TET).',
  },
  {
    semitones: 5,
    name: 'Perfect 4th',
    short: '4',
    category: 'consonant',
    feel: 'Clear suspension (4:3); wants to settle toward the 3rd or root.',
  },
  {
    semitones: 6,
    name: 'Tritone',
    short: '♯4',
    category: 'tension',
    feel: 'Maximum harmonic friction against the root + fifth pedal.',
  },
  {
    semitones: 7,
    name: 'Perfect 5th',
    short: '5',
    category: 'consonant',
    feel: 'Pure 3:2 pillar (+2.0 ¢ over 12-TET); blends seamlessly with the drone fifth.',
  },
  {
    semitones: 8,
    name: 'Minor 6th',
    short: '♭6',
    category: 'triadic',
    feel: 'Half-step upper neighbor to the fifth; lyrical and yearning.',
  },
  {
    semitones: 9,
    name: 'Major 6th',
    short: '6',
    category: 'triadic',
    feel: 'Pastoral warmth (5:3 in Just, 27:16 in Pythagorean); open acoustic ring.',
  },
  {
    semitones: 10,
    name: 'Minor 7th',
    short: '♭7',
    category: 'tension',
    feel: 'Modal Mixolydian/Dorian pull; relaxed bluesy resonance over a fifth.',
  },
  {
    semitones: 11,
    name: 'Major 7th',
    short: '7',
    category: 'tension',
    feel: 'Luminous leading-tone shimmer just below the octave.',
  },
  {
    semitones: 12,
    name: 'Octave',
    short: '8',
    category: 'consonant',
    feel: 'Pure 2:1 reinforcement; strengthens the fundamental body.',
  },
];

export function intervalsByCategory(filter: IntervalCategory | 'all'): IntervalSpec[] {
  if (filter === 'all') return [...INTERVALS];
  return INTERVALS.filter((i) => i.category === filter);
}

/** Keep the drone root in a rich acoustic bass register (D2–C♯3, ~73–139 Hz). */
export function droneRootMidi(tonicPc: number): number {
  const pc = mod(tonicPc, 12);
  return pc <= 1 ? 48 + pc : 36 + pc;
}

export function intervalTarget(
  spec: IntervalSpec,
  tonicPc: number,
  temperament: Temperament,
  a4Hz = 440,
  registerOffset = 12,
): IntervalTarget {
  const midi = droneRootMidi(tonicPc) + registerOffset + spec.semitones;
  const tuned = tuneMidi(midi, temperament, tonicPc, a4Hz);
  return {
    ...spec,
    midi,
    note: tuned.note,
    hz: tuned.hz,
    tetHz: tuned.tetHz,
    centsFromTet: tuned.centsFromTet,
    ratioLabel: spec.semitones === 12 && temperament !== '12-tet' ? '2:1' : tuned.ratioLabel,
  };
}

export function pickInterval(
  pool: readonly IntervalSpec[],
  previousSemitones?: number,
  rng: () => number = Math.random,
): IntervalSpec {
  const source = pool.length ? pool : INTERVALS;
  const candidates =
    source.length > 1 && previousSemitones !== undefined
      ? source.filter((item) => item.semitones !== previousSemitones)
      : source;
  const index = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return candidates[index];
}

export function checkIntervalLock(
  heardHz: number,
  targetHz: number,
  toleranceCents = 15,
  octaveEquivalent = true,
): { locked: boolean; cents: number; direction: 'in' | 'sharp' | 'flat' } {
  if (heardHz <= 0 || targetHz <= 0 || !Number.isFinite(heardHz) || !Number.isFinite(targetHz)) {
    return { locked: false, cents: 0, direction: 'in' };
  }
  let cents = centsBetween(heardHz, targetHz);
  if (octaveEquivalent) {
    cents = ((((cents + 600) % 1200) + 1200) % 1200) - 600;
  }
  const locked = Math.abs(cents) <= toleranceCents;
  const direction = locked ? 'in' : cents > 0 ? 'sharp' : 'flat';
  return { locked, cents, direction };
}
