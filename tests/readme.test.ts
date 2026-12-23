import { readFileSync } from 'node:fs';
import type { Client } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_BUDGET, ENGINE_HEAP_LIMIT_MB, KNOWN_CLIENT_BUDGETS, MAX_BAR_CELLS, MAX_BEATS, MAX_TEXT_LENGTH, TIME_LIMITS_MS } from '#dist/limits.js';
import { grouped } from '#dist/texts.js';
import { bareArguments, blocksOf } from './support/content.js';
import { connect } from './support/server.js';

const readme = readFileSync('README.md', 'utf8');

/** The fenced blocks of the README without a language: what goes into a tool and what comes out, in order. */
const examples = blocksOf(readme)
  .filter((block) => block.language === '')
  .map((block) => block.text.trimEnd());

describe('the README says what the server does', () => {
  let client: Client;
  beforeAll(async () => {
    client = await connect();
  });
  afterAll(async () => {
    await client.close();
  });

  async function textOf(name: string, args: Record<string, unknown>): Promise<string> {
    const { content } = await client.callTool({ name, arguments: args });
    return content[0]?.type === 'text' ? content[0].text : '';
  }

  it('its examples are what the tools answer', async () => {
    const [riff, report, hits, drive, drawn, ...more] = examples;
    expect(more).toEqual([]);
    expect(await textOf('alphatex_validate', { alphatex: riff })).toBe(report);
    expect(await textOf('alphatex_reference', { search: 'tuplet' })).toBe(hits);
    expect(await textOf('alphatex_render', { alphatex: drive })).toBe(drawn);
  });

  it('its scores have the arguments of every tag in parentheses', () => {
    expect(examples.filter((example) => example.startsWith('\\')).flatMap(bareArguments)).toEqual([]);
    expect(examples.filter((example) => example.startsWith('\\'))).toHaveLength(2);
  });

  it('its numbers are the limits of the code', () => {
    const { maxImages, maxBase64Chars } = DEFAULT_IMAGE_BUDGET;
    const claudeCode = KNOWN_CLIENT_BUDGETS['claude-code'];
    for (const row of [
      '| ' + maxImages + '; ' + claudeCode.maxImages + ' for Claude Code |',
      '| ' + grouped(maxBase64Chars) + '; ' + grouped(claudeCode.maxBase64Chars) + ' for Claude Code |',
      '| Length of the text | ' + grouped(MAX_TEXT_LENGTH) + ' characters |',
      'an effect counted too | ' + grouped(MAX_BEATS) + ' |',
      'times the voices of all staves of all tracks, counted from the bar lines and tags | ' + grouped(MAX_BAR_CELLS) + ' |',
      '| Time to validate or to look something up | ' + TIME_LIMITS_MS.validate / 1000 + ' seconds |',
      '| Time to draw | ' + TIME_LIMITS_MS.render / 1000 + ' seconds |',
      '| ' + ENGINE_HEAP_LIMIT_MB + ' MB |',
    ])
      expect(readme).toContain(row);
  });
});
