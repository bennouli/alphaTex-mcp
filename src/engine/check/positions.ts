/** Places in the text. alphaTab's locations become our ranges here, with two repairs, and a range becomes an excerpt. */
import { EXCERPT_LEAD, MAX_EXCERPT_WIDTH } from '../../limits.js';
import type { Position, Range } from '../../shapes.js';
import { lineStart, positionAt, type Source } from './source.js';
import { everyNode, isString } from './tree.js';

/** Anything of alphaTab that knows where it stands: a node of the syntax tree or a diagnostic. */
export interface Located {
  readonly start?: Position | undefined;
  readonly end?: Position | undefined;
}

/** The place alone, without whatever else alphaTab keeps on its object. */
export function copy({ line, col, offset }: Position): Position {
  return { line, col, offset };
}

/**
 * The range from the start of the first node to the end of the last. Undefined when alphaTab gave no start.
 * alphaTab's AT219 can end before it starts; such an end is moved to the start.
 */
export function rangeOf(first: Located, last: Located = first): Range | undefined {
  if (!first.start) return undefined;
  const start = copy(first.start);
  const end = last.end && last.end.offset >= start.offset ? copy(last.end) : copy(first.start);
  return { start, end };
}

/** Where a tag, a bracket or an argument starts and ends. alphaTab gives each of them both places. */
export function offsetsOf(node: Located): [start: number, end: number] {
  const { start, end } = node as { start: Position; end: Position };
  return [start.offset, end.offset];
}

/** A place as words for a message, with a leading space. Empty when the place is not known. */
export function lineAndColumn(place: Position | undefined): string {
  return place ? ` (line ${place.line}, column ${place.col})` : '';
}

/**
 * The end offsets of all string literals of a syntax tree. alphaTab 1.9.0 takes the end of a
 * string before it reads the closing quote, so that end, and the end of every node or diagnostic
 * that stops at a string, is one short. All other tokens end after their last character.
 */
export function stringEnds(tree: unknown): Set<number> {
  const ends = new Set<number>();
  for (const node of everyNode(tree)) if (isString(node) && node.end) ends.add(node.end.offset);
  return ends;
}

/** The range with its end moved one to the right when it stops at a string literal. */
export function withStringEnd(range: Range, ends: ReadonlySet<number>): Range {
  if (!ends.has(range.end.offset)) return range;
  const { line, col, offset } = range.end;
  return { start: range.start, end: { line, col: col + 1, offset: offset + 1 } };
}

/** A tab, a carriage return or another control character is shown as a space, so that every character takes one column. */
function shown(point: string): string {
  return point < ' ' ? ' ' : point;
}

/**
 * The source line of a range, and under it a line that marks the range with ^. Of a long line
 * only the part around the start of the range is shown, with ... where it was cut. A range of
 * several lines is marked to the end of its first line, and an empty range gets one mark.
 */
export function excerpt(range: Range, source: Source): string {
  const { points, lineStarts } = source;
  const start = Math.min(range.start.offset, points.length);
  const { line } = positionAt(source, start);
  const first = lineStart(source, start);
  const nextLine = lineStarts[line];
  const end = nextLine === undefined ? points.length : nextLine - 1;
  const from = Math.max(first, Math.min(start - EXCERPT_LEAD, end - MAX_EXCERPT_WIDTH));
  const to = Math.min(end, from + MAX_EXCERPT_WIDTH);
  const lead = from > first ? '...' : '';
  const tail = to < end ? '...' : '';
  const marks = Math.max(1, Math.min(range.end.offset, to) - start);
  const number = String(line);
  const text = '  ' + number + ' | ' + lead + points.slice(from, to).map(shown).join('') + tail;
  const marked = '  ' + ' '.repeat(number.length) + ' | ' + ' '.repeat(lead.length + start - from) + '^'.repeat(marks);
  return text + '\n' + marked;
}
