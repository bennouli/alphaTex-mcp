import { expect, test } from 'vitest';
import { optionsOf } from '../src/options.ts';

const read = (line: string) => optionsOf(line.split(' '), ['bass-01', 'bass-02']);

test('without a choice a run covers every prompt, the three models and both arms, one at a time', () => {
  expect(read('--results out --trials 3')).toEqual({
    results: 'out',
    plan: { prompts: ['bass-01', 'bass-02'], models: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'], arms: ['baseline', 'server'], trials: 3 },
    jobs: 1,
    dryRun: false,
  });
});

test('every part can be chosen', () => {
  expect(read('--results out --trials 1 --prompts bass-02 --models a,b --arms server --jobs 4 --dry-run')).toEqual({
    results: 'out',
    plan: { prompts: ['bass-02'], models: ['a', 'b'], arms: ['server'], trials: 1 },
    jobs: 4,
    dryRun: true,
  });
});

test('how many trials to run is never guessed, because they cost', () => {
  expect(() => read('--results out')).toThrow('--trials must be a whole number from 1');
});

test.each([
  ['--trials 1', '--results must name a folder'],
  ['--results out --trials 0', '--trials must be a whole number'],
  ['--results out --trials 1 --jobs x', '--jobs must be a whole number'],
  ['--results out --trials 1 --prompts bass-09', 'Unknown prompt: bass-09. Known: bass-01, bass-02'],
  ['--results out --trials 1 --arms both', 'Unknown arm: both'],
  ['--results out --trials 1 --fast', "Unknown option '--fast'"],
])('says what is wrong with %s', (line, message) => {
  expect(() => read(line)).toThrow(message);
});
