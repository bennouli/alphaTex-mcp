/**
 * The text of a score, read once so that every problem can be placed in it: by code point, by
 * line and by bracket. alphaTab's offsets count code points, so everything here does.
 */
import { codeCharacters } from '../../lexing.js';
import type { Position } from '../../shapes.js';

/** A bracket that opens a group: a round one or a brace. */
export interface Bracket {
  readonly offset: number;
  /** Where the bracket that closes it stands. Undefined when the text never closes it. */
  readonly close: number | undefined;
  /** The bracket that was open when this one opened. */
  readonly parent: Bracket | undefined;
}

export interface Source {
  readonly points: readonly string[];
  /** The offset at which each line starts. The first is 0. */
  readonly lineStarts: readonly number[];
  /** The offsets of the characters that are code: not whitespace, not a comment, and of a string only the opening quote. */
  readonly code: readonly number[];
  /** The brackets that open a group, in the order of the text. Those in strings and comments are left out. */
  readonly brackets: readonly Bracket[];
}

const closers: Readonly<Record<string, string>> = { '(': ')', '{': '}' };

/** A bracket while the text is still being read: its end is not known yet. */
interface OpenBracket {
  readonly offset: number;
  close: number | undefined;
  readonly parent: OpenBracket | undefined;
}

function lineStartsOf(points: readonly string[]): number[] {
  const starts = [0];
  points.forEach((point, offset) => {
    if (point === '\n') starts.push(offset + 1);
  });
  return starts;
}

/** The index of codeCharacters counts UTF-16 units and an offset counts code points. Both only move forward. */
function codeOffsets(text: string, points: readonly string[]): number[] {
  const offsets: number[] = [];
  let unit = 0;
  let offset = 0;
  for (const [index] of codeCharacters(text)) {
    for (; unit < index; offset++) unit += (points[offset] as string).length;
    offsets.push(offset);
  }
  return offsets;
}

/** The brackets of the code, each with the place of the bracket that closes it. A closing bracket closes only its own kind. */
function bracketsOf(points: readonly string[], code: readonly number[]): Bracket[] {
  const brackets: OpenBracket[] = [];
  const open: OpenBracket[] = [];
  for (const offset of code) {
    const character = points[offset] as string;
    const innermost = open.at(-1);
    if (closers[character]) {
      const bracket = { offset, close: undefined, parent: innermost };
      brackets.push(bracket);
      open.push(bracket);
    } else if (innermost && character === closers[points[innermost.offset] as string]) {
      innermost.close = offset;
      open.pop();
    }
  }
  return brackets;
}

export function sourceOf(text: string): Source {
  const points = [...text];
  const code = codeOffsets(text, points);
  return { points, lineStarts: lineStartsOf(points), code, brackets: bracketsOf(points, code) };
}

function itself(offset: number): number {
  return offset;
}

function offsetOf(bracket: Bracket): number {
  return bracket.offset;
}

/** How many of the items, which stand in the order of the text, lie at or before an offset. */
function countUpTo<Item>(items: readonly Item[], offsetOfItem: (item: Item) => number, offset: number): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (offsetOfItem(items[middle] as Item) <= offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The offset at which the line of this offset starts. */
export function lineStart(source: Source, offset: number): number {
  return source.lineStarts[countUpTo(source.lineStarts, itself, offset) - 1] as number;
}

/** The offset as a place with line and column, both counted from 1 as alphaTab counts them. */
export function positionAt(source: Source, offset: number): Position {
  const line = countUpTo(source.lineStarts, itself, offset);
  return { line, col: offset - lineStart(source, offset) + 1, offset };
}

function isOpenAt(bracket: Bracket, offset: number): boolean {
  return bracket.close === undefined || bracket.close >= offset;
}

/**
 * The bracket that opened before this offset and is not closed before it: the group the offset
 * lies in. `skip` leaves out that many groups from the inside, so 1 gives the group around it.
 */
export function enclosing(source: Source, offset: number, skip: number): Bracket | undefined {
  const before = countUpTo(source.brackets, offsetOf, offset - 1);
  let bracket = source.brackets[before - 1];
  while (bracket && !isOpenAt(bracket, offset)) bracket = bracket.parent;
  for (let skipped = 0; bracket && skipped < skip; skipped++) bracket = bracket.parent;
  return bracket;
}

/** The opening bracket that stands exactly at this offset. */
export function bracketAt(source: Source, offset: number): Bracket | undefined {
  const bracket = source.brackets[countUpTo(source.brackets, offsetOf, offset) - 1];
  return bracket?.offset === offset ? bracket : undefined;
}

/** The bracket as it is written, and the bracket that closes one of its kind. */
export function bracketPair(source: Source, bracket: Bracket): readonly [open: string, close: string] {
  const open = source.points[bracket.offset] as string;
  return [open, closers[open] as string];
}

/**
 * The code from one offset up to another as one text. Whatever is not code in between (whitespace,
 * a comment, the contents of a string) becomes a single space, so words never run together and
 * nothing that a string or a comment says is taken for code.
 */
export function codeBetween(source: Source, from: number, to: number): string {
  const start = Math.max(0, from);
  const first = countUpTo(source.code, itself, start - 1);
  const end = countUpTo(source.code, itself, to - 1);
  const parts: string[] = [];
  let previous = start - 1;
  for (const offset of source.code.slice(first, end)) {
    if (offset !== previous + 1) parts.push(' ');
    parts.push(source.points[offset] as string);
    previous = offset;
  }
  return parts.join('');
}
