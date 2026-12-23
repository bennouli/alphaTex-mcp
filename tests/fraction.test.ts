import { describe, expect, it } from 'vitest';
import { Fraction, beatLength } from '#dist/engine/check/fraction.js';

describe('exact fractions', () => {
  it('reduces, adds, subtracts, multiplies and compares exactly', () => {
    expect(new Fraction(2, 4).toString()).toBe('1/2');
    expect(new Fraction(1, -2).toString()).toBe('-1/2');
    expect(new Fraction(0, 5).toString()).toBe('0/1');
    expect(new Fraction(1, 3).add(new Fraction(1, 6)).toString()).toBe('1/2');
    expect(new Fraction(1, 1).subtract(new Fraction(3, 4)).toString()).toBe('1/4');
    expect(new Fraction(1, 3).multiply(new Fraction(3)).compare(new Fraction(1))).toBe(0);
    expect(new Fraction(1, 3).compare(new Fraction(1, 2))).toBe(-1);
    expect(new Fraction(1, 2).compare(new Fraction(1, 3))).toBe(1);
  });

  it('refuses a zero denominator', () => {
    expect(() => new Fraction(1, 0)).toThrow(RangeError);
  });

  it('is written over a wanted denominator when that is exact, and reduced otherwise', () => {
    expect(new Fraction(3, 4).over(8)).toBe('6/8');
    expect(new Fraction(5, 4).over(4)).toBe('5/4');
    expect(new Fraction(11, 12).over(4)).toBe('11/12');
  });
});

describe('the length of one beat in whole notes', () => {
  const beat = (duration: number, dots = 0, tupletNumerator = -1, tupletDenominator = -1) => ({
    duration,
    dots,
    tupletNumerator,
    tupletDenominator,
  });

  it.each([
    ['a quarter', beat(4), '1/4'],
    ['a dotted quarter', beat(4, 1), '3/8'],
    ['a double-dotted quarter', beat(4, 2), '7/16'],
    ['an eighth triplet', beat(8, 0, 3, 2), '1/12'],
    ['two whole notes, which alphaTab stores as -2', beat(-2), '2/1'],
    ['four whole notes, which alphaTab stores as -4', beat(-4), '4/1'],
    ['a quarter under the fractional tuplet 3.5:2', beat(4, 0, 3.5, 2), '1/7'],
    ['a quarter under a tuplet written with an exponent, 1.5e-7:1', beat(4, 0, 1.5e-7, 1), '5000000/3'],
    ['a quarter under a tuplet of twenty digits', beat(4, 0, 1e20, 1), '1/400000000000000000000'],
    ['a quarter under a tuplet so large that JavaScript prints it with an exponent, 1e+21:1', beat(4, 0, 1e21, 1), '1/4000000000000000000000'],
  ])('%s', (_name, model, length) => {
    expect(beatLength(model)?.toString()).toBe(length);
  });

  it.each([
    ['a zero numerator', beat(4, 0, 0, 4)],
    ['a zero denominator', beat(4, 0, 3, 0)],
    ['a negative numerator', beat(4, 0, -3, 2)],
    ['a negative denominator', beat(4, 0, 3, -2)],
    ['a numerator of -1 beside a real denominator', beat(4, 0, -1, 2)],
    ['a denominator of -1 beside a real numerator', beat(4, 0, 3, -1)],
    ['a numerator that is no finite number', beat(4, 0, Number.POSITIVE_INFINITY, 2)],
    ['a denominator that is no number', beat(4, 0, 3, Number.NaN)],
  ])('has no length with %s in its tuplet', (_name, model) => {
    expect(beatLength(model)).toBeNull();
  });
});
