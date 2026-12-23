import { expect, test } from 'vitest';
import { packageRoot } from '../src/build.ts';
import { checkerOf, judge } from '../src/judge.ts';
import type { Prompt } from '../src/prompts.ts';

/** These tests take the build in dist/ as it is. `npm run build` in the package makes it. */
const checker = await checkerOf({ folder: packageRoot, sha: '' });
const wanted: Prompt = { id: 'guitar-01', group: 'guitar', prompt: 'x', tracks: 1, bars: 2, timeSignatures: ['4/4'], pickupAllowed: false, freeTimeAllowed: false };

const answer = (alphatex: string) => 'Here it is:\n\n```alphatex\n' + alphatex + '\n```\n';
const judged = (alphatex: string, change: Partial<Prompt> = {}) => judge(answer(alphatex), { ...wanted, ...change }, checker);

test('a valid score with what was asked for passes', () => {
  expect(judged('3.3.4 5.3 7.3 5.3 | 3.3.1 |')).toMatchObject({ found: true, valid: true, validByAlphaTab: true, passed: true, errors: [], signatures: ['4/4'] });
});

test('a bar of the wrong length is an error of ours alone', () => {
  const judgement = judged('3.3.4 5.3 7.3 | 3.3.1 |');
  expect(judgement).toMatchObject({ valid: false, validByAlphaTab: true, passed: false });
  expect(judgement.errors.map(({ id }) => id)).toEqual(['bar-too-short']);
});

test('a text that alphaTab cannot read is invalid by both, and nothing is known about the task', () => {
  const judgement = judged('3.3.4 5.3 & | 3.3.1 |');
  expect(judgement).toMatchObject({ valid: false, validByAlphaTab: false, onTask: null, passed: false });
  expect(judgement.errors[0]?.id).toMatch(/^AT\d{3}$/);
});

test('a valid score that is off task does not pass', () => {
  expect(judged('3.3.1 |')).toMatchObject({ valid: true, passed: false, onTask: { bars: false, tracks: true } });
});

test('a pickup and free time hide a wrong length, and are off task unless allowed', () => {
  const pickup = '\\ac 3.3.4 | 3.3.1 | 3.3.1 |';
  expect(judged(pickup)).toMatchObject({ valid: true, passed: false, onTask: { pickup: false } });
  expect(judged(pickup, { pickupAllowed: true })).toMatchObject({ passed: true });
  expect(judged('3.3.1 | \\ft 3.3.4 | 3.3.4 |')).toMatchObject({ passed: false, onTask: { freeTime: false } });
});

test('counts the tracks and reads the signatures that alphaTab applies', () => {
  const two = '\\track "A" 3.3.1 | \\ts (3 4) 3.3.2{d} | \\track "B" 3.3.1 | 3.3.2{d} |';
  expect(judged(two, { tracks: 2, timeSignatures: ['4/4', '3/4'] })).toMatchObject({ passed: true, signatures: ['4/4', '3/4'] });
});

test('a warning does not fail a score and is recorded', () => {
  const judgement = judged('\\track "A" { instrument piano } C4.1 | C4.1 |');
  expect(judgement).toMatchObject({ valid: true, passed: true, warnings: ['instrument-unknown'] });
});

test('counts the problems beyond the 25 that a report lists', () => {
  const judgement = judged('99.3.4 '.repeat(40) + '|');
  expect(judgement.warnings.length).toBeLessThan(40);
  expect(judgement.warningCount).toBe(40);
  expect(judgement.errorCount).toBe(1);
});

test('an answer without a score fails', () => {
  expect(judge('I cannot do that.', wanted, checker)).toMatchObject({ found: false, valid: false, passed: false });
  expect(judge(null, wanted, checker)).toMatchObject({ found: false, passed: false });
});

test('a text over the limits of the tool fails and is not parsed', () => {
  const judgement = judged('3.3.4*99999999 |');
  expect(judgement).toMatchObject({ found: true, valid: false, validByAlphaTab: false, onTask: null });
  expect(judgement.errors).toEqual([{ id: 'too-many-beats', message: '99999999 is over the limit of 50000' }]);
});

test('names the alphaTab it judges with', () => {
  expect(checker.alphaTab).toMatch(/^\d+\.\d+\.\d+$/);
});
