import { describe, expect, it } from 'vitest';
import { parse } from '#dist/engine/parse.js';
import { bracketAt, codeBetween, enclosing, positionAt, sourceOf } from '#dist/engine/check/source.js';
import { corpus } from './support/corpus.js';

/** The offset and the closing offset of the bracket that is open at a place, after skipping some inner ones. */
const open = (text: string, offset: number, skip = 0) => {
  const bracket = enclosing(sourceOf(text), offset, skip);
  return bracket && [bracket.offset, bracket.close];
};

describe('the text by code points', () => {
  it('counts a character outside the basic plane once, as alphaTab does', () => {
    expect(sourceOf('a🎸b').points).toEqual(['a', '🎸', 'b']);
    expect(sourceOf('').points).toEqual([]);
  });
});

describe('the place of an offset', () => {
  it('is its line and column, both counted from 1', () => {
    const source = sourceOf('ab\ncd\n\nef');
    expect(positionAt(source, 0)).toEqual({ line: 1, col: 1, offset: 0 });
    expect(positionAt(source, 1)).toEqual({ line: 1, col: 2, offset: 1 });
    expect(positionAt(source, 2)).toEqual({ line: 1, col: 3, offset: 2 });
    expect(positionAt(source, 3)).toEqual({ line: 2, col: 1, offset: 3 });
    expect(positionAt(source, 6)).toEqual({ line: 3, col: 1, offset: 6 });
    expect(positionAt(source, 7)).toEqual({ line: 4, col: 1, offset: 7 });
    expect(positionAt(source, 9)).toEqual({ line: 4, col: 3, offset: 9 });
  });

  it('counts code points, so a character outside the basic plane is one column', () => {
    expect(positionAt(sourceOf('🎸🎸\n🎸x'), 4)).toEqual({ line: 2, col: 2, offset: 4 });
  });

  it("agrees with alphaTab's own places on the hand-written scores, broken so that they have diagnostics", () => {
    const texts = Object.values(corpus).map((alphatex) => alphatex.replace(/\.3\b/g, '.9').replace(/\|/g, '| \\nope (1) '));
    const places = texts.flatMap((alphatex) => {
      const source = sourceOf(alphatex);
      return parse(alphatex).diagnostics.flatMap((diagnostic) => (diagnostic.start ? [[positionAt(source, diagnostic.start.offset), diagnostic.start]] : []));
    });
    expect(places.length).toBeGreaterThan(100);
    expect(places.filter(([ours, theirs]) => ours?.line !== theirs?.line || ours?.col !== theirs?.col)).toEqual([]);
  });
});

describe('the bracket that is open at a place', () => {
  it('is the nearest one before it that is not closed yet', () => {
    expect(open(':4 (3.3 4.4 5.3 | 3.3 4.3 |', 16)).toEqual([3, undefined]);
    expect(open('3.3.4 { |', 8)).toEqual([6, undefined]);
    expect(open(':4 3.3 4.3 |', 8)).toBeUndefined();
    expect(open('', 0)).toBeUndefined();
  });

  it('also when the text closes it further on, and names where', () => {
    expect(open('(3.3.4 4.4.4) |', 4)).toEqual([0, 12]);
    expect(open('(3.3.4 4.4.4) |', 12)).toEqual([0, 12]);
    expect(open('(3.3.4 4.4.4) |', 13)).toBeUndefined();
  });

  it('is not the bracket that stands at the place itself', () => {
    expect(open('3.3 (4.3 5.3', 4)).toBeUndefined();
    expect(open('3.3 (4.3 5.3', 5)).toEqual([4, undefined]);
  });

  it('skips a group that was closed before the place', () => {
    expect(open('(3.3 4.3) (5.3 |', 15)).toEqual([10, undefined]);
    expect(open('{v} (3.3 {v} 4.3 |', 17)).toEqual([4, undefined]);
    expect(open('(3.3 4.3) 5.3 |', 12)).toBeUndefined();
  });

  it('gives the brackets around it when inner ones are skipped', () => {
    const text = '\\track "T" {instrument (25 | 3.3 |';
    expect(open(text, 34)).toEqual([23, undefined]);
    expect(open(text, 34, 1)).toEqual([11, undefined]);
    expect(open(text, 34, 2)).toBeUndefined();
    expect(open(':4 (3.3 {v 4.3 | 5.3 |', 12)).toEqual([8, undefined]);
    expect(open(':4 (3.3 {v 4.3 | 5.3 |', 12, 1)).toEqual([3, undefined]);
  });

  it('does not take a bracket in a string or a comment for one', () => {
    expect(open('\\title "a(b" \n:4 (3.3 4.3 | 3.3', 26)).toEqual([17, undefined]);
    expect(open('/* ( */ 3.3 { |', 14)).toEqual([12, undefined]);
    expect(open('// {\n3.3 4.3 |', 12)).toBeUndefined();
    expect(open("\\title '{' 3.3 |", 14)).toBeUndefined();
    expect(open('(3.3 /* ) */ 4.3 |', 16)).toEqual([0, undefined]);
  });

  it('closes a bracket only with its own kind', () => {
    expect(open('(3.3 } 4.3 |', 11)).toEqual([0, undefined]);
    expect(open('{v ) 4.3 |', 9)).toEqual([0, undefined]);
    expect(open('3.3 ) (4.3 |', 11)).toEqual([6, undefined]);
  });

  it('counts its offsets in code points', () => {
    expect(open('\\title "🎸🎸" (3.3 |', 17)).toEqual([12, undefined]);
    expect(open('/* 🎸 */ (3.3) |', 10)).toEqual([8, 12]);
  });

  it('stays quick on a text of nothing but brackets', () => {
    const started = performance.now();
    const source = sourceOf('('.repeat(50_000) + '{'.repeat(50_000));
    for (let offset = 0; offset < 100_000; offset += 7) enclosing(source, offset, 0);
    expect(enclosing(source, 100_000, 0)?.offset).toBe(99_999);
    expect(enclosing(source, 100_000, 99_999)?.offset).toBe(0);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('the bracket at a place', () => {
  it('is the opening bracket that stands exactly there, with the place where it closes', () => {
    const source = sourceOf(':4 (3.3 {v} 4.3) (5.3 |');
    expect(bracketAt(source, 3)).toMatchObject({ offset: 3, close: 15 });
    expect(bracketAt(source, 8)).toMatchObject({ offset: 8, close: 10 });
    expect(bracketAt(source, 17)).toMatchObject({ offset: 17, close: undefined });
  });

  it('is nothing at any other place: before, between, on a closing bracket, after the text', () => {
    const source = sourceOf(':4 (3.3 {v} 4.3) |');
    for (const offset of [0, 2, 4, 9, 10, 15, 16, 18, 400]) expect(bracketAt(source, offset), String(offset)).toBeUndefined();
    expect(bracketAt(sourceOf(''), 0)).toBeUndefined();
  });

  it('is nothing for a bracket in a string', () => {
    expect(bracketAt(sourceOf('\\title "(" 3.3.4 |'), 8)).toBeUndefined();
  });
});

describe('the code between two places', () => {
  it('is the text itself where all of it is code', () => {
    expect(codeBetween(sourceOf('3.3.4{tu 3}'), 0, 11)).toBe('3.3.4{tu 3}');
    expect(codeBetween(sourceOf('3.3.4{tu 3}'), 6, 8)).toBe('tu');
    expect(codeBetween(sourceOf('3.3.4{tu 3}'), 5, 6)).toBe('{');
  });

  it('gives one space for whitespace, for a comment and for the contents of a string', () => {
    const text = '\\track   "per(cussion" // percussion\n{instrument /* percussion */ 25}';
    expect(codeBetween(sourceOf(text), 0, [...text].length)).toBe('\\track " {instrument 25}');
  });

  it('starts and ends exactly at the two places', () => {
    const source = sourceOf('ab cd ef');
    expect(codeBetween(source, 3, 5)).toBe('cd');
    expect(codeBetween(source, 2, 6)).toBe(' cd');
    expect(codeBetween(source, 4, 8)).toBe('d ef');
    expect(codeBetween(source, 1, 1)).toBe('');
    expect(codeBetween(source, 5, 2)).toBe('');
    expect(codeBetween(source, 6, 400)).toBe('ef');
    expect(codeBetween(source, -5, 2)).toBe('ab');
  });

  it('counts its places in code points', () => {
    expect(codeBetween(sourceOf('"🎸🎸" tu 3'), 5, 7)).toBe('tu');
  });
});
