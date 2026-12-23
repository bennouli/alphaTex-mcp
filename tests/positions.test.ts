import { describe, expect, it } from 'vitest';
import { lineAndColumn, rangeOf, stringEnds, withStringEnd } from '#dist/engine/check/positions.js';
import { parseWithOracle } from './support/oracle.js';

const at = (offset: number) => ({ line: 1, col: offset + 1, offset });

describe('rangeOf', () => {
  it('runs from the start of the first node to the end of the last', () => {
    expect(rangeOf({ start: at(2), end: at(5) })).toEqual({ start: at(2), end: at(5) });
    expect(rangeOf({ start: at(2), end: at(5) }, { start: at(7), end: at(9) })).toEqual({ start: at(2), end: at(9) });
  });

  it('copies the places, so that a report never holds a piece of the syntax tree', () => {
    const start = at(2);
    const end = at(5);
    const range = rangeOf({ start, end });
    expect(range?.start).not.toBe(start);
    expect(range?.end).not.toBe(end);
    expect(Object.keys(rangeOf({ start: { ...start, extra: true } as never, end })?.start ?? {})).toEqual(['line', 'col', 'offset']);
  });

  it('is undefined without a start', () => {
    expect(rangeOf({ end: at(5) })).toBeUndefined();
    expect(rangeOf({})).toBeUndefined();
  });

  it('moves an end that is missing or lies before the start to the start', () => {
    expect(rangeOf({ start: at(4) })).toEqual({ start: at(4), end: at(4) });
    expect(rangeOf({ start: at(4), end: at(3) })).toEqual({ start: at(4), end: at(4) });
    expect(rangeOf({ start: at(4), end: at(4) })).toEqual({ start: at(4), end: at(4) });
  });
});

describe('lineAndColumn', () => {
  it('names a place in words, and says nothing when the place is not known', () => {
    expect(lineAndColumn({ line: 3, col: 7, offset: 40 })).toBe(' (line 3, column 7)');
    expect(lineAndColumn(undefined)).toBe('');
  });
});

describe('the string literal that alphaTab ends one character short', () => {
  const alphatex = '\\title "abc" \\track ("T" "t") { instrument "Kazoo" } 3.3.4{txt "hi"} "x".4 |';
  const { tree } = parseWithOracle(alphatex);
  const ends = stringEnds(tree);

  it('QUIRK: pins the fault itself, so that an alphaTab that fixes it fails this test', () => {
    // Pins alphaTab's fault in the syntax tree. When this fails after an upgrade, remove the repair in report.ts.
    const [title] = tree?.bars[0]?.metaData[0]?.arguments?.arguments ?? [];
    expect([title?.start?.offset, title?.end?.offset]).toEqual([7, 11]); // "abc" with its quotes is 5 characters long
  });

  it('finds the end of every string of the tree, wherever it stands', () => {
    const closingQuotes = [...alphatex].flatMap((character, offset) => (character === '"' ? [offset] : [])).filter((_, index) => index % 2 === 1);
    expect([...ends].sort((a, b) => a - b)).toEqual(closingQuotes);
  });

  it('moves the end of a range that stops at a string one to the right, and no other range', () => {
    expect(withStringEnd({ start: at(7), end: at(11) }, ends)).toEqual({ start: at(7), end: at(12) });
    expect(withStringEnd({ start: at(7), end: at(10) }, ends)).toEqual({ start: at(7), end: at(10) });
    expect(withStringEnd({ start: at(7), end: at(12) }, ends)).toEqual({ start: at(7), end: at(12) });
  });

  it('survives a tree that refers back to itself, and one that is missing', () => {
    const node: Record<string, unknown> = { nodeType: 107, end: at(4) };
    node['parent'] = node;
    expect([...stringEnds({ bars: [node, null, 5] } as never)]).toEqual([4]);
    expect([...stringEnds(undefined)]).toEqual([]);
  });
});
