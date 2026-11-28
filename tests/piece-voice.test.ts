import { expect, it } from 'vitest';
import { PieceVoice } from '../src/piece/voice';

/** A recording AudioParam: remembers every scheduling call so a test can check when a note was placed. */
class Param {
  value = 0;
  calls: { method: string; args: number[] }[] = [];
  setValueAtTime(...args: number[]): void {
    this.calls.push({ method: 'setValueAtTime', args });
  }
  linearRampToValueAtTime(...args: number[]): void {
    this.calls.push({ method: 'linearRampToValueAtTime', args });
  }
  exponentialRampToValueAtTime(...args: number[]): void {
    this.calls.push({ method: 'exponentialRampToValueAtTime', args });
  }
  setTargetAtTime(...args: number[]): void {
    this.calls.push({ method: 'setTargetAtTime', args });
  }
  cancelScheduledValues(...args: number[]): void {
    this.calls.push({ method: 'cancelScheduledValues', args });
  }
  cancelAndHoldAtTime(...args: number[]): void {
    this.calls.push({ method: 'cancelAndHoldAtTime', args });
  }
}

class FakeGain {
  gain = new Param();
  disconnected = 0;
  connect(node: unknown): unknown {
    return node;
  }
  disconnect(): void {
    this.disconnected++;
  }
}

class FakeFilter {
  type = '';
  frequency = new Param();
  disconnected = 0;
  connect(node: unknown): unknown {
    return node;
  }
  disconnect(): void {
    this.disconnected++;
  }
}

class FakeOscillator {
  frequency = new Param();
  onended: (() => void) | undefined;
  started: number[] = [];
  stopCalls: (number | undefined)[] = [];
  disconnected = 0;
  private ended = false;
  connect(node: unknown): unknown {
    return node;
  }
  setPeriodicWave(): void {}
  start(at: number): void {
    this.started.push(at);
  }
  stop(at?: number): void {
    this.stopCalls.push(at);
    if (this.ended) throw new Error('already stopped');
    this.ended = true;
  }
  disconnect(): void {
    this.disconnected++;
  }
}

class FakeContext {
  currentTime = 10;
  destination = {};
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  filters: FakeFilter[] = [];
  waves = 0;
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createBiquadFilter() {
    const filter = new FakeFilter();
    this.filters.push(filter);
    return filter;
  }
  createPeriodicWave() {
    this.waves++;
    return {};
  }
}

const voice = () => {
  const context = new FakeContext(),
    piece = new PieceVoice(context as unknown as AudioContext);
  return { context, piece };
};
const param = (p: Param, method: string) => p.calls.filter((c) => c.method === method);

it('places a note on the clock and disconnects it when it ends', () => {
  const { context, piece } = voice();
  piece.play(69, 5, 1, 0.7, 'piano');
  const [oscillator] = context.oscillators,
    noteGain = context.gains[2],
    filter = context.filters[0];
  // The requested time is in the past (currentTime is 10), so it starts now.
  expect(oscillator.started).toEqual([10]);
  expect(oscillator.stopCalls).toEqual([11.4]);
  expect(oscillator.frequency.value).toBeCloseTo(440, 9);
  expect(filter.type).toBe('lowpass');
  expect(param(noteGain.gain, 'setTargetAtTime').at(-1)!.args).toEqual([0, 11, 0.06]);
  oscillator.onended!();
  expect([oscillator.disconnected, filter.disconnected, noteGain.disconnected]).toEqual([1, 1, 1]);
});

it('stops every sounding note once and forgets them', () => {
  const { context, piece } = voice();
  piece.play(60, 10, 1);
  piece.click(10, true);
  const oscillators = [...context.oscillators];
  piece.stop();
  expect(oscillators.map((o) => o.stopCalls.length)).toEqual([2, 2]);
  for (const o of oscillators) o.onended!();
  piece.stop();
  expect(oscillators.map((o) => o.stopCalls.length)).toEqual([2, 2]);
});

it('holds a note until its release, then fades it', () => {
  const { context, piece } = voice();
  const release = piece.hold(69, 0.5, 'guitar');
  const [oscillator] = context.oscillators,
    gain = context.gains[2];
  expect(oscillator.stopCalls).toEqual([40]);
  release();
  expect(param(gain.gain, 'cancelAndHoldAtTime')).toHaveLength(1);
  expect(param(gain.gain, 'setTargetAtTime').at(-1)!.args).toEqual([0, 10, 0.06]);
  expect(oscillator.stopCalls).toEqual([40, 10.4]);
});

it('accented and plain clicks use the trainer metronome pitches', () => {
  const { context, piece } = voice();
  piece.click(10, true);
  piece.click(10, false);
  expect(context.oscillators.map((o) => o.frequency.value)).toEqual([1300, 1000]);
  expect(context.oscillators.map((o) => o.stopCalls[0])).toEqual([10.012, 10.012]);
});

it('builds each timbre once and clamps the demo volume', () => {
  const { context, piece } = voice();
  piece.warm();
  piece.warm();
  piece.play(60, 10, 1, 0.5, 'guitar');
  expect(context.waves).toBe(2);
  piece.volume = 3;
  expect(param(context.gains[0].gain, 'setTargetAtTime').at(-1)!.args[0]).toBe(1);
  piece.volume = -1;
  expect(param(context.gains[0].gain, 'setTargetAtTime').at(-1)!.args[0]).toBe(0);
});
