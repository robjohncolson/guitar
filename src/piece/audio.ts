import recorderUrl from '../audio/looper.worklet.ts?worker&url';
import { enableContext, microphoneConstraints, outputDelay, type OutputMode } from '../audio/context';
import { edgeGain, type LoopEvent } from '../audio/loop-engine';
import { loopLevelGain } from '../audio/loop-level';
import { loopWav } from '../audio/loop-wav';
import { calibrate, pipOnsets, type Calibration } from '../trainer/calibration';
import type { Ear } from '../audio/ear';
import { analyzeTake } from '../trainer/analyze';
import {
  gradeAttacks,
  gradeFoundationsLesson,
  gradeKeys,
  KeyJudge,
  LENIENCY,
  type KeyDiff,
  type KeyPress,
  type Leniency,
  type PieceGrade,
} from './grade';
import { lessonById } from '../trainer/curriculum';
import { AudioClock } from './clock';
import { planExercise, type PieceKind, type PiecePlan, type Sound } from './plan';
import { PieceVoice } from './voice';
import { PianoSampler } from './sampler';
import { extractVocalContour, gradeVoice } from './voice-grade';
import { DEFAULT_VOICE } from './voice-range';
import type { GuitarLivePitch } from '../audio/guitar-live-pitch';
import { GuitarLivePitchTracker } from '../audio/guitar-live-pitch';
import type { Exercise, XEvent } from './exercise';
import type { AnalysisRequest } from './analysis.worker';

export interface PieceTake {
  id: number;
  exercise: Exercise;
  unit: string;
  bpm: number;
  support: number;
  kind: PieceKind;
  offset: number;
  calibrated?: boolean;
  samples: Float32Array;
  rate: number;
  levelGain: number;
  result?: PieceGrade;
  /** Keys takes: what was pressed, in seconds from the first beat. Such takes have no audio. */
  presses?: KeyPress[];
  /** Why the take was marked interrupted, if it was. */
  interruption?: string;
}
interface Capture {
  id: number;
  from: number;
  samples: Float32Array;
  copied: number;
  ready: boolean;
}
/** Longest a demo, keys take or Wait for me run is held back (ms) for piano recordings that are still arriving. */
const PIANO_WAIT = 3000;

/**
 * The live pitch guide's band, in hertz: a sung note from a low bass to a high soprano. This tap is a rough, cheap
 * time-domain reading for the visual trace only. It is never a grade: CREPE alone reads recorded takes.
 */
const TAP_LOW_HZ = 65;
const TAP_HIGH_HZ = 1100;

/**
 * Reads a pitch from a time-domain window by normalised autocorrelation, for the live visual pitch guide. Returns MIDI
 * 0 and confidence 0 when the window is silent or has no clear period. Deliberately small: it runs about every frame
 * beside the audio clock, so it must never stutter the take's scheduling. Never used for grading.
 */
export function tapPitch(samples: Float32Array, rate: number): { midi: number; confidence: number } {
  const step = rate > 24000 ? 2 : 1,
    reduced = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < reduced.length; i++)
    reduced[i] = step === 1 ? samples[i] : (samples[i * step] + samples[i * step + 1]) / 2;
  const sr = rate / step,
    n = Math.min(reduced.length, Math.round(sr * 0.05));
  if (n < 32) return { midi: 0, confidence: 0 };
  let energy = 0;
  for (let i = 0; i < n; i++) energy += reduced[i] * reduced[i];
  if (energy / n < 1e-6) return { midi: 0, confidence: 0 };
  const minLag = Math.max(2, Math.floor(sr / TAP_HIGH_HZ)),
    maxLag = Math.min(n - 2, Math.ceil(sr / TAP_LOW_HZ));
  if (maxLag <= minLag) return { midi: 0, confidence: 0 };
  const scores = new Float32Array(maxLag + 1);
  let best = 0,
    bestLag = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0,
      before = 0,
      after = 0;
    for (let i = 0; i < n - lag; i++) {
      const a = reduced[i],
        b = reduced[i + lag];
      sum += a * b;
      before += a * a;
      after += b * b;
    }
    const score = sum / Math.sqrt(before * after + 1e-12);
    scores[lag] = score;
    if (score > best) {
      best = score;
      bestLag = lag;
    }
  }
  if (best <= 0) return { midi: 0, confidence: 0 };
  // A strong overtone can make twice the period look just as periodic (an octave down). The shortest local peak that is
  // nearly as good as the best is the true period, so take that one rather than a broad shoulder of the same peak.
  let lag = minLag;
  while (
    lag <= maxLag &&
    !(scores[lag] >= best * 0.9 && scores[lag] >= scores[lag - 1] && scores[lag] >= scores[lag + 1])
  )
    lag++;
  if (lag > maxLag) lag = bestLag;
  // Parabolic interpolation around the peak sharpens the reading between whole samples.
  const left = scores[lag - 1] ?? scores[lag],
    right = scores[lag + 1] ?? scores[lag],
    bend = left - 2 * scores[lag] + right,
    offset = bend ? (0.5 * (left - right)) / bend : 0,
    period = lag + Math.max(-0.5, Math.min(0.5, offset)),
    hz = sr / period;
  if (!(hz >= TAP_LOW_HZ && hz <= TAP_HIGH_HZ)) return { midi: 0, confidence: 0 };
  return { midi: 69 + 12 * Math.log2(hz / 440), confidence: Math.max(0, Math.min(1, scores[lag])) };
}

/** One AudioContext per page. Demonstrations and scoring never overlap; Stop releases the microphone and all sound. */
export class PieceAudio {
  context?: AudioContext;
  error = '';
  busy = false;
  analysis = '';
  level = 0;
  model = 'not needed';
  plan?: PiecePlan;
  take?: PieceTake;
  previous?: PieceTake;
  /** The output latency at calibration (see progress.latency), or undefined for a manual or older offset. */
  offsetLatency: number | undefined;
  /** The output latency the browser reports now, in seconds (0 before audio starts). */
  get latencyNow(): number {
    return this.context ? outputDelay(this.context) : 0;
  }
  /** How strictly attack timing is judged (Sound & timing). */
  leniency: Leniency = 'relaxed';
  mode: OutputMode = 'headphones';
  volume = 0.5;
  click = true;
  deviceKey = '';
  checkPitch = true;
  /** Singing: how far from the target pitch still counts as in tune, in cents (VOICE_TOLERANCES). */
  voiceToleranceCents = DEFAULT_VOICE.toleranceCents;
  /** Singing: sound the melody's starting pitch before the count-in. */
  referenceTone = true;
  /** The live pitch guide's last reading, in MIDI (0 when nothing is heard). Never a grade. */
  liveMidi = 0;
  liveConfidence = 0;
  /** The guitar guide's last reading, from the same tap. A guide only; CREPE grades the recorded take. */
  guitarGuide: GuitarLivePitch | undefined;
  /** A quick range check is listening through the live tap; nothing is recorded, graded or saved. */
  rangeCheck = false;
  /** mic: listen to an acoustic instrument. keys: grade the computer keyboard or MIDI presses; no microphone. */
  input: 'mic' | 'keys' = 'mic';
  /** Piano sound: the sampled grand, or the simple built-in voice. A take keeps the sound it started with. */
  piano: 'grand' | 'simple' = 'grand';
  /** Lowest and highest note of the current piece, for choosing which recordings to load. */
  pianoRange: [number, number] = [48, 72];
  /** Keys held right now, for the lane, and the release for each one that sounds. */
  readonly held = new Set<number>();
  private releases = new Map<number, () => void>();
  private presses?: KeyPress[];
  /** During a keys take: its presses judged as they come, by the grade's own rules. */
  private keyJudge?: KeyJudge;
  /** The keys take being replayed, while it plays. */
  replaying?: PieceTake;
  onTake: (take: PieceTake) => void = () => {};
  onCalibration: (result: Calibration) => void = () => {};
  /** A demo or listen that played to its end (not stopped). */
  onDemoEnd: (plan: PiecePlan) => void = () => {};
  private voice?: PieceVoice;
  private sampler?: PianoSampler;
  private locked?: boolean;
  private ear?: Ear;
  private earLoading?: Promise<Ear>;
  private worker?: Worker;
  private stream?: MediaStream;
  private source?: MediaStreamAudioSourceNode;
  /** The live pitch guide's tap on the same microphone stream: voice takes and quick range checks only. */
  private tap?: AnalyserNode;
  private tapData?: Float32Array<ArrayBuffer>;
  /** The guitar guide's tracker, kept between frames and replaced if the context's sample rate changes. */
  private guitarTracker?: GuitarLivePitchTracker;
  private guitarTrackerRate = 0;
  private recorder?: AudioWorkletNode;
  private silent?: GainNode;
  private playback?: AudioBufferSourceNode;
  private playbackGain?: GainNode;
  private pips: OscillatorNode[] = [];
  private generation = 0;
  private sequence = 0;
  private capture?: Capture;
  private current?: { exercise: Exercise; unit: string; bpm: number; offset: number };
  private index = 0;
  private lastTick = 0;
  private interrupted = false;
  /** Why the current take was marked interrupted, for the note details. */
  why = '';
  private modules = false;
  /** '' when fine or simple; loading while recordings are on their way; failed when the grand piano could not load. */
  get pianoStatus(): '' | 'loading' | 'failed' {
    return this.piano !== 'grand' || !this.sampler
      ? ''
      : this.sampler.failed && !this.sampler.ready(...this.pianoRange)
        ? 'failed'
        : this.sampler.loading
          ? 'loading'
          : '';
  }
  get micActive(): boolean {
    return Boolean(this.stream);
  }
  get playing(): boolean {
    return Boolean(this.playback);
  }
  get now(): number {
    return this.context?.currentTime ?? 0;
  }
  private clock = new AudioClock();
  /** The audio clock read smoothly between audio callbacks, for the lane: same timeline as now. */
  get laneNow(): number {
    return this.clock.at(this.context);
  }
  /**
   * During a keys take: the presses so far, judged by the same rules as the final grade (the judge's readings equal
   * judgeKeys'), and what the presses since the last call changed.
   */
  judge(): { judge: KeyJudge; diff: KeyDiff } | undefined {
    if (!this.presses || !this.current || !this.keyJudge) return undefined;
    return { judge: this.keyJudge, diff: this.keyJudge.sync(this.presses) };
  }
  get pressCount(): number {
    return this.presses?.length ?? 0;
  }
  private closeMic(): void {
    this.source?.disconnect();
    this.source = undefined;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
    this.tap?.disconnect();
    this.tap = undefined;
    this.tapData = undefined;
    this.liveMidi = 0;
    this.guitarGuide = undefined;
    this.guitarTracker?.reset();
    this.liveConfidence = 0;
    this.recorder?.disconnect();
    this.recorder?.port.close();
    this.recorder = undefined;
    this.silent?.disconnect();
    this.silent = undefined;
  }
  stop(): void {
    this.generation++;
    this.busy = false;
    this.analysis = '';
    this.plan = undefined;
    this.capture = undefined;
    this.current = undefined;
    this.level = 0;
    this.rangeCheck = false;
    this.closeMic();
    this.voice?.stop();
    this.sampler?.stop();
    this.locked = undefined;
    this.releases.clear();
    this.presses = undefined;
    this.keyJudge = undefined;
    this.replaying = undefined;
    for (const pip of this.pips)
      try {
        pip.stop();
      } catch {
        /* ended */
      }
    this.pips = [];
    try {
      this.playback?.stop();
    } catch {
      /* ended */
    }
    this.playback = undefined;
    this.playbackGain?.disconnect();
    this.playbackGain = undefined;
  }
  /**
   * CREPE (and TensorFlow.js) load only for guitar or singing steps that check pitch. If the code cannot be fetched,
   * the next need tries again.
   */
  private async loadEar(): Promise<Ear> {
    this.earLoading ??= import('../audio/ear')
      .then(async ({ Ear }) => {
        const ear = new Ear(
          (text) => (this.model = text),
          () => {},
          () => {},
        );
        // A guitar step's demo or strum take may run while the ear loads: its warm-up waits until nothing is timed.
        await ear.load(
          () =>
            new Promise((resolve) => {
              const check = () => (this.plan ? setTimeout(check, 100) : resolve());
              check();
            }),
        );
        return (this.ear = ear);
      })
      .catch((error: unknown) => {
        this.earLoading = undefined;
        throw error;
      });
    return this.earLoading;
  }
  /** Begin loading the pitch ear when a guitar or singing step that checks pitch is opened, so its first take need not wait. */
  prepareFor(exercise: Exercise | undefined): void {
    if (
      (exercise?.instrument === 'guitar' || exercise?.instrument === 'voice') &&
      exercise.events.some((e) => e.grade === 'pitch')
    )
      this.loadEar().catch((error: unknown) => console.error('Pitch ear loading failed:', error));
  }
  private async microphone(generation: number, calibrating = false, tap = false): Promise<boolean> {
    const context = this.context!;
    // Calibration listens for the app's own clicks, so echo cancellation (which removes them) stays off whatever the input mode.
    const stream = await navigator.mediaDevices.getUserMedia(
      microphoneConstraints(calibrating ? 'headphones' : this.mode),
    );
    try {
      if (generation !== this.generation) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      if (!this.modules) {
        await context.audioWorklet.addModule(recorderUrl);
        this.modules = true;
      }
      if (generation !== this.generation) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.stream = stream;
      const device = stream.getAudioTracks()[0]?.getSettings().deviceId ?? 'default';
      this.deviceKey = `${device}|${context.sampleRate}|${this.mode}`;
      this.recorder = new AudioWorkletNode(context, 'guitar-looper', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      this.silent = context.createGain();
      this.silent.gain.value = 0;
      this.recorder.connect(this.silent);
      this.silent.connect(context.destination);
      this.source = context.createMediaStreamSource(stream);
      this.source.connect(this.recorder);
      // The live pitch guide listens on the same stream, for singing only, and never records anything itself.
      if (tap) {
        this.tap = context.createAnalyser();
        this.tap.fftSize = 2048;
        this.source.connect(this.tap);
      }
      this.recorder.port.onmessage = (event) => {
        if (generation === this.generation) this.receive(event.data as LoopEvent);
      };
      this.recorder.onprocessorerror = () => {
        this.error = 'The audio processor stopped. Please start a new take.';
        this.stop();
      };
      stream.getAudioTracks().forEach((track) =>
        track.addEventListener('ended', () => {
          if (this.stream === stream) {
            this.error = 'The microphone disconnected. Please start a new take.';
            this.stop();
          }
        }),
      );
      return true;
    } catch (error) {
      stream.getTracks().forEach((t) => t.stop());
      throw error;
    }
  }
  /** practice: count-in then a recorded, graded take. demo: listen only. calibration: eight pips through the audio path. */
  async start(
    exercise: Exercise,
    unit: string,
    bpm: number,
    kind: PieceKind,
    support = 0,
    offset = 0,
    demonstrate = false,
    backing: XEvent[] = [],
  ): Promise<void> {
    this.stop();
    this.error = '';
    this.busy = true;
    const generation = this.generation;
    try {
      this.context = await enableContext(this.context);
      if (generation !== this.generation) return;
      await this.settle();
      if (generation !== this.generation) return;
      this.make();
      if (
        backing.length > 0 ||
        (exercise.instrument === 'piano' && (kind === 'demo' || (kind === 'practice' && this.input === 'keys')))
      ) {
        await this.waitForPiano();
        if (generation !== this.generation) return;
      }
      this.lockPiano();
      const needsPitch =
        kind === 'practice' &&
        (exercise.instrument === 'guitar' || exercise.instrument === 'voice') &&
        exercise.events.some((e) => e.grade === 'pitch');
      if (needsPitch) {
        const ear = await this.loadEar();
        if (generation !== this.generation) return;
        // Recorded-take grading needs real CREPE (ear.ts refuses recorded analysis in the labelled FALLBACK: YIN mode), so a
        // pitch-checked take is refused up front instead of recording a take that cannot be graded.
        if (!this.model.startsWith('CREPE ready'))
          throw new Error('CREPE is not ready. Reload to retry; pitch checks need the real pitch model.');
        void ear;
      }
      const keys = kind === 'practice' && this.input === 'keys' && exercise.instrument === 'piano';
      if (
        kind !== 'demo' &&
        !keys &&
        !(await this.microphone(
          generation,
          kind === 'calibration',
          exercise.instrument === 'voice' ||
            (exercise.instrument === 'guitar' && Boolean(exercise.lessonId) && kind !== 'calibration'),
        ))
      )
        return;
      // Singing's optional starting pitch: the melody's first sung note, sounded before the count-in. A demonstration
      // already carries it (planExercise drops the cue then).
      const reference =
        this.referenceTone && exercise.instrument === 'voice' && (kind === 'practice' || kind === 'creative')
          ? exercise.events.find((e) => e.grade !== 'none')?.notes[0]?.midi
          : undefined;
      this.plan = planExercise(
        exercise,
        bpm,
        this.now + outputDelay(this.context),
        kind,
        support,
        demonstrate,
        backing,
        reference,
      );
      // The calibrated offset is the round trip minus the output latency reported then; browsers (Android Chrome in
      // particular) revise that figure, so re-base it on the latency reported now or every attack shifts by the change.
      const rebased =
        this.offsetLatency === undefined ? offset : offset + this.offsetLatency - outputDelay(this.context);
      this.current = { exercise, unit, bpm, offset: rebased };
      this.index = 0;
      this.lastTick = this.now;
      this.interrupted = false;
      this.why = '';
      if (keys) {
        this.presses = [];
        this.keyJudge = new KeyJudge(exercise, bpm);
      } else if (kind !== 'demo') {
        const plan = this.plan,
          rate = this.context.sampleRate,
          from = plan.playAt - (kind === 'calibration' ? 0.25 : 0.5),
          until = plan.end + 0.75;
        const length = Math.round((until - from) * rate),
          id = ++this.sequence;
        this.capture = { id, from, samples: new Float32Array(length), copied: 0, ready: false };
        // Recording length is expressed against a nominal 60 BPM so very slow tempos stay within the recorder's limits.
        this.recorder!.port.postMessage({
          type: 'record',
          id,
          bpm: 60,
          beats: until - from,
          startFrame: Math.round(from * rate),
        });
      }
    } catch (error) {
      if (generation === this.generation) {
        this.stop();
        this.error = error instanceof Error ? error.message : String(error);
      }
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }
  /**
   * Play a plan prepared elsewhere (the choral stack) through this page's voice and clock. A demonstration only: no
   * microphone, no capture, nothing scored. `build` receives the audio clock and the output delay so the caller can
   * place its first beat exactly as `planExercise` does.
   */
  async playPrepared(
    build: (now: number, delay: number) => PiecePlan,
    exercise: Exercise,
    unit: string,
    bpm: number,
  ): Promise<void> {
    this.stop();
    this.error = '';
    this.busy = true;
    const generation = this.generation;
    try {
      this.context = await enableContext(this.context);
      if (generation !== this.generation) return;
      await this.settle();
      if (generation !== this.generation) return;
      this.make();
      this.lockPiano();
      const plan = build(this.now, outputDelay(this.context));
      this.plan = plan;
      this.current = { exercise, unit, bpm, offset: 0 };
      this.index = 0;
      this.lastTick = this.now;
      this.interrupted = false;
      this.why = '';
    } catch (error) {
      if (generation === this.generation) {
        this.stop();
        this.error = error instanceof Error ? error.message : String(error);
      }
    } finally {
      if (generation === this.generation) this.busy = false;
    }
  }
  private make(): void {
    const context = this.context!;
    this.voice ??= new PieceVoice(context);
    this.voice.volume = this.volume;
    this.sampler ??= new PianoSampler(context, this.voice.out);
    if (this.piano === 'grand') this.loadPiano();
  }
  /** Start fetching the recordings for the piece's range (never awaited: a take does not wait for them). */
  private loadPiano(): void {
    const [lo, hi] = this.pianoRange;
    void this.sampler?.load(lo - 3, hi + 3).catch(() => {});
  }
  /** Holds a start that will play piano notes while the recordings are still arriving, so it does not lock into the simple voice. */
  private async waitForPiano(): Promise<void> {
    if (this.piano !== 'grand' || !this.sampler) return;
    const [lo, hi] = this.pianoRange;
    await this.sampler.settled(lo, hi, PIANO_WAIT);
  }
  /** Fix the piano sound for the take or Wait for me run about to begin; stop() clears it. */
  lockPiano(on = true): void {
    this.locked = on ? this.piano === 'grand' && Boolean(this.sampler?.ready(...this.pianoRange)) : undefined;
  }
  private grand(): boolean {
    return this.locked ?? (this.piano === 'grand' && Boolean(this.sampler?.ready(...this.pianoRange)));
  }
  private receive(event: LoopEvent): void {
    const capture = this.capture;
    if (!capture) return;
    if (event.type === 'error') {
      this.error = event.message;
      this.stop();
      return;
    }
    if (event.type === 'chunk' && event.id === capture.id) {
      if (event.offset !== capture.copied || event.offset + event.samples.length > capture.samples.length) {
        this.interrupted = true;
        return;
      }
      capture.samples.set(event.samples, event.offset);
      capture.copied += event.samples.length;
      let peak = 0;
      for (const v of event.samples) peak = Math.max(peak, Math.abs(v));
      this.level = Math.max(peak, this.level * 0.8);
    }
    if (event.type === 'take' && event.id === capture.id) {
      capture.ready = true;
      this.recorder?.port.postMessage({ type: 'stop' });
    }
  }
  private sound(event: Sound): void {
    const context = this.context!,
      at = event.at - outputDelay(context);
    if (event.kind === 'click') {
      if (this.click || event.at < this.plan!.playAt) this.voice!.click(at, Boolean(event.accent), event.level ?? 1);
      return;
    }
    if (event.kind === 'note') {
      const level = event.level ?? 0.7;
      if (
        (event.timbre === undefined || event.timbre === 'piano') &&
        this.grand() &&
        this.sampler!.play(event.midi!, at, event.length, level)
      )
        return;
      this.voice!.play(event.midi!, at, event.length, level, event.timbre);
      return;
    }
    const oscillator = context.createOscillator(),
      gain = context.createGain();
    oscillator.frequency.value = 1000;
    // A 40 ms tone, loud enough for a phone speaker and its microphone; the onset is its sharp start.
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.6, at + 0.001);
    gain.gain.setValueAtTime(0.6, at + 0.036);
    gain.gain.linearRampToValueAtTime(0, at + 0.04);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.042);
    this.pips.push(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      this.pips = this.pips.filter((p) => p !== oscillator);
    };
  }
  tick(): void {
    const plan = this.plan,
      context = this.context;
    if (!plan || !context) return;
    if (context.state !== 'running') {
      this.error = 'Audio paused. Start again when you are ready.';
      this.stop();
      return;
    }
    const now = context.currentTime;
    if (now - this.lastTick > 0.25) {
      this.interrupted = true;
      this.why ||= `timer gap ${(now - this.lastTick).toFixed(2)} s at ${(now - plan.start).toFixed(2)} s`;
    }
    this.lastTick = now;
    while (this.index < plan.sounds.length && plan.sounds[this.index].at - outputDelay(context) <= now + 0.12) {
      const event = plan.sounds[this.index++];
      if (event.at - outputDelay(context) < now - 0.03) {
        this.interrupted = true;
        this.why ||= `sound late by ${(now - event.at + outputDelay(context)).toFixed(2)} s at ${(now - plan.start).toFixed(2)} s`;
        continue;
      }
      this.sound(event);
    }
    if (now < plan.finish) return;
    if (plan.kind === 'demo') {
      this.plan = undefined;
      this.replaying = undefined;
      this.onDemoEnd(plan);
      return;
    }
    if (!this.presses && !this.capture?.ready && now < plan.end + 2) return;
    void this.complete();
  }
  private analyse(request: Omit<AnalysisRequest, 'id'>): Promise<PieceGrade> {
    this.worker ??= new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
    const worker = this.worker,
      id = ++this.sequence,
      copy = request.take.samples.slice();
    return new Promise((resolve, reject) => {
      const done = () => {
        worker.removeEventListener('message', listen);
        worker.removeEventListener('error', fail);
        worker.removeEventListener('messageerror', fail);
      };
      const listen = (event: MessageEvent) => {
        if (event.data?.id !== id) return;
        done();
        if (event.data.error) reject(new Error(event.data.error));
        else resolve(event.data.result);
      };
      // A worker that cannot load (for example a stale tab after a new deploy) must not leave the take hanging.
      const fail = () => {
        done();
        worker.terminate();
        if (this.worker === worker) this.worker = undefined;
        reject(new Error('The piece analyser could not load. Reload the page.'));
      };
      worker.addEventListener('message', listen);
      worker.addEventListener('error', fail);
      worker.addEventListener('messageerror', fail);
      worker.postMessage({ ...request, id, take: { ...request.take, samples: copy } }, [copy.buffer]);
    });
  }
  /**
   * A just-started AudioContext's clock can leap a few hundred milliseconds while the output device opens, which
   * would mark the first take interrupted. Wait (at most about a second) until it ticks evenly; a warm clock passes at once.
   */
  private async settle(): Promise<void> {
    const context = this.context!;
    let last = context.currentTime;
    for (let i = 0; i < 40; i++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      const t = context.currentTime;
      if (t > 0.3 && t - last < 0.1) return;
      last = t;
    }
  }
  /** A key went down: sound it (unless the instrument makes its own) and, during a keys take, record when on the audio clock. */
  async keyDown(midi: number, stamp: number, sound: boolean): Promise<void> {
    this.held.add(midi);
    if (this.context && this.presses && this.plan) {
      const t = this.clock.at(this.context, stamp);
      if (t >= this.plan.playAt - 0.5 && t <= this.plan.end + 0.5) this.presses.push({ t: t - this.plan.playAt, midi });
    }
    if (!sound) return;
    // A warm context sounds at once; only a cold one waits to resume.
    if (this.context?.state !== 'running' || !this.voice) {
      try {
        this.context = await enableContext(this.context);
      } catch {
        return;
      }
      this.make();
    }
    if (!this.held.has(midi)) return;
    this.releases.get(midi)?.();
    this.releases.set(
      midi,
      (this.grand() ? this.sampler!.hold(midi, 0.75) : undefined) ?? this.voice!.hold(midi, 0.75),
    );
  }
  /** Ready the voice ahead of time (a click is a user gesture), so notes the app plays sound at once. */
  async prepare(): Promise<void> {
    this.context = await enableContext(this.context);
    this.make();
    this.voice!.warm();
    await this.waitForPiano();
  }
  /** One note now, for notes played on the player's behalf. */
  playNote(midi: number, length: number): void {
    if (!this.context || !this.voice) return;
    const now = this.context.currentTime,
      long = Math.min(6, Math.max(0.15, length));
    if (!(this.grand() && this.sampler!.play(midi, now, long, 0.5))) this.voice.play(midi, now, long, 0.5);
  }
  /** A reference tone for tuning, through the guitar voice only: the microphone is never opened and nothing is graded. */
  async reference(midi: number, length = 1): Promise<void> {
    this.context = await enableContext(this.context);
    this.voice ??= new PieceVoice(this.context);
    this.voice.volume = this.volume;
    const at = this.context.currentTime + outputDelay(this.context) + 0.05;
    this.voice.play(midi, at, Math.min(6, Math.max(0.2, length)), 0.6, 'guitar');
  }
  /** Singing's starting pitch: a warm piano note (the grand when its recordings are ready). Never recorded or graded. */
  async playReference(midi: number, length = 1.2): Promise<void> {
    this.context = await enableContext(this.context);
    this.make();
    const context = this.context!,
      at = context.currentTime + outputDelay(context) + 0.05,
      long = Math.min(4, Math.max(0.3, length));
    if (!(this.grand() && this.sampler!.play(midi, at, long, 0.55))) this.voice!.play(midi, at, long, 0.55, 'piano');
  }
  /**
   * Open the microphone for a quick range check. The live tap reads pitch for the guide; nothing is recorded, graded or
   * saved, and Stop ends it like any other listening run.
   */
  async startRangeCheck(): Promise<boolean> {
    this.stop();
    this.error = '';
    const generation = this.generation;
    try {
      this.context = await enableContext(this.context);
      if (generation !== this.generation) return false;
      this.rangeCheck = true;
      const listening = await this.microphone(generation, false, true);
      if (!listening) this.rangeCheck = false;
      return listening;
    } catch (error) {
      this.rangeCheck = false;
      this.error = error instanceof Error ? error.message : String(error);
      return false;
    }
  }
  /**
   * Reads the live pitch tap once, for the visual guide only. It runs during a singing take or a user-started range check
   * and is silent otherwise; `liveMidi` and `liveConfidence` are never used for a grade, score or ladder credit.
   */
  sampleLivePitch(): void {
    const tap = this.tap;
    if (!tap || !this.context) {
      this.liveMidi = 0;
      this.liveConfidence = 0;
      return;
    }
    const singing = this.current?.exercise.instrument === 'voice' && this.plan?.kind !== 'demo';
    if (!this.rangeCheck && !singing) {
      this.liveMidi = 0;
      this.liveConfidence = 0;
      return;
    }
    this.tapData ??= new Float32Array(tap.fftSize);
    tap.getFloatTimeDomainData(this.tapData);
    const { midi, confidence } = tapPitch(this.tapData, this.context.sampleRate);
    this.liveMidi = midi;
    this.liveConfidence = confidence;
  }
  /**
   * Reads the same live tap once for the guitar lane's visual guide during a Foundations take. It never writes the
   * singing fields and never reaches a grade, a score or a ladder step.
   */
  sampleGuitarGuide(): void {
    const tap = this.tap;
    const guitar =
      this.current?.exercise.instrument === 'guitar' &&
      Boolean(this.current.exercise.lessonId) &&
      (this.plan?.kind === 'practice' || this.plan?.kind === 'creative');
    if (!tap || !this.context || !guitar) {
      this.guitarGuide = undefined;
      return;
    }
    if (!this.guitarTracker || this.guitarTrackerRate !== this.context.sampleRate) {
      this.guitarTracker = new GuitarLivePitchTracker({ sampleRate: this.context.sampleRate });
      this.guitarTrackerRate = this.context.sampleRate;
    }
    this.tapData ??= new Float32Array(tap.fftSize);
    tap.getFloatTimeDomainData(this.tapData);
    this.guitarGuide = this.guitarTracker.push(this.tapData, this.context.currentTime);
  }
  keyUp(midi: number): void {
    this.held.delete(midi);
    const open =
      this.presses && this.plan && this.context
        ? [...this.presses].reverse().find((p) => p.midi === midi && p.dur === undefined)
        : undefined;
    if (open) open.dur = Math.max(0.05, this.context!.currentTime - this.plan!.playAt - open.t);
    this.releases.get(midi)?.();
    this.releases.delete(midi);
  }
  /** Replay a keys take on the piano voice while the lane scrolls with it. */
  async replayKeys(take = this.take): Promise<void> {
    if (!take?.presses) return;
    this.stop();
    const generation = this.generation;
    this.context = await enableContext(this.context);
    if (generation !== this.generation) return;
    await this.settle();
    if (generation !== this.generation) return;
    this.make();
    await this.waitForPiano();
    if (generation !== this.generation) return;
    this.lockPiano();
    const period = 60 / take.bpm,
      first = Math.min(0, ...take.presses.map((p) => p.t));
    const start = this.now + outputDelay(this.context) + 0.4 - first,
      end = start + take.exercise.beats * period;
    const sounds: Sound[] = take.presses
      .map((p) => ({
        at: start + p.t,
        kind: 'note' as const,
        midi: p.midi,
        length: Math.min(6, p.dur ?? 0.6),
        level: 0.75,
        timbre: 'piano' as const,
      }))
      .sort((a, b) => a.at - b.at);
    this.plan = {
      kind: 'demo',
      start,
      playAt: start,
      end,
      finish: Math.max(end, ...sounds.map((s) => s.at + s.length)) + 0.8,
      period,
      support: 0,
      beatsPerBar: take.exercise.beatsPerBar,
      sounds,
    };
    this.index = 0;
    this.lastTick = this.now;
    this.interrupted = false;
    this.why = '';
    this.replaying = take;
  }
  private completeKeys(): void {
    const plan = this.plan!,
      current = this.current!,
      presses = this.presses ?? [];
    const result = gradeKeys(current.exercise, current.bpm, presses, this.interrupted);
    const take: PieceTake = {
      id: ++this.sequence,
      exercise: current.exercise,
      unit: current.unit,
      bpm: current.bpm,
      support: plan.support,
      kind: plan.kind,
      offset: 0,
      samples: new Float32Array(0),
      rate: this.context!.sampleRate,
      levelGain: 1,
      result,
      presses,
      interruption: this.why || undefined,
    };
    this.stop();
    this.previous = this.take;
    this.take = take;
    this.onTake(take);
  }
  private async complete(): Promise<void> {
    if (this.presses) {
      this.completeKeys();
      return;
    }
    const capture = this.capture!,
      plan = this.plan!,
      current = this.current!,
      context = this.context!,
      generation = this.generation;
    this.plan = undefined;
    this.busy = true;
    // A creative answer is kept as a recording to hear back, never analysed or scored.
    this.analysis = plan.kind === 'creative' ? '' : 'Listening back to the take…';
    if (plan.kind === 'calibration') {
      const observed = pipOnsets(capture.samples, context.sampleRate).map((t) => t + capture.from);
      const expected = plan.sounds.map((e) => e.at - outputDelay(context));
      const result = calibrate(expected, observed, outputDelay(context));
      this.stop();
      this.onCalibration(result);
      return;
    }
    this.closeMic();
    const rate = context.sampleRate,
      playAt = plan.playAt - capture.from;
    let clipped = 0;
    for (const v of capture.samples) if (Math.abs(v) >= 0.999) clipped++;
    const coverage = capture.samples.length ? Math.min(1, capture.copied / capture.samples.length) : 0,
      interrupted = this.interrupted || !capture.ready;
    let result: PieceGrade | undefined;
    try {
      if (plan.kind === 'creative') {
        // Unscored by contract: the take is playable and loopable, but it never earns or costs a grade.
      } else if (current.exercise.instrument === 'piano') {
        result = await this.analyse({
          exercise: current.exercise,
          bpm: current.bpm,
          offset: current.offset,
          checkPitch: this.checkPitch,
          slack: LENIENCY[this.leniency],
          from: Math.max(0, playAt - 0.3),
          to: playAt + (plan.end - plan.playAt) + 0.4,
          take: {
            samples: capture.samples,
            rate,
            playAt,
            coverage,
            clipped: clipped / Math.max(1, capture.samples.length),
            interrupted,
            clicks: this.mode === 'speakers' && this.click,
          },
        });
      } else if (current.exercise.instrument === 'voice') {
        // Singing is graded only from CREPE's reading of the recorded take. The live tap above is a visual guide and
        // never reaches this grade, the score or the ladder.
        const ear = await this.loadEar();
        const contour = await extractVocalContour(
          capture.samples,
          rate,
          playAt,
          plan.end - plan.playAt,
          (frame) => ear.analyze(frame),
          ear.batchReady ? (frames) => ear.analyzeMany(frames) : undefined,
        );
        result = gradeVoice(
          current.exercise,
          current.bpm,
          contour,
          { coverage, clipped: clipped / Math.max(1, capture.samples.length), interrupted },
          current.offset,
          this.voiceToleranceCents,
        );
      } else {
        const pitched = current.exercise.events.some((e) => e.grade === 'pitch');
        const ear = pitched ? await this.loadEar() : undefined;
        const attacks = await analyzeTake(
          capture.samples,
          rate,
          playAt,
          plan.end - plan.playAt,
          (frame) => ear!.analyze(frame),
          () => generation === this.generation,
          (done, total) => (this.analysis = `Checking note ${done} of ${total}…`),
          !pitched,
          ear?.batchReady ? (frames, progress) => ear.analyzeMany(frames, progress) : undefined,
        );
        const heard = { coverage, clipped: clipped / Math.max(1, capture.samples.length), interrupted };
        // A Foundations lesson is graded by the guitar course's own frozen rules; other guitar takes by Pieces'.
        result = current.exercise.lessonId
          ? gradeFoundationsLesson(lessonById(current.exercise.lessonId), current.bpm, attacks, heard, current.offset)
          : gradeAttacks(current.exercise, current.bpm, attacks, heard, current.offset);
      }
    } catch (error) {
      if (generation === this.generation) {
        this.stop();
        this.error = error instanceof Error ? error.message : String(error);
      }
      return;
    }
    if (generation !== this.generation) return;
    const length = Math.round((plan.end - plan.playAt) * rate),
      from = Math.round((plan.playAt + current.offset - capture.from) * rate);
    const samples = capture.samples.slice(Math.max(0, from), Math.max(0, from) + length);
    let peak = 0;
    for (const v of samples) peak = Math.max(peak, Math.abs(v));
    const take: PieceTake = {
      id: capture.id,
      exercise: current.exercise,
      unit: current.unit,
      bpm: current.bpm,
      support: plan.support,
      kind: plan.kind,
      offset: current.offset,
      samples,
      rate,
      levelGain: loopLevelGain(peak),
      result,
      interruption: this.why || undefined,
    };
    this.stop();
    this.previous = this.take;
    this.take = take;
    this.onTake(take);
  }
  async playTake(take = this.take, loop = false): Promise<void> {
    if (!take) return;
    this.stop();
    const generation = this.generation;
    this.context = await enableContext(this.context);
    if (generation !== this.generation) return;
    const context = this.context,
      buffer = context.createBuffer(1, take.samples.length, take.rate),
      data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = take.samples[i] * take.levelGain * edgeGain(i, data.length, take.rate);
    const player = context.createBufferSource(),
      gain = context.createGain();
    player.buffer = buffer;
    player.loop = loop;
    gain.gain.value = this.volume;
    player.connect(gain).connect(context.destination);
    this.playback = player;
    this.playbackGain = gain;
    player.onended = () => {
      player.disconnect();
      gain.disconnect();
      if (this.playback === player) {
        this.playback = undefined;
        this.playbackGain = undefined;
      }
    };
    player.start();
  }
  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.voice) this.voice.volume = this.volume;
    this.playbackGain?.gain.setTargetAtTime(this.volume, this.now, 0.02);
  }
  wav(take = this.take): Uint8Array<ArrayBuffer> | undefined {
    return take ? loopWav(take.samples, take.rate, take.levelGain) : undefined;
  }
  dispose(): void {
    this.stop();
    this.worker?.terminate();
    this.worker = undefined;
  }
}
