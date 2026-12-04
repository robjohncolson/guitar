import { droneRootMidi } from '../music/intervals';
import { tuneMidi, type Temperament } from '../music/tuning';

export interface DroneConfig {
  tonicPc: number;
  temperament: Temperament;
  a4Hz: number;
  fifth: boolean;
  sub: boolean;
  third: boolean;
  /** 0..1 lowpass cutoff tilt (warmth). */
  warmth: number;
  /** 0..1 wooden formant resonance (body). */
  body: number;
  /** 0..1 chorus detune; 0 = mathematically pure beatless reference. */
  shimmer: number;
  /** 0..1 output volume. */
  volume: number;
}

interface DroneVoiceNodes {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  gain: GainNode;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class DroneEngine {
  private wave?: PeriodicWave;
  private lowpass?: BiquadFilterNode;
  private formant?: BiquadFilterNode;
  private formantGain?: GainNode;
  private master?: GainNode;
  private voices?: {
    root: DroneVoiceNodes;
    fifth: DroneVoiceNodes;
    sub: DroneVoiceNodes;
    third: DroneVoiceNodes;
  };
  private referenceVoice?: { osc: OscillatorNode; filter: BiquadFilterNode; gain: GainNode };
  private transientVoices = new Set<AudioScheduledSourceNode>();
  private running = false;
  private stopTimer?: number;

  constructor(readonly context: AudioContext) {}

  get active(): boolean {
    return this.running;
  }

  private getWave(): PeriodicWave {
    if (!this.wave) {
      const real = new Float32Array([0, 1, 0.52, 0.34, 0.22, 0.14, 0.08, 0.05, 0.03]);
      const imag = new Float32Array(real.length);
      this.wave = this.context.createPeriodicWave(real, imag);
    }
    return this.wave;
  }

  currentPartials(config: DroneConfig): { label: string; hz: number; ratioLabel: string }[] {
    const rootMidi = droneRootMidi(config.tonicPc);
    const root = tuneMidi(rootMidi, config.temperament, config.tonicPc, config.a4Hz);
    const list = [{ label: `Root ${root.note}`, hz: root.hz, ratioLabel: root.ratioLabel }];
    if (config.fifth) {
      const fifth = tuneMidi(rootMidi + 7, config.temperament, config.tonicPc, config.a4Hz);
      list.push({ label: `5th ${fifth.note}`, hz: fifth.hz, ratioLabel: fifth.ratioLabel });
    }
    if (config.sub) {
      const sub = tuneMidi(rootMidi - 12, config.temperament, config.tonicPc, config.a4Hz);
      list.push({ label: `Sub ${sub.note}`, hz: sub.hz, ratioLabel: '1:2' });
    }
    if (config.third) {
      const third = tuneMidi(rootMidi + 16, config.temperament, config.tonicPc, config.a4Hz);
      list.push({ label: `3rd ${third.note}`, hz: third.hz, ratioLabel: third.ratioLabel });
    }
    return list;
  }

  private createPair(hz: number, gainValue: number, destA: AudioNode, destB: AudioNode): DroneVoiceNodes {
    const c = this.context;
    const wave = this.getWave();
    const oscA = c.createOscillator();
    const oscB = c.createOscillator();
    const gain = c.createGain();
    oscA.setPeriodicWave(wave);
    oscB.setPeriodicWave(wave);
    oscA.frequency.value = hz;
    oscB.frequency.value = hz;
    gain.gain.value = gainValue;
    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(destA);
    gain.connect(destB);
    oscA.start();
    oscB.start();
    return { oscA, oscB, gain };
  }

  start(config: DroneConfig): void {
    if (this.stopTimer !== undefined) {
      clearTimeout(this.stopTimer);
      this.stopTimer = undefined;
    }
    if (this.running && this.voices) {
      this.update(config);
      return;
    }
    const c = this.context;
    const now = c.currentTime;
    const lowpass = c.createBiquadFilter();
    lowpass.type = 'lowpass';
    const formant = c.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 320;
    formant.Q.value = 1.6;
    const formantGain = c.createGain();
    const master = c.createGain();
    master.gain.setValueAtTime(0.0001, now);

    lowpass.connect(master);
    formant.connect(formantGain).connect(master);
    master.connect(c.destination);

    const rootMidi = droneRootMidi(config.tonicPc);
    const rootHz = tuneMidi(rootMidi, config.temperament, config.tonicPc, config.a4Hz).hz;
    const fifthHz = tuneMidi(rootMidi + 7, config.temperament, config.tonicPc, config.a4Hz).hz;
    const subHz = rootHz / 2;
    const thirdHz = tuneMidi(rootMidi + 16, config.temperament, config.tonicPc, config.a4Hz).hz;

    this.lowpass = lowpass;
    this.formant = formant;
    this.formantGain = formantGain;
    this.master = master;
    this.voices = {
      root: this.createPair(rootHz, 0.34, lowpass, formant),
      fifth: this.createPair(fifthHz, config.fifth ? 0.22 : 0, lowpass, formant),
      sub: this.createPair(subHz, config.sub ? 0.24 : 0, lowpass, formant),
      third: this.createPair(thirdHz, config.third ? 0.14 : 0, lowpass, formant),
    };
    this.running = true;
    this.update(config);
    master.gain.setTargetAtTime(clamp01(config.volume) * 0.45, now, 0.06);
  }

  update(config: DroneConfig): void {
    if (!this.running || !this.voices || !this.lowpass || !this.formantGain || !this.master) return;
    const c = this.context;
    const now = c.currentTime;
    const tau = 0.06;
    const rootMidi = droneRootMidi(config.tonicPc);
    const rootHz = tuneMidi(rootMidi, config.temperament, config.tonicPc, config.a4Hz).hz;
    const fifthHz = tuneMidi(rootMidi + 7, config.temperament, config.tonicPc, config.a4Hz).hz;
    const subHz = rootHz / 2;
    const thirdHz = tuneMidi(rootMidi + 16, config.temperament, config.tonicPc, config.a4Hz).hz;
    const detune = clamp01(config.shimmer) * 3.5;

    const applyPair = (pair: DroneVoiceNodes, hz: number, level: number) => {
      pair.oscA.frequency.setTargetAtTime(hz, now, tau);
      pair.oscB.frequency.setTargetAtTime(hz, now, tau);
      pair.oscA.detune.setTargetAtTime(-detune, now, tau);
      pair.oscB.detune.setTargetAtTime(detune, now, tau);
      pair.gain.gain.setTargetAtTime(level, now, tau);
    };

    applyPair(this.voices.root, rootHz, 0.34);
    applyPair(this.voices.fifth, fifthHz, config.fifth ? 0.22 : 0);
    applyPair(this.voices.sub, subHz, config.sub ? 0.24 : 0);
    applyPair(this.voices.third, thirdHz, config.third ? 0.14 : 0);

    const warmth = clamp01(config.warmth);
    const body = clamp01(config.body);
    this.lowpass.frequency.setTargetAtTime(220 * (2800 / 220) ** warmth, now, tau);
    this.lowpass.Q.setTargetAtTime(0.7 + body * 3.5, now, tau);
    this.formantGain.gain.setTargetAtTime(body * 0.45, now, tau);
    this.master.gain.setTargetAtTime(clamp01(config.volume) * 0.45, now, tau);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    const master = this.master;
    const voices = this.voices;
    const lowpass = this.lowpass;
    const formant = this.formant;
    const formantGain = this.formantGain;
    this.master = undefined;
    this.voices = undefined;
    this.lowpass = undefined;
    this.formant = undefined;
    this.formantGain = undefined;
    if (!master || !voices) return;
    const now = this.context.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.setTargetAtTime(0, now, 0.035);
    } catch {
      /* ignore */
    }
    this.stopTimer = window.setTimeout(() => {
      for (const pair of Object.values(voices)) {
        for (const osc of [pair.oscA, pair.oscB]) {
          try {
            osc.stop();
          } catch {
            /* stopped */
          }
          osc.disconnect();
        }
        pair.gain.disconnect();
      }
      lowpass?.disconnect();
      formant?.disconnect();
      formantGain?.disconnect();
      master.disconnect();
      this.stopTimer = undefined;
    }, 180);
  }

  playReference(hz: number, mode: 'pluck' | 'hold' = 'pluck', volume = 0.4): void {
    if (hz <= 0 || !Number.isFinite(hz)) return;
    this.stopReference();
    const c = this.context;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    osc.setPeriodicWave(this.getWave());
    osc.frequency.value = hz;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5200, hz * 8), now);
    const peak = 0.24 * clamp01(volume);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    osc.connect(filter).connect(gain).connect(c.destination);
    osc.start(now);

    if (mode === 'pluck') {
      filter.frequency.exponentialRampToValueAtTime(Math.max(280, hz * 2.4), now + 1.8);
      gain.gain.setTargetAtTime(0.0001, now + 0.04, 0.65);
      osc.stop(now + 2.7);
      this.transientVoices.add(osc);
      osc.onended = () => {
        this.transientVoices.delete(osc);
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    } else {
      this.referenceVoice = { osc, filter, gain };
      osc.onended = () => {
        if (this.referenceVoice?.osc === osc) this.referenceVoice = undefined;
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
  }

  stopReference(): void {
    const active = this.referenceVoice;
    if (!active) return;
    this.referenceVoice = undefined;
    const now = this.context.currentTime;
    try {
      active.gain.gain.cancelScheduledValues(now);
      active.gain.gain.setValueAtTime(active.gain.gain.value, now);
      active.gain.gain.setTargetAtTime(0, now, 0.04);
      active.osc.stop(now + 0.2);
    } catch {
      /* already stopped */
    }
  }

  playInterval(hz: number, duration = 2.2, volume = 0.36): void {
    if (hz <= 0 || !Number.isFinite(hz)) return;
    const c = this.context;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    osc.setPeriodicWave(this.getWave());
    osc.frequency.value = hz;
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(3600, hz * 4.5);
    const peak = 0.22 * clamp01(volume);
    const holdUntil = now + Math.max(0.4, duration - 0.35);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.06);
    gain.gain.setTargetAtTime(peak * 0.72, now + 0.06, 0.35);
    gain.gain.setTargetAtTime(0, holdUntil, 0.12);
    osc.connect(filter).connect(gain).connect(c.destination);
    osc.start(now);
    osc.stop(holdUntil + 0.55);
    this.transientVoices.add(osc);
    osc.onended = () => {
      this.transientVoices.delete(osc);
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  stopAll(): void {
    this.stop();
    this.stopReference();
    for (const node of this.transientVoices) {
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
    }
    this.transientVoices.clear();
  }
}
