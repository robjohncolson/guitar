/**
 * The synth timbres a piece may ask for: the soft piano and plucked guitar, and a sung choir built from additive
 * formants. The choir is only ever a reading of the notes, never a recording of the learner.
 */
export type Timbre = 'piano' | 'guitar' | 'choir' | 'choir-ooh';

/** Formant centres (Hz), gains and bandwidths (Hz) for the two choir vowels. */
const CHOIR_FORMANTS = {
  aah: [
    [800, 1, 110],
    [1150, 0.55, 140],
    [2900, 0.3, 220],
  ],
  ooh: [
    [300, 1, 80],
    [870, 0.4, 100],
    [2240, 0.15, 180],
  ],
} as const;
const isChoir = (timbre: Timbre): timbre is 'choir' | 'choir-ooh' => timbre === 'choir' || timbre === 'choir-ooh';

/** Demonstration voices: a soft piano and a plucked guitar, built from a few decaying harmonics, plus a choir. Never sounds during scoring unless asked for as backing. */
export class PieceVoice {
  readonly out: GainNode;
  readonly clicks: GainNode;
  private waves = new Map<string, PeriodicWave>();
  private active = new Set<AudioScheduledSourceNode>();
  constructor(readonly context: AudioContext) {
    this.out = context.createGain();
    this.out.gain.value = 0.5;
    this.out.connect(context.destination);
    // The same level and pitches as the guitar trainer's metronome (1.3 kHz accent, 1 kHz beat).
    this.clicks = context.createGain();
    this.clicks.gain.value = 0.126;
    this.clicks.connect(context.destination);
  }
  click(at: number, accent: boolean, level = 1): void {
    const c = this.context,
      t = Math.max(c.currentTime, at),
      oscillator = c.createOscillator(),
      gain = c.createGain();
    oscillator.frequency.value = accent ? 1300 : 1000;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.008);
    oscillator.connect(gain).connect(this.clicks);
    oscillator.start(t);
    oscillator.stop(t + 0.012);
    this.active.add(oscillator);
    oscillator.onended = () => {
      this.active.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
  }
  /** Build both waves ahead of the first note. */
  warm(): void {
    this.wave('piano');
    this.wave('guitar');
  }
  set volume(value: number) {
    this.out.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), this.context.currentTime, 0.02);
  }
  private wave(timbre: Timbre, hz = 0): PeriodicWave {
    const choir = isChoir(timbre) ? timbre : undefined,
      key = choir ? `${choir}:${Math.round(69 + 12 * Math.log2(hz / 440))}` : timbre;
    let wave = this.waves.get(key);
    if (!wave) {
      const harmonics =
        timbre === 'piano'
          ? [0, 1, 0.45, 0.28, 0.16, 0.1, 0.06, 0.04, 0.025]
          : timbre === 'guitar'
            ? [0, 1, 0.6, 0.45, 0.3, 0.22, 0.12, 0.08]
            : this.choirHarmonics(hz, choir === 'choir-ooh' ? 'ooh' : 'aah');
      wave = this.context.createPeriodicWave(new Float32Array(harmonics), new Float32Array(harmonics.length));
      this.waves.set(key, wave);
    }
    return wave;
  }
  /**
   * An additive vowel: every harmonic weighted by how close it lands to the chosen vowel's formants. A PeriodicWave
   * has no fixed pitch, so the wave is built per note and cached for that semitone.
   */
  private choirHarmonics(hz: number, vowel: 'aah' | 'ooh'): number[] {
    const size = 24,
      harmonics = new Array<number>(size + 1).fill(0);
    for (let n = 1; n <= size; n++) {
      const f = n * hz;
      let amp = 0.08 / n;
      for (const [centre, gain, width] of CHOIR_FORMANTS[vowel]) amp += gain / (1 + ((f - centre) / width) ** 2);
      harmonics[n] = amp / Math.sqrt(n);
    }
    const peak = Math.max(...harmonics);
    return peak > 0 ? harmonics.map((value) => value / peak) : harmonics;
  }
  play(midi: number, at: number, length: number, level = 0.7, timbre: Timbre = 'piano'): void {
    const { oscillator, gain, t } = this.voice(midi, at, level, timbre);
    gain.gain.setTargetAtTime(0, t + length, 0.06);
    oscillator.stop(t + length + (isChoir(timbre) ? 0.6 : 0.4));
  }
  /** A note that sounds until the returned release is called (a key held down). */
  hold(midi: number, level = 0.7, timbre: Timbre = 'piano'): () => void {
    const { oscillator, gain } = this.voice(midi, this.context.currentTime, level, timbre);
    oscillator.stop(this.context.currentTime + 30);
    return () => {
      const t = this.context.currentTime,
        g = gain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
      else {
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
      }
      g.setTargetAtTime(0, t, 0.06);
      try {
        oscillator.stop(t + 0.4);
      } catch {
        /* ended */
      }
    };
  }
  private voice(
    midi: number,
    at: number,
    level: number,
    timbre: Timbre,
  ): { oscillator: OscillatorNode; gain: GainNode; t: number } {
    const c = this.context,
      t = Math.max(c.currentTime, at),
      oscillator = c.createOscillator(),
      gain = c.createGain(),
      filter = c.createBiquadFilter(),
      choir = isChoir(timbre);
    const hz = 440 * 2 ** ((midi - 69) / 12),
      peak = 0.16 * level * Math.min(1.4, Math.max(0.55, 260 / hz) ** 0.25);
    oscillator.setPeriodicWave(this.wave(timbre, hz));
    oscillator.frequency.value = hz;
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(9000, hz * (timbre === 'piano' ? 6 : choir ? 5 : 8));
    const decay = timbre === 'piano' ? Math.max(0.35, 2.2 - (midi - 36) * 0.03) : choir ? 1.5 : 0.9,
      // A voice swells instead of being plucked.
      attack = choir ? 0.045 : 0.006;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    gain.gain.setTargetAtTime(peak * (choir ? 0.4 : 0.25), t + attack, decay);
    oscillator.connect(filter).connect(gain).connect(this.out);
    oscillator.start(t);
    this.active.add(oscillator);
    oscillator.onended = () => {
      this.active.delete(oscillator);
      oscillator.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    return { oscillator, gain, t };
  }
  stop(): void {
    for (const node of this.active)
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
    this.active.clear();
  }
}
