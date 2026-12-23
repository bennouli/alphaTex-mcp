import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { argumentsOf, claudeCode, environmentOf } from '../src/claude-code.ts';

const client = join(import.meta.dirname, 'support', 'client.mjs');
chmodSync(client, 0o755);
const request = { prompt: 'Write a riff', model: 'some-model', arm: 'baseline' } as const;

const valueOf = (args: readonly string[], flag: string) => args[args.indexOf(flag) + 1];

test('both arms get the same command line but for the server and the leave to use its tools', () => {
  const baseline = argumentsOf(request, '/x/server.js');
  const server = argumentsOf({ ...request, arm: 'server' }, '/x/server.js');
  expect(valueOf(baseline, '--mcp-config')).toBe('{"mcpServers":{}}');
  expect(JSON.parse(valueOf(server, '--mcp-config') as string).mcpServers.alphatex.args).toEqual(['/x/server.js']);
  const at = server.indexOf('--allowedTools');
  const alike = server.toSpliced(at, 2).map((arg) => (arg.startsWith('{') ? '{"mcpServers":{}}' : arg));
  expect(alike).toEqual(baseline);
  expect(server[at + 1]).toBe('mcp__alphatex__alphatex_reference,mcp__alphatex__alphatex_render,mcp__alphatex__alphatex_validate');
});

test('a trial has no built-in tools, 12 turns, and says which model it wants', () => {
  const args = argumentsOf(request, '/x/server.js');
  expect(valueOf(args, '--tools')).toBe('');
  expect(valueOf(args, '--max-turns')).toBe('12');
  expect(valueOf(args, '--model')).toBe('some-model');
  expect(args).toEqual(expect.arrayContaining(['--strict-mcp-config', '--restricted', '--disable-slash-commands', '--no-session-persistence']));
});

test('a trial inherits nothing of the session that started it', () => {
  const environment = environmentOf({ PATH: '/bin', HOME: '/h', CLAUDE_CODE_SESSION_ID: 'x', CLAUDECODE: '1', ANTHROPIC_API_KEY: 'k' }, '/config');
  expect(environment).toMatchObject({ PATH: '/bin', HOME: '/h' });
  for (const name of ['CLAUDE_CODE_SESSION_ID', 'CLAUDECODE', 'ANTHROPIC_API_KEY', 'CLAUDE_CONFIG_DIR']) expect(environment).not.toHaveProperty(name);
});

test('with a token of its own a trial leaves the configuration of the user alone', () => {
  expect(environmentOf({ CLAUDE_CODE_OAUTH_TOKEN: 't' }, '/config')).toMatchObject({ CLAUDE_CODE_OAUTH_TOKEN: 't', CLAUDE_CONFIG_DIR: '/config' });
});

test('starts the client in an empty folder that is gone afterwards', async () => {
  vi.stubEnv('CLAUDE_CODE_SESSION_ID', 'x');
  const outcome = await claudeCode('/x/server.js', client).run(request);
  vi.unstubAllEnvs();
  const seen = JSON.parse((outcome as { text: string }).text.split('\n')[0] as string);
  expect(seen.files).toEqual([]);
  expect(seen.env).not.toContain('CLAUDE_CODE_SESSION_ID');
  expect(seen.args).toEqual(argumentsOf(request, '/x/server.js'));
  expect(existsSync(seen.folder)).toBe(false);
});

test('a client that does not come to an end is ended, and the trial does not count', async () => {
  expect(await claudeCode('/x/server.js', client, 500).run({ ...request, model: 'hanging' })).toMatchObject({ kind: 'outside', reason: 'timed-out' });
});

test('a client that cannot be started is an error of the set-up', async () => {
  await expect(claudeCode('/x/server.js', '/no/such/client').run(request)).rejects.toThrow('ENOENT');
});
