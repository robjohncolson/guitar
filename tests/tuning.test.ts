import { describe, expect, it } from 'vitest';
import {
  centsBetween,
  formatCents,
  midiTo12TetHz,
  nearestTunedString,
  presetById,
  tuneMidi,
  tunePreset,
} from '../src/music/tuning';

describe('tuning engine', () => {
  it('computes 12-TET baseline with zero deviation and custom A4 reference', () => {
    expect(midiTo12TetHz(69, 440)).toBeCloseTo(440, 6);
    expect(midiTo12TetHz(69, 432)).toBeCloseTo(432, 6);
    const standard = tunePreset(presetById('standard'), '12-tet', 4, 440);
    expect(standard).toHaveLength(6);
    expect(standard.map((s) => s.stringNumber)).toEqual([6, 5, 4, 3, 2, 1]);
    for (const s of standard) {
      expect(s.centsFromTet).toBeCloseTo(0, 6);
      expect(s.hz).toBeCloseTo(s.tetHz, 6);
      expect(s.ratioLabel).toBe('12-TET');
    }
  });

  it('calibrates DADGAD in Pythagorean tuning to exact fifths and octaves', () => {
    const dadgad = tunePreset(presetById('dadgad'), 'pythagorean', 2, 440);
    const [d2, a2, d3, g3, a3, d4] = dadgad;
    expect(d2.note).toBe('D2');
    expect(a2.note).toBe('A2');
    expect(g3.note).toBe('G3');
    // Pure octaves
    expect(d3.hz / d2.hz).toBeCloseTo(2, 8);
    expect(d4.hz / d3.hz).toBeCloseTo(2, 8);
    // Pure fifth (3:2 = +1.955 cents over 12-TET)
    expect(a2.hz / d2.hz).toBeCloseTo(1.5, 8);
    expect(a3.hz / d3.hz).toBeCloseTo(1.5, 8);
    expect(a2.centsFromTet).toBeCloseTo(1.955, 2);
    expect(a2.ratioLabel).toBe('3:2');
    // Pure fourth (4:3 = -1.955 cents under 12-TET)
    expect(g3.hz / d3.hz).toBeCloseTo(4 / 3, 8);
    expect(g3.centsFromTet).toBeCloseTo(-1.955, 2);
    expect(g3.ratioLabel).toBe('4:3');
  });

  it('contrasts Pythagorean and 5-Limit Just major thirds in Open D', () => {
    const openD = presetById('open-d');
    const pyth = tunePreset(openD, 'pythagorean', 2, 440);
    const just = tunePreset(openD, 'just-5', 2, 440);
    const fSharpPyth = pyth[3];
    const fSharpJust = just[3];
    expect(fSharpPyth.note).toBe('F♯3');
    expect(fSharpPyth.ratioLabel).toBe('81:64');
    expect(fSharpPyth.centsFromTet).toBeCloseTo(7.82, 2);
    expect(fSharpJust.ratioLabel).toBe('5:4');
    expect(fSharpJust.centsFromTet).toBeCloseTo(-13.69, 2);
    expect(fSharpJust.hz / just[2].hz).toBeCloseTo(1.25, 8);
  });

  it('handles negative/positive octave offsets relative to tonic anchor', () => {
    const c2Just = tuneMidi(36, 'just-5', 4, 440); // C2 relative to E tonic (minor 6th = 8:5)
    expect(c2Just.ratioLabel).toBe('8:5');
    expect(c2Just.centsFromTet).toBeCloseTo(13.69, 2);
  });

  it('finds the nearest tuned string and computes cent offsets', () => {
    const dadgad = tunePreset(presetById('dadgad'), 'pythagorean', 2, 440);
    const targetA2 = dadgad[1].hz;
    const slightlyFlat = targetA2 * 2 ** (-6 / 1200);
    const match = nearestTunedString(slightlyFlat, dadgad);
    expect(match).not.toBeNull();
    expect(match!.string.stringNumber).toBe(5);
    expect(match!.cents).toBeCloseTo(-6, 2);
    expect(nearestTunedString(0, dadgad)).toBeNull();
    expect(centsBetween(440, 440)).toBe(0);
    expect(formatCents(0)).toBe('0.0 ¢');
    expect(formatCents(1.96)).toBe('+2.0 ¢');
    expect(formatCents(-13.69)).toBe('−13.7 ¢');
  });
});
