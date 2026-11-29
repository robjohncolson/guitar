import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  canAutoRepeat,
  DEFAULT_PIECE_ID,
  pieceMarkup,
  settingVisible,
  switchInstrumentTarget,
  transposeLabel,
  voiceRangeLabel,
} from '../src/piece/view';
import { LENIENCY } from '../src/piece/grade';
import { VOICE_TOLERANCES } from '../src/piece/voice-range';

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

describe('Stage instrument switcher', () => {
  const FOUNDATIONS = 'foundations',
    VOCAL = 'vocal-foundations',
    PIECE = 'gymnopedie-1',
    source = () => readFileSync(new URL('../src/piece/main.ts', import.meta.url), 'utf8');

  it('jumps one tap between the built-in courses and the last piece', () => {
    expect(switchInstrumentTarget('guitar', VOCAL, PIECE)).toEqual({ pack: FOUNDATIONS, instrument: 'guitar' });
    expect(switchInstrumentTarget('voice', FOUNDATIONS, PIECE)).toEqual({ pack: VOCAL, instrument: 'voice' });
    expect(switchInstrumentTarget('piano', FOUNDATIONS, 'moonlight')).toEqual({
      pack: 'moonlight',
      instrument: 'piano',
    });
    expect(switchInstrumentTarget('piano', VOCAL, 'moonlight')).toEqual({
      pack: 'moonlight',
      instrument: 'piano',
    });
    // Nothing remembered yet, or a built-in course was the last "piece": Gymnopédie No. 1.
    for (const last of ['', FOUNDATIONS, VOCAL])
      expect(switchInstrumentTarget('piano', FOUNDATIONS, last)).toEqual({
        pack: DEFAULT_PIECE_ID,
        instrument: 'piano',
      });
    // A built-in course already on its own instrument stays there.
    expect(switchInstrumentTarget('guitar', FOUNDATIONS, PIECE)).toEqual({ pack: FOUNDATIONS, instrument: 'guitar' });
    expect(switchInstrumentTarget('voice', VOCAL, PIECE)).toEqual({ pack: VOCAL, instrument: 'voice' });
  });

  it('switches instrument on the active piece without changing the piece', () => {
    for (const target of ['guitar', 'piano', 'voice'] as const)
      expect(switchInstrumentTarget(target, PIECE, 'moonlight')).toEqual({ pack: PIECE, instrument: target });
    expect(switchInstrumentTarget('guitar', 'my-song', '')).toEqual({ pack: 'my-song', instrument: 'guitar' });
  });

  it('puts the four pills above the HUD and outside the drawer', () => {
    const page = pieceMarkup(),
      group =
        '<div class="stage-inst" role="group" aria-label="Instrument"><button id="stage-inst-guitar" type="button" aria-pressed="false">Guitar</button><button id="stage-inst-piano" type="button" aria-pressed="true">Piano</button><button id="stage-inst-voice" type="button" aria-pressed="false">Singing</button><button id="stage-inst-choir" type="button" aria-pressed="false">Choir</button></div>',
      start = page.indexOf(group),
      hud = page.indexOf('<div class="hud">'),
      drawer = page.indexOf('<dialog id="piece-drawer"');
    expect(start).toBeGreaterThan(-1);
    expect(start).toBeLessThan(hud);
    expect(hud).toBeLessThan(drawer);
    expect(page.indexOf('stage-inst-', drawer)).toBe(-1);
  });

  it('never starts the microphone from the stage switcher', () => {
    const text = source(),
      sw = text.slice(text.indexOf('const stageSwitch ='), text.indexOf("el('stage-inst-guitar').onclick"));
    expect(sw).toContain('cancelVoiceCheck()');
    expect(sw).not.toMatch(/audio\.start|start\('practice'\)|startRangeCheck/);
    // The learner's own Start press stays the page's only range-check start.
    expect(text.match(/audio\.startRangeCheck\(/g) ?? []).toHaveLength(1);
    // Every pill is locked while a take runs, beside the drawer's own instrument buttons.
    const locked = text.slice(
      text.indexOf('if (lastRunning !== running)'),
      text.indexOf("disable('piece-card-hear'", text.indexOf('if (lastRunning !== running)')),
    );
    for (const id of ['stage-inst-guitar', 'stage-inst-piano', 'stage-inst-voice', 'stage-inst-choir'])
      expect(locked, id).toContain(`'${id}'`);
  });
});

describe('Singing controls', () => {
  const source = () => readFileSync(new URL('../src/piece/main.ts', import.meta.url), 'utf8');
  const block = (text: string, from: string, to: string) => {
    const a = text.indexOf(from);
    expect(a, `${from} is in main.ts`).toBeGreaterThan(-1);
    const b = text.indexOf(to, a);
    expect(b, `${to} follows ${from}`).toBeGreaterThan(a);
    return text.slice(a, b);
  };
  const page = pieceMarkup();

  it('offers Singing as an instrument with its own voice settings group', () => {
    expect(page).toContain('<button id="inst-voice" type="button" aria-pressed="false">Singing</button>');
    const group = page.slice(page.indexOf('<div id="voice-settings"'), page.indexOf('id="piece-goal"'));
    expect(group).toContain('data-inst="voice"');
    for (const id of ['voice-range', 'voice-range-check', 'voice-tolerance', 'voice-ref-tone'])
      expect(group, id).toContain(`id="${id}"`);
    expect(group).toContain('Quick range check');
    for (const preset of ['bass', 'baritone', 'tenor', 'alto', 'mezzo', 'soprano', 'custom'])
      expect(group, preset).toContain(`value="${preset}"`);
  });

  it.each([
    ['voice', 'voice', true],
    ['voice', 'piano', false],
    ['voice', 'guitar', false],
    ['piano', 'voice', false],
    ['guitar', 'voice', false],
  ] as const)('settingVisible(%s, %s) -> %s', (inst, instrument, visible) =>
    expect(settingVisible(inst, instrument)).toBe(visible),
  );

  it('reads a range and a transposition in the singer’s words', () => {
    expect(voiceRangeLabel(45, 65)).toBe('A2–F4');
    expect(voiceRangeLabel(65, 45)).toBe('A2–F4');
    expect(transposeLabel(0)).toBe('At written pitch');
    expect(transposeLabel(-3)).toBe('Transposed −3 semitones');
    expect(transposeLabel(1)).toBe('Transposed +1 semitone');
  });

  it('never opens the microphone by switching to Singing or opening the range check', () => {
    const text = source(),
      choose = block(text, 'const chooseCourse =', "el('inst-piano').onclick"),
      open = block(text, "el('voice-range-check').onclick", "el('voice-check-start').onclick"),
      start = block(text, 'function startVoiceCheck', 'function rangeCheckFrame');
    for (const [name, part] of [
      ['chooseCourse', choose],
      ['voice-range-check', open],
    ] as const) {
      expect(part, name).not.toContain('startRangeCheck');
      expect(part, name).not.toMatch(/audio\.start\(|start\('practice'\)/);
    }
    // The learner's own Start press is the only call in the page.
    expect(text.match(/audio\.startRangeCheck\(/g) ?? []).toHaveLength(1);
    expect(start).toContain('audio.startRangeCheck()');
  });

  it('keeps vocal tolerance out of the piano and guitar leniency', () => {
    const tolerance = block(
      source(),
      "el<HTMLSelectElement>('voice-tolerance').onchange",
      "el<HTMLInputElement>('voice-ref-tone').onchange",
    );
    expect(tolerance).toContain('audio.voiceToleranceCents = cents');
    expect(tolerance).not.toMatch(/LENIENCY|setLeniency|audio\.leniency/);
    expect(VOICE_TOLERANCES).toEqual({ relaxed: 50, standard: 35, strict: 20 });
    expect(LENIENCY.standard).toBe(1);
  });
});
