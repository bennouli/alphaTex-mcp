import { resolve } from 'node:path';
import { Client, type ClientOptions } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

/**
 * The server that the global setup has just built from the project in the current directory.
 * Taken from the current directory, not from this file's place, so that mutator's copies of the project test their own build.
 */
export const serverPath = resolve('dist/server.js');

/** The stdio transport hands the server only a short list of variables, so coverage has to be passed on by hand. */
export function coverageEnvironment(): Record<string, string> {
  const directory = process.env.NODE_V8_COVERAGE;
  return directory === undefined ? {} : { NODE_V8_COVERAGE: directory };
}

/** How a server process is started: the program and its arguments. */
export interface Launch {
  readonly command: string;
  readonly args: string[];
}

/** The way an MCP host starts the server. */
const plainLaunch: Launch = { command: process.execPath, args: [serverPath] };

/**
 * Starts the built server and connects a client to it over stdio.
 * @param name What the client calls itself. The server gives a client it knows by name a larger image budget.
 */
export async function connect(environment: Record<string, string> = {}, options: ClientOptions = {}, launch: Launch = plainLaunch, name = 'alphatex-mcp-tests'): Promise<Client> {
  const client = new Client({ name, version: '0.0.0' }, options);
  await client.connect(new StdioClientTransport({ ...launch, env: { ...coverageEnvironment(), ...environment } }));
  return client;
}

/** A score without problems, and what the tool says about it. */
export const goodScore = ':4 3.3 4.3 5.3 6.3 |';
export const goodText = 'VALID: 0 errors, 0 warnings. 1 track (unnamed), 1 bar, 4/4.\n\nAll checks ran.\nNext: call alphatex_render to see the score.';

export interface ToolAnswer {
  readonly isError: boolean;
  /** What a model reads. */
  readonly text: string;
  /** The structured content, when the answer has one. */
  readonly structured: unknown;
}

/** Calls alphatex_validate with any arguments and returns what comes back. */
export async function callValidate(client: Client, args: Record<string, unknown>): Promise<ToolAnswer> {
  const result = await client.callTool({ name: 'alphatex_validate', arguments: args });
  const text = result.content.map((block) => (block.type === 'text' ? block.text : `[${block.type}]`)).join('\n');
  return { isError: result.isError === true, text, structured: result.structuredContent };
}

/** Calls alphatex_validate on a score. */
export function validate(client: Client, alphatex: string): Promise<ToolAnswer> {
  return callValidate(client, { alphatex });
}

/** The SDK client waits 2 s for the server to leave before it sends SIGTERM. Well under that means the server left on its own. */
export const promptlyMs = 1500;

/** Disconnects the client and returns how long the server took to leave. */
export async function closingTimeMs(client: Client): Promise<number> {
  const started = performance.now();
  await client.close();
  return performance.now() - started;
}
