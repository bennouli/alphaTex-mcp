#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { EngineClient } from './engine/client.js';
import { TIME_LIMITS_MS } from './limits.js';
import { settingsFrom } from './settings.js';
import { killEngineOnSignal } from './shutdown.js';
import { instructions } from './texts.js';
import { registerPrompt } from './tools/prompt.js';
import { registerReference } from './tools/reference.js';
import { registerRenderTool } from './tools/render.js';
import { registerValidateTool } from './tools/validate.js';

const packageJson: { name: string; version: string } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// A setting that makes no sense stops the server here, before a client connects: ignoring it would hide the mistake.
const environment = settingsFrom(process.env);
if (!environment.ok) {
  console.error(packageJson.name + ': ' + environment.message);
  process.exit(1);
}
const { settings } = environment;

// One engine for the whole process: serveStdio may ask the factory for more than one server instance.
const engine = new EngineClient(fileURLToPath(new URL('./engine/child.js', import.meta.url)), TIME_LIMITS_MS);
killEngineOnSignal(engine);

serveStdio(() => {
  const server = new McpServer(
    { name: 'alphatex', version: packageJson.version },
    // stdout is the MCP wire, and the SDK's default logger writes debug output there.
    { instructions, logger: { debug: console.error, warn: console.error } },
  );
  registerValidateTool(server, engine);
  registerRenderTool(server, engine, settings);
  registerReference(server, engine);
  registerPrompt(server);
  // Without this the engine's channel, and the requests that run or wait, would keep the server alive after the client has gone.
  server.server.onclose = () => engine.stop();
  return server;
});
