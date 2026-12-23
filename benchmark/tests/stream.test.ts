import { expect, test } from 'vitest';
import { outcomeOf } from '../src/stream.ts';
import { init, limits, result, returns, says, uses } from './support/stream.ts';

const serverTools = ['alphatex_reference', 'alphatex_render', 'alphatex_validate'];
const offered = serverTools.map((tool) => 'mcp__alphatex__' + tool);

function outcome(events: readonly object[], { tools = [] as string[], stderr = '', timedOut = false } = {}) {
  return outcomeOf({ lines: events.map((event) => JSON.stringify(event)), stderr, timedOut }, { model: 'claude-haiku-5-5', tools });
}

test('a finished session is an answer, with what it cost', () => {
  expect(outcome([init(), limits('allowed'), says('Done.'), result()])).toEqual({
    kind: 'answer',
    ended: 'completed',
    text: 'Done.',
    calls: [],
    usage: { turns: 3, seconds: 12.5, costUsd: 0.01, tokens: { input: 8, cacheWrite: 100, cacheRead: 200, output: 300 } },
    session: { client: '2.1.357', tools: [], servers: [], plugins: [], skills: [] },
  });
});

test('counts the calls and reads the verdict of the validator, as JSON or as our text item', () => {
  const report = JSON.stringify({ stage: 'parsed', valid: true, errors: [] });
  const events = [
    init(offered),
    uses('a', 'mcp__alphatex__alphatex_reference'),
    returns('a', [{ type: 'text', text: 'about "valid": false scores' }]),
    uses('b', 'mcp__alphatex__alphatex_validate'),
    returns('b', JSON.stringify({ stage: 'syntax-error', valid: false })),
    uses('c', 'mcp__alphatex__alphatex_validate'),
    returns('c', [{ type: 'text', text: report }]),
    uses('d', 'mcp__alphatex__alphatex_validate'),
    returns('d', 'The text is too long.', true),
    uses('e', 'mcp__alphatex__alphatex_render'),
    result(),
  ];
  expect(outcome(events, { tools: serverTools })).toMatchObject({
    kind: 'answer',
    calls: [
      { tool: 'alphatex_reference', failed: false },
      { tool: 'alphatex_validate', failed: false, valid: false },
      { tool: 'alphatex_validate', failed: false, valid: true },
      { tool: 'alphatex_validate', failed: true },
      { tool: 'alphatex_render', failed: true },
    ],
  });
});

test('running out of turns is an answer without a score', () => {
  const { kind, ended, text } = outcome([init(), says('Let me see'), result({ subtype: 'error_max_turns', is_error: true, result: undefined })]) as never as Record<string, unknown>;
  expect({ kind, ended, text }).toEqual({ kind: 'answer', ended: 'max-turns', text: null });
});

test.each([
  ['the text of a plan limit', [init(), result({ is_error: true, result: "You've hit your session limit · resets 3pm" })]],
  ['the status 429', [init(), result({ is_error: true, api_error_status: 429, result: 'API Error' })]],
  ['a refused limit without a result', [init(), limits('rejected')]],
])('a usage limit does not count: %s', (_, events) => {
  expect(outcome(events)).toMatchObject({ kind: 'outside', reason: 'usage-limit' });
});

test('a session that only talks about limits, or was warned of one, is an answer', () => {
  expect(outcome([init(), limits('allowed_warning'), result({ result: 'You have hit your limit of 4 bars.' })])).toMatchObject({ kind: 'answer' });
});

test.each([
  ['sign-in', [init(), result({ is_error: true, api_error_status: 401, result: 'Please run /login' })]],
  ['client-error', [init(), result({ is_error: true, api_error_status: 529, result: 'Overloaded' })]],
  ['client-error', [init(), result({ subtype: 'error_during_execution' })]],
  ['no-result', [init(), says('Let me')]],
  ['no-result', []],
  ['client-error', [init(), result({ is_error: true, result: undefined })]],
  ['wrong-tools', [init(['Bash']), result()]],
  ['wrong-model', [init(), says('Hi', 'claude-opus-5-6'), result()]],
  ['tool-denied', [init(), result({ permission_denials: [{ tool_name: 'Bash' }] })]],
])('does not count: %s', (reason, events) => {
  expect(outcome(events)).toMatchObject({ kind: 'outside', reason });
});

test('a server arm whose server did not start does not count, and the note says what was there', () => {
  const failed = { ...init(), mcp_servers: [{ name: 'alphatex', status: 'failed' }] };
  expect(outcome([failed, result()], { tools: serverTools })).toEqual({ kind: 'outside', reason: 'wrong-tools', detail: 'offered: ; servers: alphatex (failed)' });
});

test('an error of the client is noted with its kind and its words', () => {
  expect(outcome([init(), result({ subtype: 'error_during_execution', result: undefined })], { stderr: 'crashed' })).toEqual({
    kind: 'outside',
    reason: 'client-error',
    detail: 'error_during_execution: crashed',
  });
});

test('names the plugins and servers of a session, without the parts Claude Code brings along', () => {
  const session = { ...init(offered), plugins: [{ name: 'own-part', path: 'builtin' }, { name: 'extra', path: '/x' }], skills: ['s'] };
  expect(outcome([session, result()], { tools: serverTools })).toMatchObject({ session: { servers: ['alphatex (connected)'], plugins: ['extra'], skills: ['s'], tools: serverTools } });
});

test('a session the runner ended does not count, and what the client said is kept', () => {
  expect(outcome([init()], { timedOut: true, stderr: 'waiting' })).toEqual({ kind: 'outside', reason: 'timed-out', detail: 'waiting' });
});

test('lines that are no events are passed over', () => {
  const lines = ['', 'not json', JSON.stringify({ type: 'new-kind' }), JSON.stringify(init()), JSON.stringify(result())];
  expect(outcomeOf({ lines, stderr: '', timedOut: false }, { model: 'claude-haiku-5-5', tools: [] })).toMatchObject({ kind: 'answer', text: 'Done.' });
});
