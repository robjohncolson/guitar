// Visual guide only: this tracker drives a live pitch ribbon; grading stays on recorded-take CREPE.
import { AttackDetector } from './attack';
import { OnsetDetector } from './onset';
import { yin } from './yin';
import { centsOffset, hzToMidi, midiToHz } from '../music/notes';
import { noteLabel } from '../music/tuning';

export interface GuitarLivePitch {
  hz: number | null;
  midi: number | null;
  cents: number;
  noteName: string | null;
  confidence: number;
  rms: number;
  isAttack: boolean;
}

export interface GuitarLivePitchOptions {
  /** Sample rate of the PCM passed to push(). FrameBuffer.samples are already 16 kHz. Default 16000. */
  sampleRate?: number;
  /** Frames quieter than this are unvoiced. Default 0.008. */
  rmsGate?: number;
  /** Ignore pitch for this long after a pluck onset. Default 20. */
  blankMs?: number;
  /** Inclusive guitar fundamental range. Defaults 75 and 750. */
  minHz?: number;
  maxHz?: number;
  /** YIN confidence below this is unvoiced. Default 0.5. */
  minConfidence?: number;
  /** EMA weight on the new median MIDI, in (0, 1]. Default 0.4. */
  ema?: number;
}

/** Middle of a sorted copy; two samples average, one sample is itself. */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function frameRms(frame: Float32Array): number {
  let sum = 0;
  for (const sample of frame) sum += sample * sample;
  const rms = Math.sqrt(sum / frame.length);
  return Number.isFinite(rms) ? rms : 0;
}

export class GuitarLivePitchTracker {
  private readonly rate: number;
  private readonly rmsGate: number;
  private readonly blankMs: number;
  private readonly minHz: number;
  private readonly maxHz: number;
  private readonly minConfidence: number;
  private readonly ema: number;
  private attack: AttackDetector;
  private readonly onset = new OnsetDetector();
  private recent: number[] = [];
  private smoothed: number | null = null;
  private blankUntil = -Infinity;
  private clock = 0;

  constructor(options: GuitarLivePitchOptions = {}) {
    this.rate = options.sampleRate ?? 16000;
    this.rmsGate = options.rmsGate ?? 0.008;
    this.blankMs = options.blankMs ?? 20;
    this.minHz = options.minHz ?? 75;
    this.maxHz = options.maxHz ?? 750;
    this.minConfidence = options.minConfidence ?? 0.5;
    this.ema = options.ema ?? 0.4;
    this.attack = new AttackDetector(this.rate);
  }

  reset(): void {
    this.recent = [];
    this.smoothed = null;
    this.blankUntil = -Infinity;
    this.clock = 0;
    this.onset.reset();
    this.attack = new AttackDetector(this.rate);
  }

  /** `timeSec` is the block start. If omitted, time advances by frame.length / sampleRate from 0. */
  push(frame: Float32Array, timeSec?: number): GuitarLivePitch {
    const duration = frame.length / this.rate;
    const time = timeSec ?? this.clock;
    this.clock = timeSec === undefined ? this.clock + duration : timeSec + duration;

    if (frame.length === 0 || frame.some((sample) => !Number.isFinite(sample))) {
      this.onset.process(time, { hz: 0, confidence: 0 }, 0);
      return this.unvoiced(0, false);
    }

    const rms = frameRms(frame);
    const detected = this.attack.process(frame, time);
    if (detected) {
      this.blankUntil = time + this.blankMs / 1000;
      this.onset.attack(time);
    }
    const isAttack = detected || time < this.blankUntil;
    const loud = rms >= this.rmsGate;

    if (!loud || time < this.blankUntil) {
      this.onset.process(time, { hz: 0, confidence: 0 }, rms);
      return this.unvoiced(rms, isAttack);
    }

    const pitch = yin(frame, this.rate);
    this.onset.process(time, pitch, rms);

    if (
      !Number.isFinite(pitch.hz) ||
      pitch.hz < this.minHz ||
      pitch.hz > this.maxHz ||
      !Number.isFinite(pitch.confidence) ||
      pitch.confidence < this.minConfidence
    ) {
      return this.unvoiced(rms, isAttack);
    }

    const midi = hzToMidi(pitch.hz);
    if (!Number.isFinite(midi)) return this.unvoiced(rms, isAttack);

    this.recent.push(midi);
    if (this.recent.length > 3) this.recent.shift();
    const middle = median(this.recent);
    this.smoothed = this.smoothed === null ? middle : this.smoothed * (1 - this.ema) + middle * this.ema;

    const smoothed = this.smoothed;
    const hz = midiToHz(smoothed);
    if (!Number.isFinite(hz) || !Number.isFinite(smoothed)) return this.unvoiced(rms, isAttack);

    return {
      hz,
      midi: smoothed,
      cents: centsOffset(smoothed),
      noteName: noteLabel(smoothed),
      confidence: pitch.confidence,
      rms,
      isAttack: false,
    };
  }

  private unvoiced(rms: number, isAttack: boolean): GuitarLivePitch {
    return { hz: null, midi: null, cents: 0, noteName: null, confidence: 0, rms, isAttack };
  }
}
