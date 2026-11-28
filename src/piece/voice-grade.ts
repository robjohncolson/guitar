import type { Pitch } from '../audio/crepe';
import { pitchFrame } from '../trainer/analyze';
import type { Exercise } from './exercise';
import { barAt, timingWindow, type EventResult, type NoteResult, type PieceGrade, type TakeAudio } from './grade';

/**
 * One reading of the recorded voice: `t` is in seconds from the take's first beat (after the calibrated offset), and
 * `midi` is the sounding pitch with its CREPE confidence. Frames below the voiced threshold are still kept, so a hold
 * that drops out is visible as unvoiced time rather than silently skipped.
 */
export interface VocalFrame {
  t: number;
  midi: number;
  confidence: number;
}

/**
 * How a singing take is read. These are the voice's own rules, deliberately separate from the frozen piano and guitar
 * thresholds in `listen.ts` and `src/trainer/grader.ts`: nothing here changes how an instrument is graded.
 */
export const VOICE_READING = {
  /** CREPE's own frame: 1024 mono samples at 16 kHz. */
  frame: 1024,
  sampleRate: 16000,
  /** One reading every 30 ms: fine enough for a sung onset, short enough to keep a take cheap. */
  hop: 0.03,
  /** A frame is sung when CREPE is this sure of its pitch. */
  voiced: 0.55,
  /** Between weak and voiced a note is unclear, never counted for or against. */
  weak: 0.35,
  /** The first moments of a note may glide into pitch and are not judged: at most 80 ms, never over a quarter of the note. */
  glide: 0.08,
  glideShare: 0.25,
  /** A pitch reading needs at least this many steady frames to have a median worth trusting. */
  frames: 2,
  /** An onset may be heard this far from the written pitch and still place the note's timing. */
  onsetBand: 100,
  /** Below this share of the hold sung in tune, the note is called short and named in the feedback. */
  hold: 0.6,
} as const;

const median = (values: number[]): number => {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const midiOf = (hz: number): number => (hz > 0 ? 69 + 12 * Math.log2(hz / 440) : 0);

/**
 * Reads the voice across `[playAt, playAt + duration]` with CREPE: overlapping 1024-sample frames every 30 ms,
 * resampled from the stored take exactly as the guitar's pitch checks are. `analyzeMany` is used when the batch path is
 * ready; otherwise every frame is read one at a time. The returned times are relative to `playAt`, so gradeVoice can
 * compare them with the exercise's beats after subtracting the calibrated offset.
 */
export async function extractVocalContour(
  samples: Float32Array,
  rate: number,
  playAt: number,
  duration: number,
  analyzeFrame: (frame: Float32Array) => Promise<Pitch>,
  analyzeMany?: (frames: Float32Array[]) => Promise<Pitch[]>,
): Promise<VocalFrame[]> {
  const steps = Math.max(0, Math.round(duration / VOICE_READING.hop)),
    frames = Array.from({ length: steps + 1 }, (_, i) => pitchFrame(samples, rate, playAt + i * VOICE_READING.hop));
  const pitches: Pitch[] = [];
  if (analyzeMany) {
    const read = await analyzeMany(frames);
    if (read.length !== frames.length) throw new Error('The pitch model returned the wrong number of readings.');
    pitches.push(...read);
  } else for (const frame of frames) pitches.push(await analyzeFrame(frame));
  return pitches.map((pitch, i) => ({
    t: i * VOICE_READING.hop,
    midi: midiOf(pitch.hz),
    confidence: pitch.confidence,
  }));
}

/**
 * Grades a sung take from its recorded CREPE contour: onset timing, pitch in cents and how long each note was held in
 * tune. Singing only; a take that cannot be judged honestly (interrupted, gappy, distorted, silent or mostly unclear)
 * is not scored at all, so it can never earn or cost progress. Pitches are compared with `toleranceCents`, the learner's
 * own vocal tolerance, never with the piano or guitar windows.
 */
export function gradeVoice(
  ex: Exercise,
  bpm: number,
  contour: VocalFrame[],
  take: Pick<TakeAudio, 'coverage' | 'clipped' | 'interrupted'>,
  offset: number,
  toleranceCents: number,
): PieceGrade {
  const period = 60 / bpm,
    graded = ex.events.map((e, index) => ({ e, index })).filter((x) => x.e.grade !== 'none'),
    reach = Math.min(0.4, period * 0.45),
    window = timingWindow(period),
    frames = contour.slice().sort((a, b) => a.t - b.t),
    at = (frame: VocalFrame) => frame.t - offset,
    place = (beat: number) => {
      const bar = barAt(ex, beat);
      return `bar ${bar.number}, beat ${bar.beat}`;
    };
  let inTime = 0,
    heard = 0,
    wrongOrMissing = 0,
    unclear = 0,
    sang = 0;
  const offsets: number[] = [],
    centsList: number[] = [],
    holds: number[] = [],
    short: number[] = [],
    events: EventResult[] = graded.map(({ e, index }) => {
      const note = e.notes[0],
        start = e.beat * period,
        duration = Math.max(0.05, note.dur) * period,
        trim = Math.min(VOICE_READING.glide, VOICE_READING.glideShare * duration),
        steady = frames.filter((frame) => {
          const t = at(frame);
          return t >= start + trim - 1e-9 && t <= start + duration + 1e-9;
        });
      if (steady.some((frame) => frame.confidence >= VOICE_READING.voiced)) sang++;
      // The onset is the first clearly voiced frame within reach of the beat that is already at the written pitch. A
      // melody sung legato holds the previous note into this window, so pitch is what tells a new note from a held one.
      const near = frames.filter((frame) => {
        const t = at(frame);
        return t >= start - reach - 1e-9 && t <= start + reach + 1e-9;
      });
      const voiced = near.filter((frame) => frame.confidence >= VOICE_READING.voiced),
        onset =
          voiced.find((frame) => Math.abs((frame.midi - note.midi) * 100) <= VOICE_READING.onsetBand) ?? voiced[0],
        weak = !onset && near.some((frame) => frame.confidence >= VOICE_READING.weak);
      if (!onset) {
        if (weak) unclear++;
        else wrongOrMissing++;
        return {
          index,
          beat: e.beat,
          mark: weak ? 'unsure' : 'missed',
          notes: e.notes.map((n) => ({
            midi: n.midi,
            verdict: weak ? 'unclear' : 'not-heard',
            reason: weak ? 'the pitch was not clear' : 'no singing was heard here',
          })),
        };
      }
      const delta = at(onset) - start;
      offsets.push(delta);
      if (Math.abs(delta) <= window) inTime++;
      const notes: NoteResult[] = e.notes.map((n) => {
        const sung = steady.filter((frame) => frame.confidence >= VOICE_READING.voiced),
          within = sung.filter((frame) => Math.abs((frame.midi - n.midi) * 100) <= toleranceCents),
          held = steady.length ? within.length / steady.length : null;
        if (sung.length < VOICE_READING.frames) {
          unclear++;
          return { midi: n.midi, verdict: 'unclear', reason: 'the pitch was too brief to judge' };
        }
        if (held !== null) holds.push(held);
        const cents = median(sung.map((frame) => (frame.midi - n.midi) * 100));
        centsList.push(cents);
        if (Math.abs(cents) <= toleranceCents) {
          heard++;
          if (held !== null && held < VOICE_READING.hold) short.push(e.beat);
          return { midi: n.midi, verdict: 'heard', reason: 'in tune' };
        }
        wrongOrMissing++;
        return {
          midi: n.midi,
          verdict: 'wrong',
          heardAs: Math.round(n.midi + cents / 100),
          reason: `${Math.round(Math.abs(cents))}¢ ${cents < 0 ? 'flat' : 'sharp'}`,
        };
      });
      return {
        index,
        beat: e.beat,
        mark: Math.abs(delta) <= window ? 'good' : delta < 0 ? 'early' : 'late',
        offset: delta,
        notes,
      };
    });
  const silent = graded.length > 0 && sang === 0,
    checked = heard + wrongOrMissing;
  const reason = take.interrupted
    ? 'Audio timing was interrupted. This take will not change your progress.'
    : take.coverage < 0.9
      ? 'The microphone recording had gaps. This take could not be judged.'
      : take.clipped > 0.005
        ? 'The input distorted. Move the microphone a little farther away and try again.'
        : unclear > 0.25 * Math.max(1, graded.length)
          ? 'Some notes were unclear. This take will not change your progress.'
          : silent
            ? 'No singing was heard in this take. Wait for the count-in, then sing.'
            : '';
  const wrong = events.flatMap((e) => e.notes.filter((n) => n.verdict === 'wrong').map((n) => ({ e, n }))),
    missed = events.filter((e) => e.mark === 'missed'),
    late = events.filter((e) => e.mark === 'late').length,
    early = events.filter((e) => e.mark === 'early').length;
  const feedback =
    reason ||
    (wrong.length ? `At ${place(wrong[0].e.beat)} you were ${wrong[0].n.reason}.` : '') ||
    (missed.length ? `Nothing was sung at ${place(missed[0].beat)}.` : '') ||
    (short.length ? `Hold the note at ${place(short[0])} for its full length.` : '') ||
    (late > early && late ? 'Several notes came a little late. Take the breath before the beat.' : '') ||
    (early ? 'Some notes came early. Let each held note have its full length.' : '') ||
    'In tune and held. Listen back to how the phrase felt.';
  const timing = Math.max(0, inTime / Math.max(1, graded.length)),
    pitch = checked ? heard / checked : null,
    hold = holds.length ? holds.reduce((sum, value) => sum + value, 0) / holds.length : null,
    centsError = centsList.length ? median(centsList) : 0;
  offsets.sort((a, b) => a - b);
  return {
    trusted: !reason,
    reason,
    events,
    timing,
    pitch,
    hold,
    score: Math.max(0, Math.min(timing, pitch ?? 1, hold ?? 1)),
    extras: 0,
    extraNotes: [],
    coverage: take.coverage,
    checked,
    unclear,
    cannot: 0,
    tuning: 0,
    feedback,
    offset: offsets.length ? offsets[Math.floor(offsets.length / 2)] : 0,
    centsError,
    contour: frames.map((frame) => ({
      beat: at(frame) / period,
      midi: frame.midi,
      confidence: frame.confidence,
    })),
  };
}
