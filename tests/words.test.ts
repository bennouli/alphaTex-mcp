import { describe, expect, it } from 'vitest';
import { andList, barRange, capitalised, counted, orList, shortened } from '#dist/engine/check/words.js';

describe('a number of things', () => {
  it('takes the plural for every number but one', () => {
    expect([0, 1, 2, 11].map((count) => counted(count, 'bar'))).toEqual(['0 bars', '1 bar', '2 bars', '11 bars']);
  });
});

describe('a written value in a message', () => {
  it('is quoted whole up to 40 characters', () => {
    expect(shortened('Kazoo')).toBe('Kazoo');
    expect(shortened('')).toBe('');
    expect(shortened('a'.repeat(40))).toBe('a'.repeat(40));
  });

  it('is cut after 40 characters, with a mark that says so', () => {
    expect(shortened('a'.repeat(41))).toBe('a'.repeat(40) + '...(cut)');
    expect(shortened('abcdefghij'.repeat(10_000))).toBe('abcdefghij'.repeat(4) + '...(cut)');
  });

  it('counts characters, not UTF-16 units, and never cuts one in half', () => {
    expect(shortened('🎸'.repeat(40))).toBe('🎸'.repeat(40));
    expect(shortened('🎸'.repeat(41))).toBe('🎸'.repeat(40) + '...(cut)');
  });
});

describe('a list in a sentence', () => {
  it('is joined with commas and a closing "and"', () => {
    expect(andList([])).toBe('');
    expect(andList(['a'])).toBe('a');
    expect(andList(['a', 'b'])).toBe('a and b');
    expect(andList(['a', 'b', 'c'])).toBe('a, b and c');
    expect(andList(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c, d and e');
  });

  it('or with a closing "or", however long it is', () => {
    expect(orList([])).toBe('');
    expect(orList(['a'])).toBe('a');
    expect(orList(['a', 'b'])).toBe('a or b');
    expect(orList(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBe('a, b, c, d, e, f or g');
  });

  it('names five items at most and counts the rest', () => {
    expect(andList(['a', 'b', 'c', 'd', 'e', 'f'])).toBe('a, b, c, d, e and 1 more');
    expect(andList(Array.from({ length: 5_000 }, (_, index) => String(index + 1)))).toBe('1, 2, 3, 4, 5 and 4995 more');
  });
});

describe('small wording', () => {
  it('names one bar or a range of bars', () => {
    expect(barRange(3, 3)).toBe('bar 3');
    expect(barRange(3, 5)).toBe('bars 3 to 5');
  });

  it('starts a sentence with a capital letter', () => {
    expect(capitalised('bars 3 to 5')).toBe('Bars 3 to 5');
  });
});
