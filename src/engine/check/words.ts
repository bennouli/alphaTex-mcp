/** Small pieces of wording that several messages share. */
import { MAX_NAMED_ITEMS, MAX_QUOTED_LENGTH } from '../../limits.js';

/** The mark that stands where a quoted text was cut. */
export const CUT_MARK = '...(cut)';

/**
 * A text from the score or from alphaTab as a message quotes it: whole up to 40 characters, cut
 * with a mark after that. No message may grow with the text it is about.
 */
export function shortened(text: string, limit: number = MAX_QUOTED_LENGTH): string {
  // Cut the UTF-16 units first, so that a text of any length costs the same.
  const points = [...text.slice(0, 2 * limit + 2)];
  return points.length > limit ? points.slice(0, limit).join('') + CUT_MARK : text;
}

function listed(items: readonly string[], word: string): string {
  if (items.length < 2) return items.join('');
  return items.slice(0, -1).join(', ') + ' ' + word + ' ' + items.slice(-1).join('');
}

/** "a", "a and b", "a, b and c". Of a long list the first five, and how many more there are. */
export function andList(items: readonly string[]): string {
  const rest = items.length - MAX_NAMED_ITEMS;
  return listed(rest > 0 ? [...items.slice(0, MAX_NAMED_ITEMS), rest + ' more'] : items, 'and');
}

/** "a", "a or b", "a, b or c". */
export function orList(items: readonly string[]): string {
  return listed(items, 'or');
}

/** "1 bar", "2 bars", "0 bars". */
export function counted(count: number, noun: string): string {
  return count + ' ' + noun + (count === 1 ? '' : 's');
}

/** "bar 3" or "bars 3 to 5", counted from 1. */
export function barRange(from: number, to: number): string {
  return from === to ? 'bar ' + from : 'bars ' + from + ' to ' + to;
}

/** The same with a capital letter, for the start of a sentence. */
export function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
