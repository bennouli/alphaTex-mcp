#!/usr/bin/env node
// Stands in for Claude Code. It prints one session: a line that tells what it was started with, and a
// score of one bar. Asked for the model "limited" it has hit its usage limit, and for "hanging" it never ends.
import { readdirSync } from 'node:fs';

const args = process.argv.slice(2);
const model = args[args.indexOf('--model') + 1];
const seen = { args, env: Object.keys(process.env).sort(), folder: process.cwd(), files: readdirSync('.') };
const print = (event) => console.log(JSON.stringify(event));
print({ type: 'system', subtype: 'init', claude_code_version: '0', tools: [], mcp_servers: [] });
if (model === 'hanging') setInterval(() => {}, 1000);
else if (model === 'limited') print({ type: 'result', subtype: 'success', is_error: true, result: "You've hit your session limit" });
else print({ type: 'result', subtype: 'success', result: [JSON.stringify(seen), '```', '3.3.1 |', '```'].join('\n') });
