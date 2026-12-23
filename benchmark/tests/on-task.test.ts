import { expect, test } from 'vitest';
import { offTask, onTask, type ScoreFacts } from '../src/on-task.ts';
import type { Prompt } from '../src/prompts.ts';

const wanted: Prompt = { id: 'guitar-01', group: 'guitar', prompt: 'x', tracks: 2, bars: 4, timeSignatures: ['4/4'], pickupAllowed: false, freeTimeAllowed: false };

/** A score of two tracks. "p" before a signature marks a pickup bar, "f" one in free time. */
function score(bars: string, tracks = 2): ScoreFacts {
  return {
    tracks,
    bars: bars.split(' ').map((bar) => ({ signature: bar.replace(/^[pf]/, ''), pickup: bar.startsWith('p'), freeTime: bar.startsWith('f') })),
  };
}

const failed = (facts: ScoreFacts, change: Partial<Prompt> = {}) => offTask(onTask(facts, { ...wanted, ...change }));

test('a score with what was asked for is on task, and more bars are fine', () => {
  expect(failed(score('4/4 4/4 4/4 4/4'))).toEqual([]);
  expect(failed(score('4/4 4/4 4/4 4/4 4/4'))).toEqual([]);
});

test('the number of tracks must be the one asked for', () => {
  expect(failed(score('4/4 4/4 4/4 4/4', 1))).toEqual(['tracks']);
  expect(failed(score('4/4 4/4 4/4 4/4', 3))).toEqual(['tracks']);
});

test('too few bars are off task, and a pickup bar does not count as one', () => {
  expect(failed(score('4/4 4/4 4/4'))).toEqual(['bars']);
  expect(failed(score('p4/4 4/4 4/4 4/4'), { pickupAllowed: true })).toEqual(['bars']);
  expect(failed(score('p4/4 4/4 4/4 4/4 4/4'), { pickupAllowed: true })).toEqual([]);
});

test('the time signatures must appear in their order', () => {
  const change = { timeSignatures: ['3/4', '6/8', '3/4'] };
  expect(failed(score('3/4 3/4 6/8 3/4'), change)).toEqual([]);
  expect(failed(score('3/4 3/4 6/8 6/8'), change)).toEqual(['timeSignatures']);
  expect(failed(score('6/8 3/4 3/4 3/4'), change)).toEqual(['timeSignatures']);
  expect(failed(score('3/4 3/4 3/4 3/4'))).toEqual(['timeSignatures']);
});

test('a pickup bar and a bar in free time need the permission of the prompt, each its own', () => {
  expect(failed(score('p4/4 4/4 4/4 4/4 4/4'))).toEqual(['pickup']);
  expect(failed(score('4/4 f4/4 4/4 4/4'))).toEqual(['freeTime']);
  expect(failed(score('4/4 f4/4 4/4 4/4'), { pickupAllowed: true })).toEqual(['freeTime']);
  expect(failed(score('4/4 f4/4 4/4 4/4'), { freeTimeAllowed: true })).toEqual([]);
});
