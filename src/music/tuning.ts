import { mod } from '../audio/grid';
import { noteNames } from './notes';

export type Temperament = '12-tet' | 'pythagorean' | 'just-5';
export type Ratio = readonly [number, number];

export interface TunedPitch {
  midi: number;
  note: string;
  hz: number;
  tetHz: number;
  centsFromTet: number;
  ratio: Ratio | null;
  ratioLabel: string;
}

export type GuitarPresetId = 'standard' | 'drop-d' | 'dadgad' | 'open-d' | 'open-g' | 'open-c' | 'double-drop-d';

export interface GuitarPreset {
  id: GuitarPresetId;
  name: string;
  short: string;
  defaultTonic: number;
  description: string;
  /** Open string MIDI numbers from string 6 (lowest) to string 1 (highest). */
  strings: readonly [number, number, number, number, number, number];
}

export interface TunedString extends TunedPitch {
  stringNumber: number;
}

/** Pythagorean pure-fifth tuning folded into one octave (3/2 chain, 256/243 semitone). */
export const PYTHAGOREAN_RATIOS: readonly Ratio[] = [
  [1, 1],
  [256, 243],
  [9, 8],
  [32, 27],
  [81, 64],
  [4, 3],
  [729, 512],
  [3, 2],
  [128, 81],
  [27, 16],
  [16, 9],
  [243, 128],
];

/** 5-limit just intonation ratios for beatless harmonic thirds and sixths. */
export const JUST_5_RATIOS: readonly Ratio[] = [
  [1, 1],
  [16, 15],
  [9, 8],
  [6, 5],
  [5, 4],
  [4, 3],
  [45, 32],
  [3, 2],
  [8, 5],
  [5, 3],
  [16, 9],
  [15, 8],
];

export const GUITAR_PRESETS: readonly GuitarPreset[] = [
  {
    id: 'standard',
    name: 'Standard (EADGBE)',
    short: 'Standard',
    defaultTonic: 4,
    description: 'Classic E-A-D-G-B-E intervals across fourths and one major third.',
    strings: [40, 45, 50, 55, 59, 64],
  },
  {
    id: 'drop-d',
    name: 'Drop D (DADGBE)',
    short: 'Drop D',
    defaultTonic: 2,
    description: 'Low 6th string dropped to D2 for a resonant fifth drone against A2 and D3.',
    strings: [38, 45, 50, 55, 59, 64],
  },
  {
    id: 'dadgad',
    name: 'DADGAD',
    short: 'DADGAD',
    defaultTonic: 2,
    description: 'Modal D-A-D-G-A-D tuning built entirely from pure fifths and fourths.',
    strings: [38, 45, 50, 55, 57, 62],
  },
  {
    id: 'open-d',
    name: 'Open D (DADF♯AD)',
    short: 'Open D',
    defaultTonic: 2,
    description: 'Full D major triad across the open strings; try 5-Limit Just for a beatless F♯.',
    strings: [38, 45, 50, 54, 57, 62],
  },
  {
    id: 'open-g',
    name: 'Open G (DGDGBD)',
    short: 'Open G',
    defaultTonic: 7,
    description: 'Open G major chord with D in the bass; pure fifths and a sweet major third.',
    strings: [38, 43, 50, 55, 59, 62],
  },
  {
    id: 'open-c',
    name: 'Open C (CGCGCE)',
    short: 'Open C',
    defaultTonic: 0,
    description: 'Deep C2 root with stacked fifths and a high major third on string 1.',
    strings: [36, 43, 48, 55, 60, 64],
  },
  {
    id: 'double-drop-d',
    name: 'Double Drop D (DADGBD)',
    short: '2× Drop D',
    defaultTonic: 2,
    description: 'Both outer E strings lowered to D for open-ringing modal voicings.',
    strings: [38, 45, 50, 55, 59, 62],
  },
];

export const presetById = (id: string): GuitarPreset => GUITAR_PRESETS.find((p) => p.id === id) ?? GUITAR_PRESETS[0];

export function midiTo12TetHz(midi: number, a4Hz = 440): number {
  return a4Hz * 2 ** ((midi - 69) / 12);
}

export function centsBetween(hz: number, referenceHz: number): number {
  if (hz <= 0 || referenceHz <= 0) return 0;
  return 1200 * Math.log2(hz / referenceHz);
}

export function noteLabel(midi: number): string {
  const rounded = Math.round(midi);
  return `${noteNames[mod(rounded, 12)]}${Math.floor(rounded / 12) - 1}`;
}

export function ratioFor(
  pcOffset: number,
  temperament: Temperament,
): { ratio: Ratio | null; multiplier: number; label: string } {
  const step = mod(pcOffset, 12);
  if (temperament === '12-tet') {
    return { ratio: null, multiplier: 2 ** (step / 12), label: '12-TET' };
  }
  const table = temperament === 'pythagorean' ? PYTHAGOREAN_RATIOS : JUST_5_RATIOS;
  const ratio = table[step];
  return { ratio, multiplier: ratio[0] / ratio[1], label: `${ratio[0]}:${ratio[1]}` };
}

export function tuneMidi(midi: number, temperament: Temperament, tonicPc: number, a4Hz = 440): TunedPitch {
  const tonicBaseMidi = 60 + mod(tonicPc, 12);
  const tonicBaseHz = midiTo12TetHz(tonicBaseMidi, a4Hz);
  const diff = midi - tonicBaseMidi;
  const pcOffset = mod(diff, 12);
  const octaves = (diff - pcOffset) / 12;
  const { ratio, multiplier, label } = ratioFor(pcOffset, temperament);
  const hz = temperament === '12-tet' ? midiTo12TetHz(midi, a4Hz) : tonicBaseHz * multiplier * 2 ** octaves;
  const tetHz = midiTo12TetHz(midi, a4Hz);
  return {
    midi,
    note: noteLabel(midi),
    hz,
    tetHz,
    centsFromTet: centsBetween(hz, tetHz),
    ratio,
    ratioLabel: label,
  };
}

export function tunePreset(
  preset: GuitarPreset,
  temperament: Temperament,
  tonicPc = preset.defaultTonic,
  a4Hz = 440,
): TunedString[] {
  return preset.strings.map((midi, i) => ({
    ...tuneMidi(midi, temperament, tonicPc, a4Hz),
    stringNumber: 6 - i,
  }));
}

export function nearestTunedString(
  hz: number,
  strings: readonly TunedString[],
): { string: TunedString; cents: number } | null {
  if (hz <= 0 || !Number.isFinite(hz) || !strings.length) return null;
  let best: { string: TunedString; cents: number } | null = null;
  for (const s of strings) {
    const cents = centsBetween(hz, s.hz);
    if (!best || Math.abs(cents) < Math.abs(best.cents)) {
      best = { string: s, cents };
    }
  }
  return best;
}

export function formatCents(cents: number, digits = 1): string {
  const rounded = Number(cents.toFixed(digits));
  if (Object.is(rounded, -0) || rounded === 0) return `${(0).toFixed(digits)} ¢`;
  const sign = rounded > 0 ? '+' : '−';
  return `${sign}${Math.abs(rounded).toFixed(digits)} ¢`;
}
