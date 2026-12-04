import { outputDelay } from './context';

export type Polyrhythm = 'off' | '2' | '3' | '4' | '3:2' | '4:3' | '5:4' | '7:4';
export type AccentMode = 'downbeat' | 'backbeat' | 'none';

export interface RhythmConfig {
  bpm: number;
  beatsPerBar: number;
  accentMode: AccentMode;
  polyrhythm: Polyrhythm;
  polyVolume: number;
  dropChance: number;
  dropDownbeat: boolean;
  barsOn: number;
  barsOff: number;
  volume: number;
}

export interface RhythmTick {
  time: number;
  bar: number;
  beat: number;
  layer: 'primary' | 'poly';
  index: number;
  accent: boolean;
  muted: boolean;
  barSilent: boolean;
}

export interface RhythmState {
  running: boolean;
  bar: number;
  beat: number;
  beatProgress: number;
  barProgress: number;
  barSilent: boolean;
  polyPhase: number;
  polyCount: number;
  lastPrimaryMuted: boolean;
}

export function isBarSilent(barIndex: number, barsOn: number, barsOff: number): boolean {
  if (barsOff <= 0 || barsOn <= 0) return false;
  const cycle = barsOn + barsOff;
  return barIndex % cycle >= barsOn;
}

export function isAccentedBeat(beatIndex: number, beatsPerBar: number, mode: AccentMode): boolean {
  if (mode === 'none') return false;
  if (mode === 'downbeat') return beatIndex === 0;
  return beatsPerBar >= 4 ? beatIndex === 1 || beatIndex === 3 : beatIndex === Math.floor(beatsPerBar / 2);
}

export function polySpec(poly: Polyrhythm): { num: number; den: number; skipOnBeat: boolean } | null {
  switch (poly) {
    case 'off':
      return null;
    case '2':
      return { num: 2, den: 1, skipOnBeat: true };
    case '3':
      return { num: 3, den: 1, skipOnBeat: true };
    case '4':
      return { num: 4, den: 1, skipOnBeat: true };
    case '3:2':
      return { num: 3, den: 2, skipOnBeat: false };
    case '4:3':
      return { num: 4, den: 3, skipOnBeat: false };
    case '5:4':
      return { num: 5, den: 4, skipOnBeat: false };
    case '7:4':
      return { num: 7, den: 4, skipOnBeat: false };
  }
}

export function planWindowTicks(
  fromTime: number,
  toTime: number,
  startTime: number,
  config: RhythmConfig,
  rng: () => number = Math.random,
): RhythmTick[] {
  if (toTime <= fromTime || config.bpm <= 0 || config.beatsPerBar <= 0) return [];
  const period = 60 / config.bpm;
  const ticks: RhythmTick[] = [];

  const firstPrimary = Math.max(0, Math.ceil((fromTime - startTime - 1e-9) / period));
  const lastPrimary = Math.floor((toTime - startTime - 1e-9) / period);
  for (let idx = firstPrimary; idx <= lastPrimary; idx++) {
    const time = startTime + idx * period;
    if (time < fromTime - 1e-9 || time >= toTime - 1e-9) continue;
    const bar = Math.floor(idx / config.beatsPerBar);
    const beat = idx % config.beatsPerBar;
    const barSilent = isBarSilent(bar, config.barsOn, config.barsOff);
    const accent = isAccentedBeat(beat, config.beatsPerBar, config.accentMode);
    const canDrop = config.dropChance > 0 && (config.dropDownbeat || beat !== 0);
    const muted = barSilent || (canDrop && rng() < config.dropChance);
    ticks.push({ time, bar, beat, layer: 'primary', index: idx, accent, muted, barSilent });
  }

  const poly = polySpec(config.polyrhythm);
  if (poly) {
    const polyPeriod = (period * poly.den) / poly.num;
    const firstPoly = Math.max(0, Math.ceil((fromTime - startTime - 1e-9) / polyPeriod));
    const lastPoly = Math.floor((toTime - startTime - 1e-9) / polyPeriod);
    for (let idx = firstPoly; idx <= lastPoly; idx++) {
      if (poly.skipOnBeat && idx % poly.num === 0) continue;
      const time = startTime + idx * polyPeriod;
      if (time < fromTime - 1e-9 || time >= toTime - 1e-9) continue;
      const elapsedBeats = (time - startTime) / period;
      const bar = Math.floor((elapsedBeats + 1e-9) / config.beatsPerBar);
      const beat = Math.floor(elapsedBeats + 1e-9) % config.beatsPerBar;
      const barSilent = isBarSilent(bar, config.barsOn, config.barsOff);
      const canDrop = config.dropChance > 0 && (config.dropDownbeat || idx % poly.num !== 0);
      const muted = barSilent || (canDrop && rng() < config.dropChance);
      ticks.push({
        time,
        bar,
        beat,
        layer: 'poly',
        index: idx,
        accent: !poly.skipOnBeat && idx % poly.num === 0,
        muted,
        barSilent,
      });
    }
  }

  return ticks.sort((a, b) => a.time - b.time || (a.layer === 'primary' ? -1 : 1));
}

export function rhythmStateAt(
  now: number,
  startTime: number,
  config: RhythmConfig,
  running = true,
  lastPrimaryMuted = false,
): RhythmState {
  if (!running || now < startTime || config.bpm <= 0 || config.beatsPerBar <= 0) {
    return {
      running,
      bar: 0,
      beat: 0,
      beatProgress: 0,
      barProgress: 0,
      barSilent: false,
      polyPhase: 0,
      polyCount: polySpec(config.polyrhythm)?.num ?? 0,
      lastPrimaryMuted: false,
    };
  }
  const period = 60 / config.bpm;
  const totalBeats = (now - startTime) / period;
  const beatFloor = Math.floor(totalBeats);
  const bar = Math.floor(beatFloor / config.beatsPerBar);
  const beat = beatFloor % config.beatsPerBar;
  const beatProgress = totalBeats - beatFloor;
  const barProgress = (totalBeats - bar * config.beatsPerBar) / config.beatsPerBar;
  const barSilent = isBarSilent(bar, config.barsOn, config.barsOff);
  const poly = polySpec(config.polyrhythm);
  const polyPhase = poly ? ((totalBeats / poly.den) * poly.num) % poly.num : 0;
  return {
    running: true,
    bar,
    beat,
    beatProgress,
    barProgress,
    barSilent,
    polyPhase,
    polyCount: poly?.num ?? 0,
    lastPrimaryMuted,
  };
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class RhythmTransport {
  private timer?: number;
  private startTime = 0;
  private scheduledUntil = 0;
  private isRunning = false;
  private config!: RhythmConfig;
  private lastPrimaryMuted = false;
  private mutedMarks = new Map<number, boolean>();
  private activeNodes = new Set<AudioScheduledSourceNode>();

  constructor(readonly context: AudioContext) {}

  get running(): boolean {
    return this.isRunning;
  }

  start(config: RhythmConfig): void {
    this.stop();
    this.config = { ...config };
    const delay = outputDelay(this.context);
    const firstTick = this.context.currentTime + delay + 0.05;
    this.startTime = firstTick;
    this.scheduledUntil = firstTick;
    this.isRunning = true;
    this.lastPrimaryMuted = false;
    this.mutedMarks.clear();
    this.pump();
    this.timer = window.setInterval(() => this.pump(), 20);
  }

  update(config: RhythmConfig): void {
    const prev = this.config;
    this.config = { ...config };
    if (!this.isRunning) return;
    if (prev && prev.bpm !== config.bpm && prev.bpm > 0 && config.bpm > 0) {
      const now = this.context.currentTime + outputDelay(this.context);
      const elapsedBeats = Math.max(0, (now - this.startTime) / (60 / prev.bpm));
      this.startTime = now - elapsedBeats * (60 / config.bpm);
      this.scheduledUntil = Math.max(this.scheduledUntil, now);
    }
  }

  stop(): void {
    this.isRunning = false;
    if (this.timer !== undefined) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
    }
    this.activeNodes.clear();
    this.mutedMarks.clear();
    this.lastPrimaryMuted = false;
  }

  stateAt(clockNow: number): RhythmState {
    const state = rhythmStateAt(
      clockNow,
      this.startTime,
      this.config ?? {
        bpm: 80,
        beatsPerBar: 4,
        accentMode: 'downbeat',
        polyrhythm: 'off',
        polyVolume: 0.6,
        dropChance: 0,
        dropDownbeat: false,
        barsOn: 4,
        barsOff: 0,
        volume: 0.7,
      },
      this.isRunning,
      this.lastPrimaryMuted,
    );
    if (this.isRunning && this.config) {
      const idx = state.bar * this.config.beatsPerBar + state.beat;
      const marked = this.mutedMarks.get(idx);
      if (marked !== undefined) state.lastPrimaryMuted = marked;
    }
    return state;
  }

  private pump(): void {
    if (!this.isRunning) return;
    const c = this.context;
    const delay = outputDelay(c);
    const nowHeard = c.currentTime + delay;
    const lookahead = nowHeard + 0.12;
    if (lookahead <= this.scheduledUntil) return;
    const from = Math.max(this.scheduledUntil, nowHeard - 0.03);
    const ticks = planWindowTicks(from, lookahead, this.startTime, this.config);
    for (const tick of ticks) {
      if (tick.layer === 'primary') {
        this.mutedMarks.set(tick.index, tick.muted);
        if (this.mutedMarks.size > 64) {
          const oldest = this.mutedMarks.keys().next().value;
          if (oldest !== undefined) this.mutedMarks.delete(oldest);
        }
        this.lastPrimaryMuted = tick.muted;
      }
      if (tick.muted) continue;
      const scheduleAt = tick.time - delay;
      if (scheduleAt < c.currentTime - 0.03) continue;
      this.trigger(Math.max(c.currentTime, scheduleAt), tick);
    }
    this.scheduledUntil = lookahead;
  }

  private trigger(at: number, tick: RhythmTick): void {
    const c = this.context;
    const vol = clamp01(this.config.volume);
    if (vol <= 0) return;

    if (tick.layer === 'poly') {
      const polyVol = vol * clamp01(this.config.polyVolume) * (tick.accent ? 0.42 : 0.3);
      if (polyVol <= 0.001) return;
      const osc = c.createOscillator();
      const filter = c.createBiquadFilter();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(tick.accent ? 620 : 520, at);
      osc.frequency.exponentialRampToValueAtTime(340, at + 0.024);
      filter.type = 'bandpass';
      filter.frequency.value = 680;
      filter.Q.value = 2.1;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(polyVol, at + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.028);
      osc.connect(filter).connect(gain).connect(c.destination);
      osc.start(at);
      osc.stop(at + 0.034);
      this.track(osc, () => {
        filter.disconnect();
        gain.disconnect();
      });
      return;
    }

    // Organic primary drum/wood tone: warm frame-drum body on accent, soft woodblock on regular beats.
    const body = c.createOscillator();
    const bodyGain = c.createGain();
    body.type = 'triangle';
    if (tick.accent) {
      body.frequency.setValueAtTime(220, at);
      body.frequency.exponentialRampToValueAtTime(112, at + 0.05);
      bodyGain.gain.setValueAtTime(0.0001, at);
      bodyGain.gain.linearRampToValueAtTime(vol * 0.55, at + 0.002);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.065);
    } else {
      body.frequency.setValueAtTime(360, at);
      body.frequency.exponentialRampToValueAtTime(255, at + 0.028);
      bodyGain.gain.setValueAtTime(0.0001, at);
      bodyGain.gain.linearRampToValueAtTime(vol * 0.35, at + 0.002);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.036);
    }
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = tick.accent ? 900 : 1200;
    body.connect(filter).connect(bodyGain).connect(c.destination);
    body.start(at);
    body.stop(at + (tick.accent ? 0.072 : 0.042));
    this.track(body, () => {
      filter.disconnect();
      bodyGain.disconnect();
    });
  }

  private track(node: AudioScheduledSourceNode, cleanup: () => void): void {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
      node.disconnect();
      cleanup();
    };
  }
}
