/**
 * The run-time guard of the walk. The walk mirrors private bookkeeping of alphaTab, so before a rule
 * trusts it, it is compared with the score alphaTab really built, from public data.
 */
import type * as alphaTab from '@coderline/alphatab';
import { writtenBeats } from './beats.js';
import { writtenSignatures } from './signature-rules.js';
import type { Walk } from './walk.js';

type Score = alphaTab.model.Score;

/** Beats per voice and bar as one text. Empty voices and empty bars at the end are left out: alphaTab trims them from a score. */
function shape(bars: readonly (readonly number[])[]): string {
  const rows = bars.map((voices) => voices.join(',').replace(/(,0|^0)+$/, ''));
  return rows.join('|').replace(/\|+$/, '');
}

function predictedBeats(walk: Walk): string[][] {
  return walk.tracks.map((track) => track.staves.map((staff) => shape(staff.bars.map((bar) => bar.voices.map((voice) => voice.beats)))));
}

function realBeats(score: Score): string[][] {
  return score.tracks.map((track) =>
    track.staves.map((staff) => shape(staff.bars.map((bar) => bar.voices.map((voice) => writtenBeats(voice).length)))),
  );
}

/** Every voice of every bar must hold as many beats as the walk predicts. */
export function beatsMatchScore(walk: Walk, score: Score): boolean {
  return walk.problems.length === 0 && JSON.stringify(predictedBeats(walk)) === JSON.stringify(realBeats(score));
}

/** In every bar where the walk says a time signature was written, alphaTab must apply one of the values written there. */
export function signaturesMatchScore(walk: Walk, score: Score): boolean {
  const { signatures, unreadBars } = writtenSignatures(walk);
  return signatures.every((written) => {
    const masterBar = score.masterBars[written.bar];
    // A bar that alphaTab trimmed from the end of the score, or one whose other signature it could not read, proves nothing.
    if (!masterBar || unreadBars.has(written.bar)) return true;
    return signatures.some(
      (candidate) =>
        candidate.bar === written.bar &&
        candidate.numerator === masterBar.timeSignatureNumerator &&
        candidate.denominator === masterBar.timeSignatureDenominator,
    );
  });
}

export function walkMatchesScore(walk: Walk, score: Score): boolean {
  return beatsMatchScore(walk, score) && signaturesMatchScore(walk, score);
}
