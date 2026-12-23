import { expect, test } from 'vitest';
import { readPrompts } from '../src/files.ts';
import { spread } from '../src/prompts.ts';

const { prompts } = await readPrompts();

test('there are 30 prompts, spread over the groups as designed', () => {
  expect(prompts).toHaveLength(30);
  for (const [group, count] of Object.entries(spread)) expect(prompts.filter((prompt) => prompt.group === group), group).toHaveLength(count);
});

test('every prompt says what it is judged by: the bars and the time signatures', () => {
  for (const { id, prompt, bars, timeSignatures } of prompts) {
    expect(prompt, id).toMatch(new RegExp('\\b' + bars + '(-bar| bars| full bars)|8 bars in total|' + bars + ' bars long'));
    for (const signature of timeSignatures) expect(prompt, id).toContain(signature);
  }
});

test('a pickup is asked for exactly where it is allowed', () => {
  for (const { id, prompt, pickupAllowed } of prompts) expect(/pickup/.test(prompt), id).toBe(pickupAllowed);
});

test('no prompt speaks alphaTex', () => {
  for (const { id, prompt } of prompts) expect(prompt, id).not.toMatch(/alpha\s?te?x|alphatab|\\|\{|\bvalid/i);
});

test('the features of the design all occur', () => {
  const all = prompts.map(({ prompt }) => prompt).join('\n');
  for (const feature of ['triplet', 'quintuplet', 'dotted', 'pickup', 'repeat signs', 'two voices', 'bend', 'slide', 'hammer-on', '3/4', '6/8']) expect(all).toContain(feature);
  expect(prompts.filter(({ timeSignatures }) => timeSignatures.length > 1).length).toBeGreaterThanOrEqual(3);
});
