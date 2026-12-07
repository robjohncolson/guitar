import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  applyWizard,
  foundationsRunningClass,
  readFoundationsWizard,
  tunerMarks,
  wizardHtml,
  withFoundationsWizard,
  type FoundationsWizard,
} from '../src/piece/guitar-wizard';

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const DEFAULTS: FoundationsWizard = { done: false, pace: 'wait', step: 0 };
const NONE = [false, false, false, false, false, false];
const at = (step: number, pace: 'wait' | 'flow' = 'wait'): FoundationsWizard => ({ done: false, pace, step });

describe('readFoundationsWizard', () => {
  it('falls back to calm defaults for anything but a plain object', () => {
    for (const raw of [undefined, null, [], 'x', 3, true]) expect(readFoundationsWizard(raw)).toEqual(DEFAULTS);
  });

  it('keeps each field only on its own terms', () => {
    expect(readFoundationsWizard({ done: true, pace: 'flow', step: 2 })).toEqual({ done: true, pace: 'flow', step: 2 });
    expect(readFoundationsWizard({ done: 'yes', pace: 'fast', step: 9 })).toEqual(DEFAULTS);
    expect(readFoundationsWizard({ done: 'yes' })).toEqual(DEFAULTS);
    expect(readFoundationsWizard({ pace: 'fast' })).toEqual(DEFAULTS);
    expect(readFoundationsWizard({ step: 4 })).toEqual(DEFAULTS);
    expect(readFoundationsWizard({ step: 1.5 })).toEqual(DEFAULTS);
    for (const step of [0, 1, 2, 3]) expect(readFoundationsWizard({ step }).step).toBe(step);
  });
});

describe('withFoundationsWizard', () => {
  it('returns a new object and never mutates its input', () => {
    const prefs = { a: 1, foundations: { done: true, step: 9 } };
    const before = JSON.stringify(prefs);
    const next = withFoundationsWizard(prefs, { done: true, pace: 'flow', step: 3 });
    expect(JSON.stringify(prefs)).toBe(before);
    expect(next).not.toBe(prefs);
    expect(next.a).toBe(1);
    expect(next.foundations).toEqual({ done: true, pace: 'flow', step: 3 });
  });

  it('round-trips through the reader and refuses to store a bad wizard', () => {
    const good = withFoundationsWizard({}, { done: true, pace: 'flow', step: 2 });
    expect(readFoundationsWizard(good.foundations)).toEqual({ done: true, pace: 'flow', step: 2 });
    const bad = withFoundationsWizard({}, { done: true, pace: 'flow', step: 9 } as unknown as FoundationsWizard);
    expect(readFoundationsWizard(bad.foundations)).toEqual({ done: true, pace: 'flow', step: 0 });
  });
});

describe('applyWizard', () => {
  it('never mutates its state', () => {
    const state = at(1);
    const before = JSON.stringify(state);
    applyWizard(state, { type: 'next' });
    applyWizard(state, { type: 'begin' });
    applyWizard(state, { type: 'pace', pace: 'flow' });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('moves next up to the last step and keeps done as it was', () => {
    expect(applyWizard(at(0), { type: 'next' })).toEqual(at(1));
    expect(applyWizard(at(2), { type: 'next' })).toEqual(at(3));
    expect(applyWizard(at(3), { type: 'next' })).toEqual(at(3));
    expect(applyWizard({ ...at(2), done: true }, { type: 'next' })).toEqual({ ...at(3), done: true });
  });

  it('moves back down to the first step', () => {
    expect(applyWizard(at(2), { type: 'back' })).toEqual(at(1));
    expect(applyWizard(at(1), { type: 'back' })).toEqual(at(0));
    expect(applyWizard(at(0), { type: 'back' })).toEqual(at(0));
  });

  it('skips from the tune step only', () => {
    expect(applyWizard(at(1), { type: 'skip' })).toEqual(at(2));
    expect(applyWizard(at(0), { type: 'skip' })).toEqual(at(0));
    expect(applyWizard(at(2), { type: 'skip' })).toEqual(at(2));
    expect(applyWizard(at(3), { type: 'skip' })).toEqual(at(3));
  });

  it('takes either pace and moves on', () => {
    for (const pace of ['wait', 'flow'] as const)
      expect(applyWizard(at(1), { type: 'pace', pace })).toEqual({ done: false, pace, step: 3 });
  });

  it('marks the wizard done and lands on the last step for begin', () => {
    expect(applyWizard(at(2), { type: 'begin' })).toEqual({ done: true, pace: 'wait', step: 3 });
  });
});

describe('tunerMarks', () => {
  it('locks only A2 for a confident, in-tune reading', () => {
    expect(tunerMarks({ midi: 45, cents: 10, confidence: 0.9 })).toEqual([false, true, false, false, false, false]);
  });

  it('locks nothing when out of tune, unsure, unmatched or missing', () => {
    expect(tunerMarks({ midi: 45, cents: 30, confidence: 0.9 })).toEqual(NONE);
    expect(tunerMarks({ midi: 45, cents: 0, confidence: 0.2 })).toEqual(NONE);
    expect(tunerMarks({ midi: 84, cents: 0, confidence: 0.9 })).toEqual(NONE);
    expect(tunerMarks({ midi: null, cents: 0, confidence: 0.9 })).toEqual(NONE);
    expect(tunerMarks(undefined)).toEqual(NONE);
  });
});

describe('wizardHtml', () => {
  it('renders the headphones step', () => {
    const html = wizardHtml(at(0), NONE);
    expect(html).toContain('<section class="guitar-wizard" data-step="0" aria-label="Setup">');
    expect(html).toContain('<h2>Headphones</h2>');
    expect(html).toContain('<p>Wear headphones if you can.</p>');
    expect(html).toContain('<button type="button" class="wizard-next" data-wizard="next">Next</button>');
    expect(html).not.toContain('data-wizard="back"');
  });

  it('renders the quick tune step with six strings in order and the skip link', () => {
    const html = wizardHtml(at(1), [false, true, false, false, false, false]);
    expect(html).toContain('<h2>Quick tune</h2>');
    expect(html).toContain('<p>Strings bloom when they lock.</p>');
    expect(html).toContain('<li class="wizard-string">Low E</li>');
    expect(html).toContain('<li class="wizard-string locked">A</li>');
    expect(html).toContain('<li class="wizard-string">D</li>');
    expect(html).toContain('<li class="wizard-string">G</li>');
    expect(html).toContain('<li class="wizard-string">B</li>');
    expect(html).toContain('<li class="wizard-string">High E</li>');
    expect(html).toContain('data-wizard="skip">Skip, I\'m in tune</button>');
    expect(html).toContain('data-wizard="next">Next</button>');
    expect(html).toContain('data-wizard="back">Back</button>');
  });

  it('renders the practice style step with both pace cards', () => {
    const html = wizardHtml(at(2, 'flow'), NONE);
    expect(html).toContain('<h2>Practice style</h2>');
    expect(html).toContain(
      '<button type="button" class="wizard-pace" data-wizard="pace" data-pace="wait" aria-pressed="false">At my own pace</button>',
    );
    expect(html).toContain(
      '<button type="button" class="wizard-pace" data-wizard="pace" data-pace="flow" aria-pressed="true">In the groove</button>',
    );
  });

  it('renders the ready step and marks only the selected pace as pressed', () => {
    const html = wizardHtml(at(3), NONE);
    expect(html).toContain('<h2>Ready</h2>');
    expect(html).toContain('<p>Your current lesson is waiting.</p>');
    expect(html).toContain('<button type="button" class="wizard-begin" data-wizard="begin">Begin</button>');
    const wait = wizardHtml(at(2, 'wait'), NONE);
    expect(wait).toContain('data-pace="wait" aria-pressed="true"');
    expect(wait).toContain('data-pace="flow" aria-pressed="false"');
  });

  it('marks the current dot and offers Back after the first step', () => {
    const first = wizardHtml(at(0), NONE);
    expect(first).not.toContain('data-wizard="back"');
    expect((first.match(/aria-current="step"/g) ?? []).length).toBe(1);
    const second = wizardHtml(at(1), NONE);
    expect(second).toContain('data-wizard="back">Back</button>');
    expect((second.match(/aria-current="step"/g) ?? []).length).toBe(1);
    expect((second.match(/class="wizard-dot[ "]/g) ?? []).length).toBe(4);
  });

  it('never names a microphone or an audio API', () => {
    for (const step of [0, 1, 2, 3]) {
      const html = wizardHtml(at(step), NONE);
      for (const banned of ['getUserMedia', 'microphone', 'AudioContext']) expect(html).not.toContain(banned);
    }
  });
});

describe('foundationsRunningClass', () => {
  it('names the running class only when both are true', () => {
    expect(foundationsRunningClass(true, true)).toBe('foundations-running');
    expect(foundationsRunningClass(true, false)).toBe('');
    expect(foundationsRunningClass(false, true)).toBe('');
    expect(foundationsRunningClass(false, false)).toBe('');
  });
});

describe('the module stays pure and the stylesheet quiet', () => {
  it('never reaches the microphone, storage or the network', () => {
    const ts = source('src/piece/guitar-wizard.ts');
    for (const banned of ['getUserMedia', 'localStorage', 'audio.start', 'AudioContext'])
      expect(ts).not.toContain(banned);
  });

  it('keeps every display:none inside a foundations-running selector', () => {
    const css = source('src/piece/guitar-wizard.css');
    const hiding = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => /display\s*:\s*none/.test(m[2]));
    expect(hiding.length).toBeGreaterThan(0);
    for (const [, selector] of hiding) expect(selector).toContain('foundations-running');
  });

  it('never uses the red feedback colour', () => {
    expect(source('src/piece/guitar-wizard.css').toUpperCase()).not.toContain('#F2A7A7');
  });
});
