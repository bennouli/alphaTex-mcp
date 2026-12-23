import { describe, expect, it } from 'vitest';
import { beatsMatchScore, signaturesMatchScore, walkMatchesScore } from '#dist/engine/check/verify-walk.js';
import { walkTree } from '#dist/engine/check/walk.js';
import { expectWalkEqualsOracle } from './support/compare.js';
import { corpus } from './support/corpus.js';
import { parseWithOracle } from './support/oracle.js';

const places = (alphatex: string) => expectWalkEqualsOracle(alphatex)?.bars.map((bar) => [bar.bar, bar.voice]);

/** Where the walk puts the bar nodes of a text that alphaTab may have rejected. */
function treePlaces(alphatex: string) {
  const { tree } = parseWithOracle(alphatex);
  if (!tree) throw new Error('alphaTab built no syntax tree for ' + alphatex);
  return walkTree(tree).bars.map((bar) => [bar.bar, bar.voice]);
}

function walkAndScore(alphatex: string) {
  const { score, tree } = parseWithOracle(alphatex);
  if (!score || !tree) throw new Error('alphaTab did not accept ' + alphatex);
  return { walk: walkTree(tree), score };
}

describe('the walk against the private-hook oracle', () => {
  it('has at least 12 hand-written scores to compare', () => {
    expect(Object.keys(corpus).length).toBeGreaterThanOrEqual(12);
  });

  it.each(Object.entries(corpus))('places every bar node and bar tag where alphaTab does: %s', (_name, alphatex) => {
    expect(expectWalkEqualsOracle(alphatex)).not.toBeNull();
  });

  it('alphaTab creates the beats of a score in text order (the mapping the first research used)', () => {
    for (const alphatex of Object.values(corpus)) {
      const { score, record } = parseWithOracle(alphatex);
      const byId = (score?.tracks ?? [])
        .flatMap((track) => track.staves.flatMap((staff) => staff.bars.flatMap((bar) => bar.voices.flatMap((voice) => voice.beats))))
        .filter((beat) => !beat.isEmpty)
        .sort((a, b) => a.id - b.id);
      const created = record.beatNodes.flatMap((node) => node.beats);
      expect(byId.length).toBeGreaterThan(0);
      expect(byId.every((beat, index) => beat === created[index])).toBe(true);
      expect(byId.length).toBe(created.length);
    }
  });
});

// The tests named QUIRK pin behaviour of alphaTab 1.9.0 that looks like a mistake but that the walk has to copy.
describe('quirks of alphaTab that the walk copies', () => {
  it('QUIRK: a bar tag written before \\voice goes to a new bar of the old voice, and the bars of voice 2 start there', () => {
    // "\ts (3 4)" opens bar 3 before "\voice" is read. The first bar of voice 2 lands there, the second in bar 2.
    expect(places('3.3.4*4 | 3.3.4*4 | \\ts (3 4) \\voice 5.4.2{d} | 5.4.1 |')).toEqual([[0, 0], [1, 0], [2, 1], [1, 1]]);
  });

  it('QUIRK: a bar tag written before \\staff lands in a new bar of the staff before it', () => {
    // Pins alphaTab's order of reading: the tag asks for its bar before the \staff tag is read, so the \ts belongs to bar 3 of the first staff.
    const walk = expectWalkEqualsOracle('\\track "P" \\staff {score} C4.1 | C4.1 | \\ts (3 4) \\staff {score} C3.2{d} | C3.2{d} |');
    expect(walk?.tags.filter((tag) => tag.tag === 'ts').map((tag) => [tag.staff, tag.bar])).toEqual([[0, 2]]);
  });

  it('QUIRK: a bar tag written before \\track lands in a new bar of the track before it', () => {
    // Pins the same order of reading for \track: the \ts belongs to bar 3 of track A, not to bar 1 of track B.
    const walk = expectWalkEqualsOracle('\\track "A" 3.3.4*4 | 3.3.4*4 | \\ts (3 4) \\track "B" 3.3.4*3 | 3.3.4*3 |');
    expect(walk?.tags.filter((tag) => tag.tag === 'ts').map((tag) => [tag.track, tag.bar])).toEqual([[0, 2]]);
  });

  it('QUIRK: after a single bar, a voice tag does not start voice 2 in the default voice mode', () => {
    // Pins that alphaTab ignores the first \voice of a staff that has exactly one bar: the text goes on in voice 1. With two bars it does not.
    expect(places('3.3.4*4 | \\voice 5.4.1 | 5.4.1 |')).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(places('3.3.4*4 | 3.3.4*4 | \\voice 5.4.1 | 5.4.1 |')).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
  });

  it('QUIRK: after a single bar, a bar tag before the voice tag even puts two written bars into one', () => {
    // Pins that \voice keeps the bar which the tag before it opened, so that bar gets the next piece of text as well.
    expect(places('3.3.4*4 | \\ft \\voice 3.3.4*5 | 3.3.4*4 |')).toEqual([[0, 0], [1, 1], [1, 1]]);
  });

  it('QUIRK: with \\voiceMode barWise a tag in mid-bar splits the bar only before the first bar line', () => {
    // Pins that the same text gives one bar after the first bar line and two bars before it.
    expect(places('\\voiceMode barWise 3.3.4*4 | 3.3.4*2 \\tempo 90 3.3.4*2 | 3.3.4*4 |')).toEqual([[0, 0], [1, 0], [1, 0], [2, 0]]);
    expect(places('\\voiceMode barWise 3.3.4*2 \\tempo 90 3.3.4*2 | 3.3.4*4 |')).toEqual([[0, 0], [1, 0], [2, 0]]);
  });

  it('follows a change of the voice mode in mid-score, in either direction and in any letter case', () => {
    expect(places('\\voiceMode BARWISE \\voice 3.3.4*4 \\voice 5.4.1 | \\voiceMode StaffWise \\voice 3.3.4*4 | 3.3.4*4 |')).toEqual([[0, 0], [0, 1], [1, 1], [1, 1]]);
    expect(places('\\voiceMode barWise \\voice r.1 \\voice r.1 | \\voiceMode staffWise r.1 | \\voiceMode barwise \\voice r.1 \\voice r.1 |')).toEqual([[0, 0], [0, 1], [1, 0], [2, 0], [2, 1]]);
  });

  it('keeps the voice mode when a voice mode tag names neither mode (alphaTab rejects such a text)', () => {
    const kept = treePlaces('\\voiceMode barWise \\voiceMode ("sideways") \\voice r.1 \\voice r.1 | \\voice r.1 \\voice r.1 |');
    expect(treePlaces('\\voiceMode barWise \\voiceMode (5) \\voice r.1 \\voice r.1 | \\voice r.1 \\voice r.1 |')).toEqual(kept);
    expect(kept).toEqual(treePlaces('\\voiceMode barWise \\voice r.1 \\voice r.1 | \\voice r.1 \\voice r.1 |'));
    expect(kept).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]]);
    expect(treePlaces('\\voiceMode ("sideways") \\voice r.1 | r.1 | \\voice r.1 | r.1 |')).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
  });

  it('counts the beats a multiplier makes the way alphaTab does: at least the beat itself', () => {
    const walk = expectWalkEqualsOracle('3.3.4*1 3.3.4*0 :8 r r*3 | :4 3.3 | 3.3.4*-2 |');
    expect(walk?.bars.map((bar) => bar.beats)).toEqual([1 + 1 + 1 + 3, 1, 1]);
  });

  it('notes a problem where alphaTab itself fails: voice tags directly before a new track', () => {
    const { tree } = parseWithOracle('\\staff \\voice \\voice \\track "T" 3.3.4');
    const walk = walkTree(tree!);
    expect(walk.problems).toEqual(['alphaTab fails here: bar node 1 writes into a voice its bar does not have.']);
    expect(walk.tracks[0]?.staves[0]?.bars.map((bar) => bar.voices)).toEqual([[{ beats: 0 }], [{ beats: 0 }, { beats: 1 }]]);
    const third = walkTree(parseWithOracle('\\staff \\voice \\voice \\voice \\track "T" 3.3.4').tree!);
    expect(third.problems).toHaveLength(1);
    expect(third.tracks[0]?.staves[0]?.bars[1]?.voices).toEqual([{ beats: 0 }, { beats: 0 }, { beats: 1 }]);
  });

  it('counts a bar once, however many tracks have it', () => {
    expect(expectWalkEqualsOracle('\\track 3.3.1 | 3.3.1 | \\track 3.3.1 | 3.3.1 |')?.masterBars).toBe(2);
    expect(expectWalkEqualsOracle('\\track 3.3.1 | \\track 3.3.1 | 3.3.1 | 3.3.1 |')?.masterBars).toBe(3);
  });

  it('QUIRK: a bar tag before the very first bar, followed by two new tracks, goes to a bar of the first track', () => {
    // Pins that alphaTab holds the first bar tags back, and gives them to the track before when a second \track follows.
    const walk = expectWalkEqualsOracle('\\ts (3 4) \\track "A" \\track "B" 3.3.4*3 |');
    expect(walk?.tracks.map((track) => track.staves.map((staff) => staff.bars.length))).toEqual([[1], [1]]);
    expect(walk?.tags.map((tag) => [tag.tag, tag.track, tag.bar])).toEqual([['track', 0, null], ['track', 1, null], ['ts', 0, 0]]);
  });

  it('gives a score without any bar node one empty bar, as alphaTab does', () => {
    const { tree } = parseWithOracle('');
    const walk = walkTree(tree!);
    expect(walk.masterBars).toBe(1);
    expect(walk.tracks).toEqual([{ index: 0, staves: [{ index: 0, track: 0, bars: [{ index: 0, track: 0, staff: 0, voices: [{ beats: 0 }] }] }] }]);
  });

  it('lists every tag with its kind, in the order of the text', () => {
    const walk = expectWalkEqualsOracle('\\title "T" \\ts (3 4) \\track "A" \\staff {tabs} \\capo 2 \\tempo 90 3.3.4*3 | \\ro r.2{d} |');
    expect(walk?.tags.map((tag) => [tag.tag, tag.kind, tag.track, tag.staff, tag.bar])).toEqual([
      ['title', 'score', 0, 0, null],
      ['track', 'structural', 0, 0, null],
      ['staff', 'structural', 0, 0, null],
      ['capo', 'staff', 0, 0, null],
      ['ts', 'bar', 0, 0, 0],
      ['tempo', 'bar', 0, 0, 0],
      ['ro', 'bar', 0, 0, 1],
    ]);
  });

  it('gives a tag alphaTab does not know no kind', () => {
    const { tree } = parseWithOracle('\\titel "T" r.1 |');
    expect(walkTree(tree!).tags.map((tag) => [tag.tag, tag.kind])).toEqual([['titel', undefined]]);
  });
});

describe('the run-time guard of the walk', () => {
  const twoTracks = '\\track "A" \\voice 3.3.4*4 | r.1 | \\voice 5.4.1 | \\track "B" \\staff 3.3.4*4 | \\staff r.1 | | |';

  it('passes for a correct walk, also when the score lost its empty bars at the end', () => {
    const { walk, score } = walkAndScore(twoTracks);
    expect(beatsMatchScore(walk, score)).toBe(true);
    expect(walkMatchesScore(walk, score)).toBe(true);
  });

  it.each([
    ['one beat too many in a voice', (walk: ReturnType<typeof walkTree>) => { walk.tracks[0]!.staves[0]!.bars[0]!.voices[0]!.beats++; }],
    ['a beat in a voice the score does not have', (walk: ReturnType<typeof walkTree>) => { walk.tracks[0]!.staves[0]!.bars[1]!.voices.push({ beats: 0 }, { beats: 1 }); }],
    ['a beat in a bar the score does not have', (walk: ReturnType<typeof walkTree>) => { walk.tracks[1]!.staves[1]!.bars[2]!.voices[0]!.beats = 1; }],
    ['a staff the score does not have', (walk: ReturnType<typeof walkTree>) => { walk.tracks[1]!.staves.push({ index: 2, track: 1, bars: [] }); }],
    ['a track the score does not have', (walk: ReturnType<typeof walkTree>) => { walk.tracks.push({ index: 2, staves: [] }); }],
    ['a staff less than the score', (walk: ReturnType<typeof walkTree>) => { walk.tracks[1]!.staves.pop(); }],
    ['a problem the walk noted itself', (walk: ReturnType<typeof walkTree>) => { walk.problems.push('alphaTab would throw here'); }],
  ])('fails for a walk with %s', (_name, tamper) => {
    const { walk, score } = walkAndScore(twoTracks);
    tamper(walk);
    expect(beatsMatchScore(walk, score)).toBe(false);
    expect(walkMatchesScore(walk, score)).toBe(false);
  });

  it('does not mind empty voices and empty bars that only the walk or only the score has', () => {
    const { walk, score } = walkAndScore(twoTracks);
    walk.tracks[0]!.staves[0]!.bars[0]!.voices.push({ beats: 0 });
    walk.tracks[0]!.staves[0]!.bars.push({ index: 2, track: 0, staff: 0, voices: [{ beats: 0 }] });
    expect(beatsMatchScore(walk, score)).toBe(true);
  });

  it('passes when every written time signature is applied in its bar, and fails when one sits in the wrong bar', () => {
    const { walk, score } = walkAndScore('3.3.4*4 | \\ts (3 4) 3.3.4*3 | \\ts common 3.3.4*4 | \\ts (6.9 8) 3.3.8*6 |');
    expect(signaturesMatchScore(walk, score)).toBe(true);
    expect(walkMatchesScore(walk, score)).toBe(true);
    const moved = { ...walk, tags: walk.tags.map((tag) => (tag.tag === 'ts' && tag.bar === 1 ? { ...tag, bar: 0 } : tag)) };
    expect(signaturesMatchScore(moved, score)).toBe(false);
    expect(walkMatchesScore(moved, score)).toBe(false);
    expect(beatsMatchScore(moved, score)).toBe(true);
  });

  it('accepts a bar in which one of two written signatures is applied', () => {
    const { walk, score } = walkAndScore('\\ts (3 4) \\ts (2 4) 3.3.4*2 |');
    expect(signaturesMatchScore(walk, score)).toBe(true);
  });

  it('leaves out a bar that the score lost at its end', () => {
    const { walk, score } = walkAndScore('3.3.4*4 | \\ts (4 4) |');
    expect(score.masterBars.length).toBe(1);
    expect(signaturesMatchScore(walk, score)).toBe(true);
  });
});
