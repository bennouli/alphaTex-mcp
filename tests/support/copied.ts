import { parse } from '#dist/engine/parse.js';
import { notesOf } from '#dist/engine/check/tree.js';

/**
 * What the multipliers of a text make alphaTab copy, read from its syntax tree: for every beat with
 * `*n`, n times its notes, or n for a rest. Of two multipliers on one beat alphaTab takes the second.
 */
export function copiedNotes(alphatex: string): number {
  const beats = (parse(alphatex).tree?.bars || []).flatMap((bar) => bar.beats);
  return beats.reduce((sum, beat) => sum + Math.max(0, beat.beatMultiplierValue?.value || 0) * Math.max(1, notesOf(beat).length), 0);
}
