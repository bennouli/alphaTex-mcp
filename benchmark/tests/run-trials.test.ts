import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { trialsOf } from '../src/plan.ts';
import type { Prompt } from '../src/prompts.ts';
import { runTrials } from '../src/run-trials.ts';
import type { TrialRequest } from '../src/runner.ts';
import { type Store, storeIn } from '../src/store.ts';
import type { Answer, Outcome, OutsideReason } from '../src/stream.ts';

let folder: string;
let store: Store;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'benchmark-test-'));
  store = storeIn(folder, { home: '/home/ada', names: ['ada'] });
});
afterEach(() => rm(folder, { recursive: true }));

const prompts: Prompt[] = ['bass-01', 'bass-02', 'bass-03'].map((id) => ({
  id,
  group: 'bass',
  prompt: 'text of ' + id,
  tracks: 1,
  bars: 4,
  timeSignatures: ['4/4'],
  pickupAllowed: false,
  freeTimeAllowed: false,
}));
const keys = trialsOf({ prompts: prompts.map(({ id }) => id), models: ['m'], arms: ['baseline', 'server'], trials: 1 });

const answer: Answer = {
  kind: 'answer',
  ended: 'completed',
  text: 'by ada in /home/ada',
  calls: [],
  usage: { turns: 1, seconds: 1, costUsd: 0.1, tokens: { input: 1, cacheWrite: 1, cacheRead: 1, output: 1 } },
  session: { client: '1', tools: [], servers: [], plugins: [], skills: [] },
};
const outside = (reason: OutsideReason): Outcome => ({ kind: 'outside', reason, detail: 'why' });

/** Runs the plan with the outcomes given, one for each request, and an answer when they are used up. */
async function run(outcomes: readonly Outcome[] = [], jobs = 1) {
  const requests: TrialRequest[] = [];
  const said: string[] = [];
  const runner = {
    run: async (request: TrialRequest) => {
      requests.push(request);
      return outcomes[requests.length - 1] || answer;
    },
  };
  const end = await runTrials(keys, { prompts, runner, store, jobs, say: (line) => said.push(line) });
  return { end, requests, said };
}

test('the arms of a prompt run one after the other, and rounds after each other', () => {
  const plan = trialsOf({ prompts: ['a', 'b'], models: ['m'], arms: ['baseline', 'server'], trials: 2 });
  expect(plan.map(({ prompt, arm, trial }) => [prompt, arm, trial].join(' '))).toEqual(
    ['a baseline 1', 'a server 1', 'b baseline 1', 'b server 1', 'a baseline 2', 'a server 2', 'b baseline 2', 'b server 2'],
  );
});

test('runs every trial once and never again', async () => {
  const first = await run();
  expect(first.end).toEqual({ finished: 6, kept: 0, stopped: null, open: 0 });
  expect(first.requests[1]).toEqual({ prompt: 'text of bass-01', model: 'm', arm: 'server' });
  const second = await run();
  expect(second.end).toEqual({ finished: 0, kept: 6, stopped: null, open: 0 });
  expect(second.requests).toEqual([]);
});

test('side by side, too, every trial runs once', async () => {
  const { end, requests } = await run([], 4);
  expect(end.finished).toBe(6);
  expect(new Set(requests.map(({ prompt, arm }) => prompt + arm)).size).toBe(6);
});

test('stops at the first usage limit, keeps what it has and goes on later', async () => {
  const first = await run([answer, outside('usage-limit')]);
  expect(first.requests).toHaveLength(2);
  expect(first.end).toEqual({ finished: 1, kept: 0, stopped: outside('usage-limit'), open: 5 });
  expect(await store.trials()).toHaveLength(1);
  const second = await run();
  expect(second.end).toEqual({ finished: 5, kept: 1, stopped: null, open: 0 });
});

test('a trial that does not count leaves a note, no trial, and is run again', async () => {
  const first = await run([outside('client-error')]);
  expect(first.end).toEqual({ finished: 5, kept: 0, stopped: null, open: 1 });
  expect(JSON.parse(await readFile(join(folder, 'not-counted.jsonl'), 'utf8'))).toMatchObject({ prompt: 'bass-01', arm: 'baseline', reason: 'client-error' });
  expect((await run()).requests).toEqual([{ prompt: 'text of bass-01', model: 'm', arm: 'baseline' }]);
});

test('says in one line what became of each trial', async () => {
  const { said } = await run([answer, outside('timed-out')]);
  expect(said.slice(0, 2)).toEqual(['bass-01 m baseline 1: completed, 1 turns, 1 s, 0.1000 USD', 'bass-01 m server 1: not counted, timed-out (why)']);
});

test('three failures in a row stop the run, three with an answer between them do not', async () => {
  const failure = outside('timed-out');
  expect((await run([failure, failure, answer, failure])).end).toMatchObject({ finished: 3, stopped: null });
  await rm(folder, { recursive: true });
  expect((await run([answer, failure, failure, answer])).end).toMatchObject({ finished: 4, stopped: null });
  await rm(folder, { recursive: true });
  expect((await run([failure, failure, failure])).end).toMatchObject({ finished: 0, stopped: failure });
});

test('no file names whoever ran it, and no half-written file stays', async () => {
  await run();
  const [record] = await store.trials();
  expect(record).toMatchObject({ key: keys[0], answer: { text: 'by [name] in ~' } });
  expect(record?.startedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  expect((await readdir(folder, { recursive: true })).filter((name) => name.endsWith('.part'))).toEqual([]);
});

test('an empty folder has no conditions and no trials; begun conditions are read back', async () => {
  expect(await store.conditions()).toBeNull();
  expect(await store.trials()).toEqual([]);
  const conditions = { server: 's', alphaTab: '1', systemPrompt: 'p', maxTurns: 12, prompts: 'x' };
  await store.begin(conditions);
  expect(await store.conditions()).toEqual(conditions);
});
