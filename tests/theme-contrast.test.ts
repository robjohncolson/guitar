import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import {
  accentFor,
  canvasPalette,
  DARK_THEME,
  LIGHT_THEME,
  THEMES,
  type Instrument,
  type Theme,
  type ThemeName,
} from '../src/piece/theme';
import { contrastRatio, VERDICT } from '../src/piece/view';

const AA = 4.5;
const INSTRUMENTS: Instrument[] = ['guitar', 'piano', 'voice'];
const THEME_ENTRIES = Object.entries(THEMES) as [ThemeName, Theme][];

const surfaces = (theme: Theme) =>
  [
    ['bg', theme.bg],
    ['surface', theme.surface],
    ['raised', theme.raised],
  ] as const;

const fills = (theme: Theme) =>
  [
    ['accent guitar', theme.accentGuitar],
    ['accent piano', theme.accentPiano],
    ['accent singing', theme.accentSinging],
    ['clean', theme.clean],
    ['close', theme.close],
    ['missed', theme.missed],
  ] as const;

describe.each(THEME_ENTRIES)('%s theme contrast', (_name, theme) => {
  it.each(surfaces(theme))('keeps body text and muted text readable on %s', (surface, background) => {
    expect(contrastRatio(theme.text, background), `text on ${surface}`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(theme.muted, background), `muted on ${surface}`).toBeGreaterThanOrEqual(AA);
  });

  it.each(INSTRUMENTS)('keeps the %s accent readable on both surfaces', (instrument) => {
    const accent = accentFor(instrument, theme);
    expect(contrastRatio(accent, theme.bg), `${instrument} on bg`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(accent, theme.surface), `${instrument} on surface`).toBeGreaterThanOrEqual(AA);
  });

  it.each(['clean', 'close', 'missed'] as const)('keeps the %s feedback colour readable', (key) => {
    expect(contrastRatio(theme[key], theme.bg), `${key} on bg`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(theme[key], theme.surface), `${key} on surface`).toBeGreaterThanOrEqual(AA);
  });

  it.each(fills(theme))('puts the theme ink on the %s fill', (_fill, fill) => {
    expect(contrastRatio(theme.onFill, fill), `onFill on ${fill}`).toBeGreaterThanOrEqual(AA);
  });
});

describe('canvas verdicts', () => {
  // The lane canvas keeps the dark palette in both page themes, so its verdict colours are checked against it.
  it.each(Object.entries(VERDICT))('keeps the %s verdict readable on both canvas surfaces', (verdict, colour) => {
    expect(contrastRatio(colour, DARK_THEME.bg), `${verdict} on bg`).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(colour, DARK_THEME.surface), `${verdict} on surface`).toBeGreaterThanOrEqual(AA);
  });
});

describe('theme tokens', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').toLowerCase();

  it('matches the exact dark tokens declared in :root', () => {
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

  it('matches the exact light tokens declared under [data-theme="light"]', () => {
    const tokens = {
      bg: LIGHT_THEME.bg,
      surface: LIGHT_THEME.surface,
      raised: LIGHT_THEME.raised,
      line: LIGHT_THEME.line,
      outline: LIGHT_THEME.outline,
      text: LIGHT_THEME.text,
      muted: LIGHT_THEME.muted,
      'accent-guitar': LIGHT_THEME.accentGuitar,
      'accent-piano': LIGHT_THEME.accentPiano,
      'accent-singing': LIGHT_THEME.accentSinging,
      'feedback-clean': LIGHT_THEME.clean,
      'feedback-close': LIGHT_THEME.close,
      'feedback-missed': LIGHT_THEME.missed,
      'on-fill': LIGHT_THEME.onFill,
    };
    expect(css).toContain("[data-theme='light']");
    for (const [name, value] of Object.entries(tokens))
      expect(css, `--${name}`).toContain(`--${name}: ${value.toLowerCase()}`);
    expect(css).toContain('color-scheme: light');
  });

  it('gives both themes the same token names', () => {
    expect(Object.keys(LIGHT_THEME).sort()).toEqual(Object.keys(DARK_THEME).sort());
  });

  it('gives each instrument its own accent in both themes', () => {
    for (const [name, theme] of THEME_ENTRIES) {
      expect(new Set(INSTRUMENTS.map((instrument) => accentFor(instrument, theme))).size, name).toBe(3);
      expect(accentFor('guitar', theme)).toBe(theme.accentGuitar);
      expect(accentFor('piano', theme)).toBe(theme.accentPiano);
      expect(accentFor('voice', theme)).toBe(theme.accentSinging);
    }
    expect(accentFor('guitar')).toBe('#F4B393');
    expect(accentFor('piano')).toBe('#A5B4FC');
    expect(accentFor('voice')).toBe('#C4A7E7');
    expect(accentFor('guitar', LIGHT_THEME)).toBe('#8A4B2A');
  });

  it('builds the canvas palette from whichever theme is asked for', () => {
    for (const instrument of INSTRUMENTS) {
      const palette = canvasPalette(instrument, LIGHT_THEME);
      expect(palette.bg).toBe(LIGHT_THEME.bg);
      expect(palette.surface).toBe(LIGHT_THEME.surface);
      expect(palette.text).toBe(LIGHT_THEME.text);
      expect(palette.accent).toBe(accentFor(instrument, LIGHT_THEME));
      expect(palette.handL).toBe(LIGHT_THEME.accentPiano);
      expect(palette.handR).toBe(LIGHT_THEME.clean);
      expect(palette.onFill).toBe(LIGHT_THEME.onFill);
    }
    expect(canvasPalette('piano').bg).toBe(DARK_THEME.bg);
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
