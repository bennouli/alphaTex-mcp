import { execFileSync } from 'node:child_process';
import type { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { expect, it } from 'vitest';
import { isAlive, isGoneSoon, sleep } from './support/processes.js';
import { closingTimeMs, connect, goodScore, goodText, promptlyMs, validate } from './support/server.js';

it('leaves on its own when the client disconnects, also after the engine was started', async () => {
  const client = await connect();
  expect((await validate(client, goodScore)).text).toBe(goodText);
  expect(await closingTimeMs(client)).toBeLessThan(promptlyMs);
});

it('refuses the chord that once exhausted the memory of the engine before alphaTab sees it', async () => {
  const client = await connect();
  try {
    // 200 notes, 20,000 times over, in 611 characters. alphaTab needs more than the 512 MB of the engine for it.
    const chord = '(' + Array.from({ length: 200 }, (_, index) => 'CDEFGAB'[index % 7] + '2').join(' ') + ')';
    expect(await validate(client, chord + '.4*20000 |')).toEqual({
      isError: true,
      text: 'too-many-beats: the *n multipliers add up to 4,000,000 beats, where a chord counts once for each of its notes and an effect counts too; the limit is 50,000. Use smaller multipliers.',
      structured: undefined,
    });
  } finally {
    await client.close();
  }
});

/** The process of the engine: the only child of the server that the client started. */
function enginePid(client: Client): number {
  const { transport } = client;
  if (!(transport instanceof StdioClientTransport)) throw new Error('The client has no server process.');
  return Number(execFileSync('pgrep', ['-P', String(transport.pid)], { encoding: 'utf8' }));
}

/** Within every limit, and it takes the engine seconds to draw. */
const slowScore = { name: 'alphatex_render', arguments: { alphatex: 'C4*50000 |' } };

it.skipIf(process.platform === 'win32')('a call that the client cancels ends at once, and the next call does not wait for it', async () => {
  const client = await connect();
  try {
    expect((await validate(client, goodScore)).text).toBe(goodText);
    const engine = enginePid(client);
    const cancel = new AbortController();
    const drawing = client.callTool(slowScore, { signal: cancel.signal });
    const queued = client.callTool(slowScore, { signal: cancel.signal });
    const next = validate(client, goodScore);
    await sleep(300);
    const started = performance.now();
    cancel.abort('changed my mind');
    await expect(drawing).rejects.toThrow('changed my mind');
    await expect(queued).rejects.toThrow('changed my mind');
    expect((await next).text).toBe(goodText);
    expect(performance.now() - started).toBeLessThan(promptlyMs);
    expect(isAlive(engine)).toBe(false);
  } finally {
    await client.close();
  }
});

it.skipIf(process.platform === 'win32')('leaves with its engine when the client disconnects while calls are running and waiting', async () => {
  const client = await connect();
  expect((await validate(client, goodScore)).text).toBe(goodText);
  const engine = enginePid(client);
  const calls = [client.callTool(slowScore), client.callTool(slowScore), validate(client, goodScore)].map((call) => call.catch(() => 'closed'));
  await sleep(300);
  expect(await closingTimeMs(client)).toBeLessThan(promptlyMs);
  expect(await Promise.all(calls)).toEqual(['closed', 'closed', 'closed']);
  expect(await isGoneSoon(engine)).toBe(true);
});

// Windows has no pgrep. The same death is tested there on the engine client alone, in engine-client.test.ts.
it.skipIf(process.platform === 'win32')('answers with a tool error when the engine dies over a score, and serves the next call with a new engine', async () => {
  const client = await connect();
  try {
    expect((await validate(client, goodScore)).text).toBe(goodText);
    const engine = enginePid(client);
    const drawing = client.callTool(slowScore);
    await sleep(300);
    process.kill(engine, 'SIGKILL');
    expect(await drawing).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'engine-exited: the process that runs alphaTab stopped while it drew this score, most likely at its memory limit of 512 MB, so there is no result. Draw fewer bars or fewer tracks with startBar, barCount and tracks, and call the tool again.' }],
    });
    expect((await validate(client, goodScore)).text).toBe(goodText);
    expect(enginePid(client)).not.toBe(engine);
  } finally {
    await client.close();
  }
});
