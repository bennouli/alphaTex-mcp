import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { constants } from 'node:os';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isAlive, isGoneSoon, sleep } from './support/processes.js';
import { serverPath } from './support/server.js';

const signals = ['SIGTERM', 'SIGINT', 'SIGHUP'] as const;

// Windows has no signals to handle: there, ending a process from outside runs none of its code.
describe.skipIf(process.platform === 'win32')('a signal that asks the server to end', () => {
  it.each(signals)('on %s the owner of an engine kills it, also while it hangs, and leaves', async (signal) => {
    const host = spawn(process.execPath, [resolve('tests/support/signal-host.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });
    const left = once(host, 'exit').then(() => ['the host left before it started its engine']);
    const [printed] = await Promise.race([once(host.stdout, 'data'), left]);
    const engine = Number(String(printed).trim());
    try {
      expect(engine).toBeGreaterThan(0);
      await sleep(300); // long enough for the request that hangs to reach the engine
      expect(isAlive(engine)).toBe(true);
      host.kill(signal);
      const [code] = (await once(host, 'exit')) as [number | null];
      expect(code).toBe(128 + constants.signals[signal]);
      expect(await isGoneSoon(engine)).toBe(true);
    } finally {
      // After a failure the stub would spin on until its own time is up.
      if (isAlive(engine)) process.kill(engine, 'SIGKILL');
      host.kill('SIGKILL');
    }
  });

  it('the server itself is wired that way: SIGTERM ends it with the exit code of a handled signal', async () => {
    const server = spawn(process.execPath, [serverPath], { stdio: ['pipe', 'pipe', 'inherit'] });
    try {
      const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'signal-test', version: '0.0.0' } } };
      server.stdin.write(JSON.stringify(initialize) + '\n');
      await once(server.stdout, 'data'); // the server is up once it has answered
      server.kill('SIGTERM');
      const [code, signal] = (await once(server, 'exit')) as [number | null, string | null];
      expect({ code, signal }).toEqual({ code: 128 + constants.signals.SIGTERM, signal: null });
    } finally {
      server.kill('SIGKILL');
    }
  });
});
