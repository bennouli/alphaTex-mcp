import { unparsedStage } from '#dist/engine/check/stage.js';
import { walkTree } from '#dist/engine/check/walk.js';
import { parse } from '#dist/engine/parse.js';

/** The cells of the score that alphaTab makes of a text: every bar of every staff, once for each of its voices. Null when it makes no score. */
export function cellsMade(alphatex: string): number | null {
  const { score } = parse(alphatex);
  if (!score) return null;
  const bars = score.tracks.flatMap((track) => track.staves.flatMap((staff) => staff.bars));
  return bars.reduce((sum, bar) => sum + bar.voices.length, 0);
}

/**
 * The cells that alphaTab creates before it rejects a text with a semantic error, from the walk of
 * the syntax tree. After a syntax error it creates none, and an exception ends the reading at its place.
 */
export function cellsRead(alphatex: string): number {
  const { tree, diagnostics } = parse(alphatex);
  if (!tree || unparsedStage(diagnostics).stage !== 'semantic-error') return 0;
  const { tracks, masterBars } = walkTree(tree);
  const voices = tracks.flatMap((track) => track.staves).map((staff) => Math.max(1, ...staff.bars.map((bar) => bar.voices.length)));
  return masterBars * voices.reduce((sum, count) => sum + count, 0);
}
