import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { accentFor, canvasPalette, DARK_THEME, type Instrument } from '../src/piece/theme';
import { contrastRatio, VERDICT } from '../src/piece/view';

const AA = 4.5;
const INSTRUMENTS: Instrument[] = ['guitar', 'piano', 'voice'];
const SURFACES = [
  ['bg', DARK_THEME.bg],
  ['surface', DARK_THEME.surface],
  ['raised', DARK_THEME.raised],
] as const;
const FILLS = [
  ['accent guitar', DARK_THEME.accentGuitar],
  ['accent piano', DARK_THEME.accentPiano],
  ['accent singing', DARK_THEME.accentSinging],
  ['clean', DARK_THEME.clean],
  ['close', DARK_THEME.close],
  ['missed', DARK_THEME.missed],
] as const;

describe('design token contrast', () => {
  it.each(SURFACES)('keeps body text and muted text readable on %s', (name, background) => {
    expect(contrastRatio(DARK_THEME.text, background), `text on ${name}`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(DARK_THEME.muted, background), `muted on ${name}`).toBeGreaterThanOrEqual(AA);
  });

  it.each(INSTRUMENTS)('keeps the %s accent readable on both dark surfaces', (instrument) => {
    const accent = accentFor(instrument);
    expect(contrastRatio(accent, DARK_THEME.bg), `${instrument} on bg`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(accent, DARK_THEME.surface), `${instrument} on surface`).toBeGreaterThanOrEqual(AA);
  });

  it.each(['clean', 'close', 'missed'] as const)('keeps the %s feedback colour readable', (key) => {
    expect(contrastRatio(DARK_THEME[key], DARK_THEME.bg), `${key} on bg`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(DARK_THEME[key], DARK_THEME.surface), `${key} on surface`).toBeGreaterThanOrEqual(AA);
  });

  it.each(FILLS)('puts dark ink on the %s pastel fill', (_name, fill) => {
    expect(contrastRatio(DARK_THEME.onFill, fill), `onFill on ${fill}`).toBeGreaterThanOrEqual(AA);
  });

  it.each(Object.entries(VERDICT))('keeps the %s verdict readable on both dark surfaces', (verdict, colour) => {
    expect(contrastRatio(colour, DARK_THEME.bg), `${verdict} on bg`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(colour, DARK_THEME.surface), `${verdict} on surface`).toBeGreaterThanOrEqual(AA);
  });
});

describe('theme tokens', () => {
  it('matches the exact tokens declared in src/styles.css', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').toLowerCase();
    const tokens = {
      bg: DARK_THEME.bg,
      surface: DARK_THEME.surface,
      raised: DARK_THEME.raised,
      line: DARK_THEME.line,
      outline: DARK_THEME.outline,
      text: DARK_THEME.text,
      muted: DARK_THEME.muted,
      'accent-guitar': DARK_THEME.accentGuitar,
      'accent-piano': DARK_THEME.accentPiano,
      'accent-singing': DARK_THEME.accentSinging,
      'feedback-clean': DARK_THEME.clean,
      'feedback-close': DARK_THEME.close,
      'feedback-missed': DARK_THEME.missed,
      'on-fill': DARK_THEME.onFill,
    };
    for (const [name, value] of Object.entries(tokens))
      expect(css, `--${name}`).toContain(`--${name}: ${value.toLowerCase()}`);
  });

  it('gives each instrument its own accent and keeps hands and feedback shared', () => {
    expect(new Set(INSTRUMENTS.map(accentFor)).size).toBe(3);
    for (const instrument of INSTRUMENTS) {
      const palette = canvasPalette(instrument);
      expect(palette.accent).toBe(accentFor(instrument));
      expect(palette.handL).toBe(DARK_THEME.accentPiano);
      expect(palette.handR).toBe(DARK_THEME.clean);
      expect(palette.clean).toBe(DARK_THEME.clean);
      expect(palette.onFill).toBe(DARK_THEME.onFill);
    }
    expect(accentFor('guitar')).toBe('#F4B393');
    expect(accentFor('piano')).toBe('#A5B4FC');
    expect(accentFor('voice')).toBe('#C4A7E7');
  });
});

describe('secondary stylesheets', () => {
  // Every sheet the page ships (hud, stage, styles, journey, add-panel, reader) reads the shared tokens.
  const sheets = readdirSync(new URL('../src/piece/', import.meta.url))
    .filter((name) => name.endsWith('.css'))
    .map(
      (name) => [name, readFileSync(new URL(`../src/piece/${name}`, import.meta.url), 'utf8').toLowerCase()] as const,
    );

  it('ships at least the sheets this check knows about', () => {
    expect(sheets.map(([name]) => name)).toEqual(
      expect.arrayContaining(['hud.css', 'stage.css', 'styles.css', 'journey.css', 'add-panel.css', 'reader.css']),
    );
  });

  it('leaves no legacy green hex literals in any piece stylesheet', () => {
    const legacy = [
      '#131715',
      '#19211c',
      '#212823',
      '#c8d8a7',
      '#3a493c',
      '#86d29a',
      '#bdcf91',
      '#5b6d58',
      '#8a9a83',
      '#414941',
      '#303c33',
      '#182218',
      '#141b16',
    ];
    for (const [name, css] of sheets)
      for (const hex of legacy) expect(css, `${name} still uses ${hex}`).not.toContain(hex);
  });
});
