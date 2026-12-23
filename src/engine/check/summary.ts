import type * as alphaTab from '@coderline/alphatab';
import type { ScoreSummary } from '../../shapes.js';

/** What a parsed score holds, so that a model can see whether alphaTab read what it meant to write. */
export function summaryOf(score: alphaTab.model.Score): ScoreSummary {
  const signatures = score.masterBars.map((bar) => bar.timeSignatureNumerator + '/' + bar.timeSignatureDenominator);
  return {
    tracks: score.tracks.map((track) => track.name),
    bars: score.masterBars.length,
    timeSignatures: signatures.flatMap((signature, bar) => (signature === signatures[bar - 1] ? [] : [{ fromBar: bar + 1, signature }])),
  };
}
