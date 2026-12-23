import type { Client } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect } from './support/server.js';

const instructions =
  'Before you write alphaTex, call alphatex_reference with no arguments and read the basics. After you write or change a score, call alphatex_validate and fix what it reports until the score is valid. Then call alphatex_render to show the result.';

/** Every tool a text sends the model to. */
const toolsNamedIn = (text: string) => new Set(text.match(/alphatex_[a-z]+/g));

describe('what the server tells a model before the first call', () => {
  let client: Client;
  beforeAll(async () => {
    client = await connect();
  });
  afterAll(async () => {
    await client.close();
  });

  it('instructions: read the basics, validate until valid, then render, and every tool they name exists', async () => {
    expect(client.getInstructions()).toBe(instructions);
    const { tools } = await client.listTools();
    expect(toolsNamedIn(instructions)).toEqual(new Set(tools.map((tool) => tool.name)));
  });

  it('one prompt, write_score, with one required argument', async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts).toEqual([
      {
        name: 'write_score',
        title: 'Write a score',
        description: 'Write an alphaTex score, check it until it is valid, and draw it.',
        arguments: [{ name: 'request', description: 'What to write: the instruments, the length, the style, the key and the time signature.', required: true }],
      },
    ]);
  });

  it('the prompt puts the request into the steps, word for word', async () => {
    const request = 'a $& blues in "E"\nfor $1 guitar';
    const { messages } = await client.getPrompt({ name: 'write_score', arguments: { request } });
    const text = [
      'Write an alphaTex score for this request: ' + request,
      '',
      '1. Call alphatex_reference with no arguments and read the basics. Look up every construct you are unsure of.',
      '2. Write the complete score.',
      '3. Call alphatex_validate. Fix every error and validate again until it says VALID. Read the warnings and fix those that are mistakes.',
      '4. Call alphatex_render and check that the image shows what was asked for.',
      '5. Answer with the final alphaTex in one fenced block.',
    ].join('\n');
    expect(messages).toEqual([{ role: 'user', content: { type: 'text', text } }]);
    const { tools } = await client.listTools();
    expect(toolsNamedIn(text)).toEqual(new Set(tools.map((tool) => tool.name)));
  });

  it('the prompt without a request is refused', async () => {
    await expect(client.getPrompt({ name: 'write_score', arguments: {} })).rejects.toThrow(/request/);
  });
});

it('the instructions also reach a client of the 2026-07-28 protocol', async () => {
  const client = await connect({}, { versionNegotiation: { mode: 'auto' } });
  expect(client.getNegotiatedProtocolVersion()).toBe('2026-07-28');
  expect(client.getInstructions()).toBe(instructions);
  await client.close();
});
