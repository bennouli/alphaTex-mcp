import { expect, test } from 'vitest';
import type { Judgement } from '../src/judge.ts';
import type { Arm } from '../src/plan.ts';
import { reportText } from '../src/report-text.ts';
import { type JudgedTrial, summaryOf } from '../src/summary.ts';

const good: Judgement = {
  found: true,
  valid: true,
  validByAlphaTab: true,
  onTask: { tracks: true, bars: true, timeSignatures: true, pickup: true, freeTime: true },
  passed: true,
  errors: [],
  warnings: [],
  errorCount: 0,
  warningCount: 0,
  signatures: ['4/4'],
};
const error = (id: string) => ({ id, message: 'about ' + id });
const short: Judgement = { ...good, valid: false, passed: false, errors: [error('bar-too-short'), error('bar-too-short')], warnings: ['instrument-unknown'], warningCount: 1 };
const unread: Judgement = { ...good, valid: false, validByAlphaTab: false, onTask: null, passed: false, errors: [error('AT202'), error('bar-too-short')], warnings: ['x', 'y'], warningCount: 2 };
const fewBars: Judgement = { ...good, passed: false, onTask: { ...(good.onTask as NonNullable<Judgement['onTask']>), bars: false } };
const noScore: Judgement = { ...good, found: false, valid: false, validByAlphaTab: false, onTask: null, passed: false };

function trial(prompt: string, arm: Arm, judgement: Judgement, trial = 1): JudgedTrial {
  const server = arm === 'server';
  return {
    key: { prompt, model: 'm', arm, trial },
    usage: { turns: server ? 4 : 1, seconds: 10, costUsd: 0.02, tokens: { input: 1, cacheWrite: 10, cacheRead: 100, output: trial * 1000 } },
    calls: server ? [{ tool: 'alphatex_validate', failed: false, valid: false }, { tool: 'alphatex_validate', failed: false, valid: true }] : [],
    judgement,
  };
}

const prompts = Array.from({ length: 10 }, (_, index) => 'p' + index);
const every = (arm: Arm, judgement: Judgement) => prompts.map((prompt) => trial(prompt, arm, judgement));
const verdict = (trials: JudgedTrial[]) => summaryOf(trials, prompts).comparisons[0]?.verdict;

test('gives the figures of each arm', () => {
  const { cells } = summaryOf([trial('p0', 'baseline', short), trial('p1', 'baseline', unread, 3), trial('p2', 'baseline', fewBars), trial('p3', 'baseline', good), trial('p0', 'server', good)], prompts);
  const [baseline, server] = cells;
  expect(baseline).toMatchObject({ arm: 'baseline', trials: 4, passed: 0.25, valid: 0.5, validByAlphaTab: 0.75, turns: 1, calls: {} });
  // Only the three scores that alphaTab reads: 1, 0 and 0 warnings.
  expect(baseline?.warnings).toBeCloseTo(1 / 3, 10);
  expect(baseline?.tokens).toEqual({ input: 1, cacheWrite: 10, cacheRead: 100, output: 1500 });
  expect(baseline?.rules).toEqual([{ id: 'bar-too-short', scores: 2, errors: 3 }, { id: 'AT202', scores: 1, errors: 1 }]);
  expect(server).toMatchObject({ arm: 'server', trials: 1, passed: 1, turns: 4, calls: { alphatex_validate: 2 }, costUsd: 0.02, seconds: 10 });
});

test('an arm whose scores alphaTab never reads has no warnings to count', () => {
  expect(summaryOf([trial('p0', 'baseline', unread)], prompts).cells[0]?.warnings).toBeNull();
});

test('pairs the arms by prompt over all of its trials', () => {
  const { comparisons } = summaryOf([trial('p0', 'baseline', short), trial('p0', 'baseline', good, 2), trial('p0', 'server', good), trial('p1', 'baseline', short), trial('p2', 'server', good)], prompts);
  expect(comparisons).toEqual([{ model: 'm', prompts: 1, interval: { difference: 0.5, low: 0.5, high: 0.5 }, verdict: 'incomplete' }]);
});

test('lists the rule that most scores broke first, then the one with more errors', () => {
  const broke = (...ids: string[]) => ({ ...short, errors: ids.map(error) });
  const trials = [broke('a', 'b', 'b', 'c'), broke('d', 'd', 'd'), broke('c')].map((judgement, index) => trial('p' + index, 'baseline', judgement));
  expect(summaryOf(trials, prompts).cells[0]?.rules.map(({ id }) => id)).toEqual(['c', 'd', 'b', 'a']);
});

test('one score that alphaTab reads is enough to count warnings, and those a report does not list count too', () => {
  expect(summaryOf([trial('p0', 'baseline', { ...short, warningCount: 40 })], prompts).cells[0]?.warnings).toBe(40);
});

test('90% is enough: for the server arm to succeed, and for the baseline to leave no room', () => {
  const nine = (arm: Arm) => every(arm, good).map((one, index) => (index < 1 ? { ...one, judgement: short } : one));
  expect(verdict([...every('baseline', short), ...nine('server')])).toBe('met');
  expect(verdict([...nine('baseline'), ...every('server', good)])).toBe('no-room');
});

test('success needs every prompt, 90% in the server arm and an interval above zero', () => {
  expect(verdict([...every('baseline', short), ...every('server', good)])).toBe('met');
  expect(verdict([...every('baseline', short), ...every('server', good).slice(1)])).toBe('incomplete');
  const eight = every('server', good).map((one, index) => (index < 2 ? { ...one, judgement: short } : one));
  expect(verdict([...every('baseline', short), ...eight])).toBe('not-met');
  expect(verdict([...every('baseline', good), ...every('server', good)])).toBe('no-room');
  // One prompt of ten makes no interval above zero, though both arms are complete and the server reaches 100%.
  const [first, second, ...others] = every('baseline', good) as [JudgedTrial, JudgedTrial, ...JudgedTrial[]];
  const almost = [{ ...first, judgement: short }, { ...second, judgement: short }, ...others];
  expect(verdict([...almost, ...every('server', good)])).toBe('not-met');
});

test('the report names what failed and why, in ISO dates', () => {
  const trials = [trial('p0', 'baseline', short), trial('p1', 'baseline', fewBars), trial('p2', 'baseline', noScore), trial('p0', 'server', good)];
  const head = { from: '2026-12-23', to: '2026-12-24', clients: ['2.1.357'], alphaTab: '1.9.0', server: 'aaaa', judge: 'aaaa' };
  const text = reportText(head, summaryOf(trials, prompts), trials);
  expect(text).toContain('Trials from 2026-12-23 to 2026-12-24, Claude Code 2.1.357, alphaTab 1.9.0.');
  expect(text).toContain('| m | baseline | 3 | 0% | 33% | 67% | 0.50 |');
  expect(text).toContain('| m | server | 4.0 | validate 2.0 | 1 | 10 | 100 | 1,000 | 0.0200 | 10 |');
  expect(text).toContain('| m | baseline | p0 | 1 | not valid: bar-too-short |');
  expect(text).toContain('| m | baseline | p1 | 1 | off task: bars |');
  expect(text).toContain('| m | baseline | p2 | 1 | no score in the answer |');
  expect(text).toContain('| m | 1 | 100.0 | 100.0 to 100.0 | none: not every prompt has a trial in both arms |');
  expect(text).not.toContain('another build');
  expect(reportText({ ...head, judge: 'bbbb' }, summaryOf(trials, prompts), trials)).toContain('another build');
});
