/** Runs a trial in headless Claude Code, kept apart from everything the user has set up. */
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Arm, MAX_TURNS, SYSTEM_PROMPT, toolsOf } from './plan.ts';
import type { Runner, TrialRequest } from './runner.ts';
import { outcomeOf, type Printed } from './stream.ts';

/** A trial that takes longer hangs. The longest of the pilot took a small part of this. */
const TIME_LIMIT_MS = 15 * 60_000;

/** The command line of a trial. */
export function argumentsOf({ prompt, model, arm }: TrialRequest, serverScript: string): string[] {
  const servers = arm === 'server' ? { alphatex: { command: process.execPath, args: [serverScript] } } : {};
  return [
    ...['-p', prompt, '--model', model, '--system-prompt', SYSTEM_PROMPT, '--max-turns', String(MAX_TURNS)],
    // No built-in tool, and no MCP server but the one named here.
    ...['--tools', '', '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: servers })],
    // The tools of that server run without a question, and anything else is refused.
    ...['--permission-mode', 'dontAsk', ...allowed(arm)],
    // No settings, plugins, skills, browser or stored session.
    ...['--restricted', '--setting-sources', 'project', '--disable-slash-commands', '--no-chrome', '--no-session-persistence'],
    ...['--output-format', 'stream-json', '--verbose'],
  ];
}

function allowed(arm: Arm): string[] {
  const tools = toolsOf(arm).map((tool) => 'mcp__alphatex__' + tool);
  return tools.length > 0 ? ['--allowedTools', tools.join(',')] : [];
}

/** What a trial needs from the environment. A session started from another Claude Code session would inherit its CLAUDE* variables. */
const passedOn = ['PATH', 'HOME', 'USER', 'LANG', 'LC_ALL', 'TMPDIR', 'HTTPS_PROXY', 'NODE_EXTRA_CA_CERTS'];

/**
 * The environment of a trial. Claude Code tells the model the email address of the account it is
 * signed in with, and no flag stops that. With a token from `claude setup-token` in
 * CLAUDE_CODE_OAUTH_TOKEN the trial gets an empty configuration folder instead of the user's.
 */
export function environmentOf(environment: NodeJS.ProcessEnv, configFolder: string): NodeJS.ProcessEnv {
  const token = environment['CLAUDE_CODE_OAUTH_TOKEN'];
  return {
    ...Object.fromEntries(passedOn.flatMap((name) => (environment[name] === undefined ? [] : [[name, environment[name]]]))),
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
    ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
    DISABLE_AUTOUPDATER: '1',
    ...(token && { CLAUDE_CODE_OAUTH_TOKEN: token, CLAUDE_CONFIG_DIR: configFolder }),
  };
}

function printedBy(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv, limitMs: number): Promise<Printed> {
  return new Promise((resolve, reject) => {
    const client = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    client.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    client.stderr.on('data', (chunk: Buffer) => err.push(chunk));
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      client.kill('SIGTERM');
    }, limitMs);
    client.on('error', reject);
    client.on('close', () => {
      clearTimeout(timer);
      resolve({ lines: Buffer.concat(out).toString('utf8').split('\n'), stderr: Buffer.concat(err).toString('utf8'), timedOut });
    });
  });
}

/**
 * @param serverScript The built server.js that the server arm starts.
 * @param command Tests pass a stand-in.
 * @param limitMs After this long the client is ended.
 */
export function claudeCode(serverScript: string, command = 'claude', limitMs = TIME_LIMIT_MS): Runner {
  return {
    async run(request) {
      const folder = await mkdtemp(join(tmpdir(), 'session-'));
      const [work, config] = [join(folder, 'work'), join(folder, 'config')];
      try {
        await Promise.all([mkdir(work), mkdir(config)]);
        const printed = await printedBy(command, argumentsOf(request, serverScript), work, environmentOf(process.env, config), limitMs);
        return outcomeOf(printed, { model: request.model, tools: toolsOf(request.arm) });
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    },
  };
}
