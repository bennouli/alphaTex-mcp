/** The rules about the score as a whole: nothing to play, and a track that falls silent before the others. */
import * as alphaTab from '@coderline/alphatab';
import type { Range } from '../../shapes.js';
import { writtenBeats } from './beats.js';
import { rangeOf } from './positions.js';
import { problem, type Finding } from './problem.js';
import type { Walk } from './walk.js';
import { andList, barRange, shortened } from './words.js';

type Score = alphaTab.model.Score;
type Track = alphaTab.model.Track;
type Bar = alphaTab.model.Bar;

const { SimileMark } = alphaTab.model;

function hasNoteOrRest(bar: Bar): boolean {
  return bar.voices.some((voice) => writtenBeats(voice).length > 0);
}

function hasNote(bar: Bar): boolean {
  return bar.voices.some((voice) => voice.beats.some((beat) => beat.notes.length > 0));
}

/** A simile bar repeats what was played before, so it is not silent. */
function hasSimile(bar: Bar): boolean {
  return bar.simileMark !== SimileMark.None;
}

/** Rule 11. A score with no note or rest at all, which includes an empty text. */
function nothingToPlay(score: Score): Finding[] {
  if (score.tracks.some((track) => track.staves.some((staff) => staff.bars.some(hasNoteOrRest)))) return [];
  const message =
    'The score has no note and no rest, so there is nothing to play. A minimal score is one bar such as "3.3.4*4 |": fret 3 on string 3 as a quarter note, four times, then a bar line.';
  return [problem('no-notes', message)];
}

/** The last bar of a track, counted from 0, for which the test holds in any of its staves. -1 when there is none. */
function lastBar(track: Track, test: (bar: Bar) => boolean): number {
  return Math.max(-1, ...track.staves.flatMap((staff) => staff.bars.filter(test).map((bar) => bar.index)));
}

/** Where each track ends, in both readings that rule 12 needs. */
interface Ending {
  readonly track: Track;
  /** The last bar with a note, a rest or a simile mark. After it the track is silent. */
  readonly content: number;
  /** The last bar with a note or a simile mark. A rest alone does not count as playing. */
  readonly playing: number;
}

function endingOf(track: Track): Ending {
  return {
    track,
    content: lastBar(track, (bar) => hasNoteOrRest(bar) || hasSimile(bar)),
    playing: lastBar(track, (bar) => hasNote(bar) || hasSimile(bar)),
  };
}

/** The last bar written for the track, or its \track tag when it has no bar of its own in the text. */
function placeOfTrack(track: number, places: Walk): Range | undefined {
  const lastNode = places.bars.findLast((placed) => placed.track === track);
  if (lastNode) return rangeOf(lastNode.node);
  const tag = places.tags.find((placed) => placed.kind === 'structural' && placed.tag === 'track' && placed.track === track);
  return tag && rangeOf(tag.meta);
}

/** Rule 12 for one track: its last bars are silent while another track plays there. Staves within a track are not compared. */
function trailingSilence(ending: Ending, all: readonly Ending[], places: Walk): Finding[] {
  const others = all.filter((other) => other !== ending);
  const until = Math.max(-1, ...others.map((other) => other.playing));
  if (ending.content >= until) return [];
  const players = others.filter((other) => other.playing > ending.content).map((other) => String(other.track.index + 1));
  const playing = players.length === 1 ? 'track ' + andList(players) + ' plays' : 'tracks ' + andList(players) + ' play';
  const { track } = ending;
  const name = 'Track ' + (track.index + 1) + (track.name === '' ? '' : ' ("' + shortened(track.name) + '")');
  const bars = barRange(ending.content + 2, until + 1);
  const message =
    ending.content < 0
      ? name + ' has no note and no rest at all, while ' + playing + ' in ' + bars + '. Write its bars, or remove the track.'
      : name + ' is silent in ' + bars + ', while ' + playing + ' there. Write the missing bars, or fill them with whole rests (r.1) if the silence is meant.';
  return [problem('trailing-silence', message, { where: { track: track.index + 1 }, position: placeOfTrack(track.index, places) })];
}

/**
 * @param places The walk of the syntax tree, for positions. An empty walk gives problems without positions.
 */
export function scoreProblems(score: Score, places: Walk): Finding[] {
  const endings = score.tracks.map(endingOf);
  return [...nothingToPlay(score), ...endings.flatMap((ending) => trailingSilence(ending, endings, places))];
}
