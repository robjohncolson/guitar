import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { canAutoRepeat } from '../src/piece/view';

// Guardrail: the microphone is only ever opened by the learner's own Start practice press.
// Weak spots, bar loops, Repeat takes and Back to the step may load a range, never begin a take.
it('only lets Keyboard · MIDI repeat takes start the next take by themselves', () => {
  expect(canAutoRepeat(false)).toBe(false);
  expect(canAutoRepeat(true)).toBe(true);
});

it('never starts a take on its own from the weak-spot, bar-loop or back-to-step controls', () => {
  const source = readFileSync(new URL('../src/piece/main.ts', import.meta.url), 'utf8');
  const block = (from: string, to: string) => {
    const a = source.indexOf(from);
    expect(a, `${from} is in main.ts`).toBeGreaterThan(-1);
    const b = source.indexOf(to, a);
    expect(b, `${to} follows ${from}`).toBeGreaterThan(a);
    return source.slice(a, b);
  };
  for (const [from, to] of [
    ["el('today-list').onclick", 'function clearBpmError'],
    ["el('piece-loop-start').onclick", "el('piece-loop-stop').onclick"],
    ["if (what === 'back')", "if (what === 'next')"],
  ])
    expect(block(from, to), from).not.toMatch(/start\('practice'\)/);
  // And the repeat timer is guarded by the same pure decision.
  expect(block('function scheduleRepeat', 'function paintRange')).toMatch(/canAutoRepeat\(usingKeys\(\)\)/);
});
