/** What of alphaTab's model counts as a beat of the text. */
import type * as alphaTab from '@coderline/alphatab';

/**
 * The beats of a voice without the placeholders that alphaTab puts where nothing is written. alphaTab
 * also calls a beat empty when all its notes are hidden with {hide}. Such a beat has its length as any other.
 */
export function writtenBeats(voice: alphaTab.model.Voice): alphaTab.model.Beat[] {
  return voice.beats.filter((beat) => !beat.isEmpty || beat.notes.length > 0);
}
