import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Crepe } from '../src/audio/crepe';
import { gradeFoundationsLesson, type PieceGrade } from '../src/piece/grade';
import { buildVocalFoundationsCurriculum, vocalFoundationsExercise } from '../src/piece/vocal-foundations';
import { VOICE_TOLERANCES, type VoiceRange } from '../src/piece/voice-range';
import { extractVocalContour, gradeVoice } from '../src/piece/voice-grade';
import { analyzeTake } from '../src/trainer/analyze';
import { lessons } from '../src/trainer/curriculum';

/**
 * The real-takes harness reads short continuous vocal and guitar recordings once Robert makes them. Nothing in this
 * folder ships, and every clip test skips while its entry is pending or its WAV is missing, so `npm run verify` stays
 * green until then. The manifest is validated on every run.
 *
 * Recording spec, provenance and the human step are in `tests/fixtures/real-takes/README.md`.
 */
const DIR = new URL('./fixtures/real-takes/', import.meta.url);
const CREPE_DIR = new URL('../public/models/crepe-tiny/', import.meta.url);

export interface ClipExpectation {
  trusted?: boolean;
  reason?: string;
  minScore?: number;
  maxScore?: number;
  minTiming?: number;
  maxTiming?: number;
  minPitch?: number;
  maxPitch?: number;
  minHold?: number;
  maxHold?: number;
  minCents?: number;
  maxCents?: number;
}
export interface RealTakeClip {
  id: string;
  file: string;
  instrument: 'voice' | 'guitar';
  lesson: string;
  status: 'recorded' | 'pending-recording';
  bpm: number;
  playAt: number;
  offset?: number;
  /** Seconds of performance to read; defaults to the exercise's written length. */
  duration?: number;
  /** Voice only: the singer's range, so the lesson is placed exactly as the app places it. */
  range?: VoiceRange;
  /** Voice only: the pitch tolerance used for the take. */
  toleranceCents?: number;
  expected?: ClipExpectation;
}
export interface RealTakeManifest {
  version: 1;
  clips: RealTakeClip[];
}

const VOICE_UNITS = new Map(buildVocalFoundationsCurriculum().units.map((unit) => [unit.id, unit]));
const GUITAR_LESSONS = new Set(lessons.map((lesson) => lesson.id));

export interface Wav {
  rate: number;
  samples: Float32Array;
}

/**
 * A mono PCM16 WAV reader in pure Node. It walks the chunks instead of assuming a 44-byte header, keeps any sample
 * rate (16 kHz is recommended, 44.1/48 kHz are fine), and refuses anything the grader was not measured on: stereo,
 * float, 24-bit and compressed files.
 */
export function parseWav(bytes: Uint8Array): Wav {
  const ascii = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.byteLength < 44 || ascii(0) !== 'RIFF' || ascii(8) !== 'WAVE') throw new Error('Not a RIFF/WAVE file');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let format: { tag: number; channels: number; rate: number; bits: number } | undefined,
    data: { at: number; length: number } | undefined;
  for (let at = 12; at + 8 <= bytes.byteLength;) {
    const id = ascii(at),
      size = view.getUint32(at + 4, true),
      start = at + 8;
    if (start + size > bytes.byteLength) throw new Error(`WAV chunk "${id}" runs past the end of the file`);
    if (id === 'fmt ') {
      if (size < 16) throw new Error('WAV fmt chunk is too short');
      format = {
        tag: view.getUint16(start, true),
        channels: view.getUint16(start + 2, true),
        rate: view.getUint32(start + 4, true),
        bits: view.getUint16(start + 14, true),
      };
    } else if (id === 'data') data = { at: start, length: size };
    at = start + size + (size % 2);
  }
  if (!format) throw new Error('WAV has no fmt chunk');
  if (format.tag !== 1) throw new Error(`WAV must be PCM (format 1), found format ${format.tag}`);
  if (format.channels !== 1) throw new Error(`WAV must be mono, found ${format.channels} channels`);
  if (format.bits !== 16) throw new Error(`WAV must be 16-bit PCM, found ${format.bits}-bit`);
  if (!format.rate) throw new Error('WAV sample rate is zero');
  if (!data) throw new Error('WAV has no data chunk');
  if (data.length % 2) throw new Error('WAV data chunk ends in half a 16-bit sample');
  const samples = new Float32Array(data.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(data.at + 2 * i, true) / 32768;
  return { rate: format.rate, samples };
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const within = (value: unknown, min: number, max: number): boolean => isNumber(value) && value >= min && value <= max;

const SCORE_BOUNDS = new Set([
  'minScore',
  'maxScore',
  'minTiming',
  'maxTiming',
  'minPitch',
  'maxPitch',
  'minHold',
  'maxHold',
]);
const CENTS_BOUNDS = new Set(['minCents', 'maxCents']);

/** Every problem with a manifest, in plain sentences. An empty list means it is valid. */
export function validateManifest(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['manifest must be an object'];
  const root = value as Record<string, unknown>,
    errors: string[] = [];
  if (root.version !== 1) errors.push('version must be 1');
  if (!Array.isArray(root.clips)) return [...errors, 'clips must be an array'];
  const ids = new Set<string>(),
    files = new Set<string>();
  root.clips.forEach((entry, index) => {
    const where = `clips[${index}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${where} must be an object`);
      return;
    }
    const clip = entry as Record<string, unknown>;
    if (typeof clip.id !== 'string' || !clip.id) errors.push(`${where}.id must be a non-empty string`);
    else if (ids.has(clip.id)) errors.push(`${where}.id "${clip.id}" is a duplicate`);
    else ids.add(clip.id);
    if (typeof clip.file !== 'string' || !/^[\w.-]+\.wav$/i.test(clip.file))
      errors.push(`${where}.file must be a plain .wav file name in this folder`);
    else if (files.has(clip.file)) errors.push(`${where}.file "${clip.file}" is a duplicate`);
    else files.add(clip.file);
    const instrument = clip.instrument;
    if (instrument !== 'voice' && instrument !== 'guitar')
      errors.push(`${where}.instrument must be "voice" or "guitar"`);
    if (clip.status !== 'recorded' && clip.status !== 'pending-recording')
      errors.push(`${where}.status must be "recorded" or "pending-recording"`);
    if (!within(clip.bpm, 20, 300)) errors.push(`${where}.bpm must be between 20 and 300`);
    if (!isNumber(clip.playAt) || clip.playAt < 0) errors.push(`${where}.playAt must be zero or more seconds`);
    if (clip.offset !== undefined && !within(clip.offset, -2, 2))
      errors.push(`${where}.offset must be between -2 and 2 seconds`);
    if (clip.duration !== undefined && (!isNumber(clip.duration) || clip.duration <= 0))
      errors.push(`${where}.duration must be more than zero seconds`);
    if (typeof clip.lesson !== 'string' || !clip.lesson) errors.push(`${where}.lesson must be a lesson id`);
    else if (instrument === 'voice' && !VOICE_UNITS.has(clip.lesson))
      errors.push(`${where}.lesson "${clip.lesson}" is not a Vocal Foundations lesson`);
    else if (instrument === 'guitar' && !GUITAR_LESSONS.has(clip.lesson))
      errors.push(`${where}.lesson "${clip.lesson}" is not a Guitar Foundations lesson`);
    if (instrument === 'voice') {
      const range = clip.range as Record<string, unknown> | undefined;
      if (!range || typeof range !== 'object' || Array.isArray(range))
        errors.push(`${where}.range is needed for a voice clip`);
      else if (
        !Number.isInteger(range.lowMidi) ||
        !Number.isInteger(range.highMidi) ||
        !within(range.lowMidi, 0, 127) ||
        !within(range.highMidi, 0, 127) ||
        (range.lowMidi as number) > (range.highMidi as number)
      )
        errors.push(`${where}.range must be two MIDI notes, low first, between 0 and 127`);
      if (clip.toleranceCents !== undefined && !Object.values(VOICE_TOLERANCES).includes(clip.toleranceCents as never))
        errors.push(`${where}.toleranceCents must be ${Object.values(VOICE_TOLERANCES).join(', ')}`);
    } else {
      if (clip.range !== undefined) errors.push(`${where}.range is only for voice clips`);
      if (clip.toleranceCents !== undefined) errors.push(`${where}.toleranceCents is only for voice clips`);
    }
    const expected = clip.expected;
    if (expected === undefined) return;
    if (!expected || typeof expected !== 'object' || Array.isArray(expected)) {
      errors.push(`${where}.expected must be an object`);
      return;
    }
    const bounds = expected as Record<string, unknown>;
    for (const [key, bound] of Object.entries(bounds)) {
      if (key === 'trusted') {
        if (typeof bound !== 'boolean') errors.push(`${where}.expected.trusted must be true or false`);
      } else if (key === 'reason') {
        if (typeof bound !== 'string' || !bound) errors.push(`${where}.expected.reason must be a non-empty string`);
      } else if (SCORE_BOUNDS.has(key)) {
        if (!within(bound, 0, 1)) errors.push(`${where}.expected.${key} must be between 0 and 1`);
      } else if (CENTS_BOUNDS.has(key)) {
        if (!within(bound, -1200, 1200)) errors.push(`${where}.expected.${key} must be between -1200 and 1200`);
      } else errors.push(`${where}.expected.${key} is not a known bound`);
    }
    for (const [minKey, maxKey] of [
      ['minScore', 'maxScore'],
      ['minTiming', 'maxTiming'],
      ['minPitch', 'maxPitch'],
      ['minHold', 'maxHold'],
      ['minCents', 'maxCents'],
    ] as const)
      if (isNumber(bounds[minKey]) && isNumber(bounds[maxKey]) && bounds[minKey] > bounds[maxKey])
        errors.push(`${where}.expected.${minKey} is greater than ${maxKey}`);
  });
  return errors;
}

export function readManifest(): RealTakeManifest {
  const parsed: unknown = JSON.parse(readFileSync(new URL('manifest.json', DIR), 'utf8')),
    errors = validateManifest(parsed);
  if (errors.length) throw new Error(`tests/fixtures/real-takes/manifest.json is invalid:\n${errors.join('\n')}`);
  return parsed as RealTakeManifest;
}

/**
 * Load the committed CREPE model on tfjs's CPU backend. The app's own `Crepe` class is used for inference, so the
 * harness reads pitches exactly as the page does; only the model loading differs (the page fetches over HTTP, Node
 * reads the same committed shards from disk).
 */
async function loadCrepe(): Promise<Crepe> {
  const tf = await import('@tensorflow/tfjs');
  await tf.setBackend('cpu');
  await tf.ready();
  const model = await tf.loadLayersModel({
    load: async () => {
      const json = JSON.parse(readFileSync(new URL('model.json', CREPE_DIR), 'utf8')) as {
        modelTopology: object;
        weightsManifest: { paths: string[]; weights: { name: string; shape: number[]; dtype: 'float32' }[] }[];
      };
      const parts = json.weightsManifest.flatMap((group) =>
          group.paths.map((path) => readFileSync(new URL(path, CREPE_DIR))),
        ),
        total = parts.reduce((sum, part) => sum + part.byteLength, 0),
        weightData = new Uint8Array(total);
      let offset = 0;
      for (const part of parts) {
        weightData.set(part, offset);
        offset += part.byteLength;
      }
      return {
        modelTopology: json.modelTopology,
        weightSpecs: json.weightsManifest.flatMap((group) => group.weights),
        weightData: weightData.buffer as ArrayBuffer,
      };
    },
  });
  if (model.inputs[0].shape[1] !== 1024 || model.outputs[0].shape[1] !== 360)
    throw new Error('Unexpected CREPE model shape');
  const crepe = new Crepe();
  (crepe as unknown as { model: typeof model }).model = model;
  return crepe;
}

const clippedShare = (samples: Float32Array): number => {
  let clipped = 0;
  for (const value of samples) if (Math.abs(value) >= 0.999) clipped++;
  return samples.length ? clipped / samples.length : 0;
};

/** Grade one recorded clip with the same reading and grading the page uses. */
async function gradeClip(clip: RealTakeClip, crepe: Crepe, wav: Wav): Promise<PieceGrade> {
  const take = { coverage: 1, clipped: clippedShare(wav.samples), interrupted: false },
    period = 60 / clip.bpm;
  if (clip.instrument === 'voice') {
    const unit = VOICE_UNITS.get(clip.lesson);
    if (!unit) throw new Error(`Unknown Vocal Foundations lesson: ${clip.lesson}`);
    const exercise = vocalFoundationsExercise(unit, clip.range ?? { lowMidi: 45, highMidi: 65 }),
      duration = clip.duration ?? exercise.beats * period,
      contour = await extractVocalContour(
        wav.samples,
        wav.rate,
        clip.playAt,
        duration,
        (frame) => crepe.infer(frame),
        (frames) => crepe.inferMany(frames),
      );
    return gradeVoice(
      exercise,
      clip.bpm,
      contour,
      take,
      clip.offset ?? 0,
      clip.toleranceCents ?? VOICE_TOLERANCES.standard,
    );
  }
  const lesson = lessons.find((candidate) => candidate.id === clip.lesson);
  if (!lesson) throw new Error(`Unknown Guitar Foundations lesson: ${clip.lesson}`);
  const duration = clip.duration ?? lesson.beats * period,
    attacks = await analyzeTake(
      wav.samples,
      wav.rate,
      clip.playAt,
      duration,
      (frame) => crepe.infer(frame),
      () => true,
      () => {},
      lesson.rhythmOnly === true,
      (frames) => crepe.inferMany(frames),
    );
  return gradeFoundationsLesson(lesson, clip.bpm, attacks, take, clip.offset ?? 0);
}

function expectWithin(
  value: number | null | undefined,
  min: number | undefined,
  max: number | undefined,
  label: string,
): void {
  if (min !== undefined) {
    expect(typeof value, `${label} is measured`).toBe('number');
    expect(value as number, `${label} >= ${min}`).toBeGreaterThanOrEqual(min);
  }
  if (max !== undefined) {
    expect(typeof value, `${label} is measured`).toBe('number');
    expect(value as number, `${label} <= ${max}`).toBeLessThanOrEqual(max);
  }
}

function expectGrade(grade: PieceGrade, expected: ClipExpectation | undefined): void {
  if (!expected) return;
  if (expected.trusted !== undefined) expect(grade.trusted, grade.reason).toBe(expected.trusted);
  if (expected.reason !== undefined) expect(grade.reason).toContain(expected.reason);
  expectWithin(grade.score, expected.minScore, expected.maxScore, 'score');
  expectWithin(grade.timing, expected.minTiming, expected.maxTiming, 'timing');
  expectWithin(grade.pitch, expected.minPitch, expected.maxPitch, 'pitch');
  expectWithin(grade.hold, expected.minHold, expected.maxHold, 'hold');
  expectWithin(grade.centsError, expected.minCents, expected.maxCents, 'cents error');
}

const shown = (value: number | null | undefined): string => (typeof value === 'number' ? value.toFixed(3) : 'n/a');

/** A synthetic PCM16 WAV, used only by the reader's self-test. */
function wavBytes(rate: number, values: readonly number[], channels = 1, bits = 16): Uint8Array {
  const bytesPerSample = bits / 8,
    dataLength = values.length * bytesPerSample,
    buffer = new ArrayBuffer(44 + dataLength),
    view = new DataView(buffer),
    ascii = (at: number, text: string) => {
      for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
    };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, bits, true);
  ascii(36, 'data');
  view.setUint32(40, dataLength, true);
  values.forEach((value, index) => {
    const at = 44 + index * bytesPerSample;
    if (bits === 16) view.setInt16(at, Math.round(Math.max(-1, Math.min(1, value)) * 32767), true);
    else view.setUint8(at, Math.round((Math.max(-1, Math.min(1, value)) + 1) * 127.5));
  });
  return new Uint8Array(buffer);
}

const manifest = readManifest();

describe('real-takes manifest', () => {
  it('validates every planned clip', () => {
    expect(validateManifest(manifest)).toEqual([]);
    expect(manifest.version).toBe(1);
    expect(manifest.clips.length).toBeGreaterThan(0);
    for (const clip of manifest.clips) expect(['recorded', 'pending-recording']).toContain(clip.status);
  });

  it('rejects entries that would mislead the harness', () => {
    const base = {
      id: 'sample',
      file: 'sample.wav',
      instrument: 'voice',
      lesson: 'vocal-scale:five',
      status: 'pending-recording',
      bpm: 72,
      playAt: 0,
      range: { lowMidi: 45, highMidi: 65 },
    };
    expect(validateManifest({ version: 1, clips: [base] })).toEqual([]);
    for (const broken of [
      { ...base, instrument: 'piano' },
      { ...base, file: '../escape.wav' },
      { ...base, status: 'done' },
      { ...base, bpm: 0 },
      { ...base, playAt: -1 },
      { ...base, lesson: 'not-a-lesson' },
      { ...base, range: { lowMidi: 70, highMidi: 60 } },
      { ...base, expected: { minScore: 1.2 } },
      { ...base, expected: { surprise: true } },
      { ...base, expected: { minScore: 0.9, maxScore: 0.5 } },
    ])
      expect(validateManifest({ version: 1, clips: [broken] }), JSON.stringify(broken)).not.toEqual([]);
    expect(validateManifest({ version: 2, clips: [] })).not.toEqual([]);
    expect(validateManifest({ version: 1, clips: [base, base] })).not.toEqual([]);
  });
});

describe('PCM16 WAV reader', () => {
  it('reads mono PCM16 at 16 kHz and at 48 kHz', () => {
    const rate = 16000,
      values = Array.from({ length: 1600 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / rate) * 0.5),
      wav = parseWav(wavBytes(rate, values));
    expect(wav.rate).toBe(rate);
    expect(wav.samples).toHaveLength(values.length);
    expect(wav.samples[40]).toBeCloseTo(values[40]!, 4);
    expect(parseWav(wavBytes(48000, [0.25, -0.25])).rate).toBe(48000);
  });

  it('refuses stereo, 8-bit and truncated files', () => {
    expect(() => parseWav(wavBytes(16000, [0.25, -0.25], 2))).toThrow(/mono/);
    expect(() => parseWav(wavBytes(16000, [0.25, -0.25], 1, 8))).toThrow(/16-bit/);
    expect(() => parseWav(wavBytes(16000, [0.25]).slice(0, 30))).toThrow(/RIFF/);
  });
});

describe('recorded clip regression', () => {
  for (const clip of manifest.clips) {
    const path = new URL(clip.file, DIR),
      skip = clip.status !== 'recorded' || !existsSync(path);
    it.skipIf(skip)(`${clip.id} grades as expected`, { timeout: 300_000 }, async () => {
      const wav = parseWav(readFileSync(path)),
        crepe = await loadCrepe();
      try {
        const grade = await gradeClip(clip, crepe, wav);
        console.info(
          `${clip.id}: trusted=${grade.trusted} score=${shown(grade.score)} timing=${shown(grade.timing)} ` +
            `pitch=${shown(grade.pitch)} hold=${shown(grade.hold)} cents=${shown(grade.centsError)}`,
        );
        expectGrade(grade, clip.expected);
      } finally {
        crepe.dispose();
      }
    });
  }
});
