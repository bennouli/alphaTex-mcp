import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Client } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decodePng, type DecodedPng } from './support/png.js';
import { band, guitar } from './support/scores.js';
import { connect, coverageEnvironment, serverPath } from './support/server.js';

interface RenderAnswer {
  readonly isError: boolean;
  /** The kinds of the content items, in their order. */
  readonly kinds: readonly string[];
  readonly text: string;
  readonly images: readonly DecodedPng[];
  readonly structured: unknown;
}

async function render(client: Client, args: Record<string, unknown>): Promise<RenderAnswer> {
  const result = await client.callTool({ name: 'alphatex_render', arguments: args });
  const texts = result.content.flatMap((item) => (item.type === 'text' ? [item.text] : []));
  const images = result.content.flatMap((item) => {
    if (item.type !== 'image') return [];
    expect(item.mimeType).toBe('image/png');
    return [decodePng(Buffer.from(item.data, 'base64'))];
  });
  return { isError: result.isError === true, kinds: result.content.map((item) => item.type), text: texts.join('\n'), images, structured: result.structuredContent };
}

const version2026 = '2026-07-28';
/** A client that speaks the newest protocol, where every request says who sends it. */
const newest = { versionNegotiation: { mode: 'auto' } } as const;

const long = guitar(64);
const japanese = String.fromCodePoint(0x65e5, 0x672c);

const clients: Client[] = [];
async function connected(...args: Parameters<typeof connect>): Promise<Client> {
  const client = await connect(...args);
  clients.push(client);
  return client;
}

const folders: string[] = [];
afterAll(async () => {
  await Promise.all(clients.map((client) => client.close()));
  for (const path of folders) rmSync(path, { recursive: true, force: true });
});

describe('alphatex_render over stdio', () => {
  let client: Client;

  beforeAll(async () => {
    client = await connected();
  });

  it('is offered between the two other tools, read-only, with the description of the specification', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(['alphatex_validate', 'alphatex_render', 'alphatex_reference']);
    const tool = tools[1];
    expect(tool?.description).toBe(
      'Draw an alphaTex score as PNG images. Call it when alphatex_validate says VALID, to show the result, or to look at a bar that validation complains about. Choose with tracks, startBar and barCount. A long score comes in parts: the text says which bars are shown and which startBar continues. If alphaTab cannot parse the score, you get an error with the validation report and no image. Limits as for alphatex_validate.',
    );
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tool).not.toHaveProperty('outputSchema');
  });

  it('takes the score, and optionally tracks, a start bar and a number of bars, all counted from 1', async () => {
    const { tools } = await client.listTools();
    const schema = tools[1]?.inputSchema;
    expect(schema).toMatchObject({
      type: 'object',
      required: ['alphatex'],
      properties: {
        alphatex: { type: 'string' },
        tracks: { type: 'array', items: { type: 'integer', minimum: 1 }, description: 'The tracks to draw, as numbers from 1 in the order of the score, each once. Default: all tracks.' },
        startBar: { type: 'integer', minimum: 1, description: 'The first bar to draw, counted from 1. Default: 1.' },
        barCount: { type: 'integer', minimum: 1, description: 'How many bars to draw. Default: all bars to the end.' },
      },
    });
    expect(Object.keys(schema?.properties ?? {})).toEqual(['alphatex', 'tracks', 'startBar', 'barCount']);
  });

  it('a short score: the text, then one PNG of 900 pixels width', async () => {
    const answer = await render(client, { alphatex: guitar(4) });
    expect(answer).toMatchObject({ isError: false, kinds: ['text', 'image'], structured: undefined });
    expect(answer.text).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 4 of 4, track 1 (Guitar), 1 image.\nVALID: 0 errors, 0 warnings. 1 track (Guitar), 4 bars, 4/4.');
    expect(answer.images[0]).toMatchObject({ width: 900, colourType: 3 });
    expect(answer.images[0]?.height).toBeGreaterThan(300);
  });

  it('a long score is cut after a whole system, and the text names the bar to go on with: the example of the specification', async () => {
    const answer = await render(client, { alphatex: guitar(40) });
    expect(answer).toMatchObject({ isError: false, kinds: ['text', 'image'] });
    expect(answer.text).toBe(
      [
        'Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 21 of 40, track 1 (Guitar), 1 image.',
        'More bars follow. Call alphatex_render again with startBar 22.',
        'VALID: 0 errors, 0 warnings. 1 track (Guitar), 40 bars, 4/4.',
      ].join('\n'),
    );
    expect(answer.images[0]?.width).toBe(900);
    expect(answer.images[0]?.height).toBeLessThanOrEqual(1_568);
  });

  it('the call that the text asks for shows the rest', async () => {
    const answer = await render(client, { alphatex: guitar(40), startBar: 22 });
    expect(answer.text).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 22 to 40 of 40, track 1 (Guitar), 1 image.\nVALID: 0 errors, 0 warnings. 1 track (Guitar), 40 bars, 4/4.');
    expect(answer.images).toHaveLength(1);
    expect(answer.images[0]?.width).toBe(900);
  });

  it('a range of bars: only those, and the hint repeats what limits the caller chose', async () => {
    const few = await render(client, { alphatex: guitar(40), startBar: 5, barCount: 2 });
    expect(few.text.split('\n')[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 5 to 6 of 40, track 1 (Guitar), 1 image.');
    expect(few.text).not.toContain('More bars follow');
    const many = await render(client, { alphatex: long, startBar: 2, barCount: 50 });
    expect(many.text.split('\n').slice(0, 2)).toEqual([
      'Rendered with alphaTab 1.9.0 (alphatab.net): bars 2 to 22 of 64, track 1 (Guitar), 1 image.',
      'More bars follow. Call alphatex_render again with startBar 23 and barCount 29.',
    ]);
  });

  it('a number of bars without a start bar counts from the first bar', async () => {
    const answer = await render(client, { alphatex: long, barCount: 30 });
    expect(answer.text.split('\n').slice(0, 2)).toEqual([
      'Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 21 of 64, track 1 (Guitar), 1 image.',
      'More bars follow. Call alphatex_render again with startBar 22 and barCount 9.',
    ]);
  });

  it('a selection of tracks: only those are drawn', async () => {
    const trio = band(['Guitar', 'Bass', 'Keys']);
    const all = await render(client, { alphatex: trio });
    const bass = await render(client, { alphatex: trio, tracks: [2] });
    expect(all.text.split('\n')[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 2 of 2, all 3 tracks (Guitar, Bass, Keys), 1 image.');
    expect(bass.text.split('\n')[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 2 of 2, track 2 of 3 (Bass), 1 image.');
    expect(bass.images[0]?.height).toBeLessThan((all.images[0]?.height as number) / 2);
    // An empty list counts as not given.
    expect((await render(client, { alphatex: trio, tracks: [] })).text).toBe(all.text);
  });

  it('a bar that is too short is drawn, and the text lists the problem', async () => {
    const answer = await render(client, { alphatex: '\\track "Guitar"\n:4 3.3 4.3 5.3 |\n:4 3.3 4.3 5.3 6.3' });
    expect(answer).toMatchObject({ isError: false, kinds: ['text', 'image'] });
    const lines = answer.text.split('\n');
    expect(lines[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 2 of 2, track 1 (Guitar), 1 image.');
    expect(lines[1]).toBe('INVALID: 1 error, 0 warnings. 1 track (Guitar), 2 bars, 4/4.');
    expect(answer.text).toContain('bar-too-short');
    expect(answer.text).toContain('(track 1, staff 1, bar 1, voice 1)');
    expect(answer.images[0]?.width).toBe(900);
  });

  it('a score that alphaTab cannot parse is a tool error with the validation report and no image', async () => {
    const answer = await render(client, { alphatex: ':4 3.3, 4.3 5.3 6.3 |' });
    expect(answer).toMatchObject({ isError: true, kinds: ['text'], structured: undefined });
    const [head, blank, verdict] = answer.text.split('\n');
    expect(head).toBe('not-parsed: alphaTab could not parse the score, so there is no image. The validation report follows.');
    expect(blank).toBe('');
    expect(verdict).toMatch(/^INVALID: 1 error, 0 warnings\./);
    expect(answer.text).toContain('AT');
  });

  it('a track or a start bar outside the score is a tool error with the real counts', async () => {
    expect(await render(client, { alphatex: guitar(4), tracks: [5] })).toMatchObject({
      isError: true,
      kinds: ['text'],
      text: 'invalid-arguments: The score has 1 track, but track 5 was asked for. Tracks count from 1.',
    });
    expect(await render(client, { alphatex: guitar(4), startBar: 5 })).toMatchObject({
      isError: true,
      text: 'invalid-arguments: The score has 4 bars, but startBar is 5. Bars count from 1.',
    });
  });

  it('arguments of the wrong kind never reach alphaTab', async () => {
    const wrong = [{ tracks: [1, 1] }, { tracks: [0] }, { tracks: [1.5] }, { tracks: 1 }, { startBar: 0 }, { startBar: 1.5 }, { barCount: 0 }, { barCount: '3' }];
    for (const args of wrong) {
      const answer = await render(client, { alphatex: guitar(2), ...args });
      expect(answer.isError, JSON.stringify(args)).toBe(true);
      expect(answer.text, JSON.stringify(args)).toMatch(/^Input validation error: Invalid arguments for tool alphatex_render: /);
    }
    expect((await render(client, { alphatex: guitar(2), tracks: [1, 1] })).text).toContain('A track may be named only once.');
    expect((await render(client, {})).isError).toBe(true);
  });

  it('a text over the limits is refused before alphaTab sees it', async () => {
    const answer = await render(client, { alphatex: 'r '.repeat(50_001) });
    expect(answer).toMatchObject({ isError: true, kinds: ['text'] });
    expect(answer.text).toMatch(/^input-too-long: the text has 100,002 characters; the limit is 100,000\./);
  });

  it('text that the fonts of the server cannot draw is named', async () => {
    const answer = await render(client, { alphatex: guitar(2, japanese) });
    expect(answer.text.split('\n')[1]).toBe(
      'The fonts of the server cannot draw 2 characters of this score: ' + japanese[0] + ' (U+65E5), ' + japanese[1] + ' (U+672C). Each shows as an empty box. Set ALPHATEX_MCP_FONT_DIR to a folder with a font that has them.',
    );
    expect(answer.images).toHaveLength(1);
  });

  it('a client that is not known gets one image of a long score', async () => {
    const answer = await render(client, { alphatex: long });
    expect(answer.kinds).toEqual(['text', 'image']);
    expect(answer.text).toContain('More bars follow. Call alphatex_render again with startBar 22.');
  });
});

describe('the image budget follows the name of the client', () => {
  const whole = /^Rendered with alphaTab 1\.9\.0 \(alphatab\.net\): bars 1 to 64 of 64, track 1 \(Guitar\), 3 images \(bars 1 to 21, 22 to 45, 46 to 64\)\.\nVALID: /;

  it('Claude Code gets the whole long score in several images', async () => {
    const client = await connected({}, {}, undefined, 'claude-code');
    expect(client.getNegotiatedProtocolVersion()).not.toBe(version2026);
    const answer = await render(client, { alphatex: long });
    expect(answer.kinds).toEqual(['text', 'image', 'image', 'image']);
    expect(answer.text).toMatch(whole);
    expect(answer.text).not.toContain('More bars follow');
    for (const image of answer.images) {
      expect(image.width).toBe(900);
      expect(image.height).toBeLessThanOrEqual(1_568);
    }
  });

  it('also in the 2026-07-28 protocol, where the name comes with every request and not with a handshake', async () => {
    const client = await connected({}, newest, undefined, 'claude-code');
    expect(client.getNegotiatedProtocolVersion()).toBe(version2026);
    const answer = await render(client, { alphatex: long });
    expect(answer.kinds).toEqual(['text', 'image', 'image', 'image']);
    expect(answer.text).toMatch(whole);
  });

  it('another client of the 2026-07-28 protocol gets one image', async () => {
    const client = await connected({}, newest);
    expect(client.getNegotiatedProtocolVersion()).toBe(version2026);
    const answer = await render(client, { alphatex: long });
    expect(answer.kinds).toEqual(['text', 'image']);
    expect(answer.text).toContain('More bars follow. Call alphatex_render again with startBar 22.');
  });
});

describe('the environment', () => {
  it('ALPHATEX_MCP_MAX_IMAGES sets the number of images for every client', async () => {
    const two = await render(await connected({ ALPHATEX_MCP_MAX_IMAGES: '2', ALPHATEX_MCP_MAX_IMAGE_CHARS: '900000' }), { alphatex: long });
    expect(two.kinds).toEqual(['text', 'image', 'image']);
    expect(two.text.split('\n').slice(0, 2)).toEqual([
      'Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 45 of 64, track 1 (Guitar), 2 images (bars 1 to 21, 22 to 45).',
      'More bars follow. Call alphatex_render again with startBar 46.',
    ]);
    const one = await render(await connected({ ALPHATEX_MCP_MAX_IMAGES: '1' }, {}, undefined, 'claude-code'), { alphatex: long });
    expect(one.kinds).toEqual(['text', 'image']);
  });

  it('ALPHATEX_MCP_MAX_IMAGE_CHARS sets the size: with very little, the first system alone comes back, with a note', async () => {
    const answer = await render(await connected({ ALPHATEX_MCP_MAX_IMAGE_CHARS: '1000' }, {}, undefined, 'claude-code'), { alphatex: long });
    expect(answer.kinds).toEqual(['text', 'image']);
    const lines = answer.text.split('\n');
    expect(lines[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 3 of 64, track 1 (Guitar), 1 image.');
    expect(lines[1]).toBe('More bars follow. Call alphatex_render again with startBar 4.');
    expect(lines[2]).toMatch(/^The image has [0-9,]+ base64 characters, more than the 1,000 this client is given\. It is returned whole all the same, because the first system is never cut\. If it does not arrive, select fewer tracks\.$/);
  });

  it('ALPHATEX_MCP_FONT_DIR adds the fonts of a folder, and the note about missing characters is gone', async () => {
    const fonts = mkdtempSync(join(tmpdir(), 'alphatex-fonts-'));
    folders.push(fonts);
    copyFileSync(resolve('fonts/NotoSans-Regular.otf'), join(fonts, 'more.otf'));
    const answer = await render(await connected({ ALPHATEX_MCP_FONT_DIR: fonts }), { alphatex: guitar(2, japanese) });
    expect(answer.kinds).toEqual(['text', 'image']);
    expect(answer.text).not.toContain('cannot draw');
  });

  /** Starts the server the way a host does and waits for it to end. Its input is closed at once. */
  function started(environment: Record<string, string>): { status: number | null; stdout: string; stderr: string } {
    const { status, stdout, stderr } = spawnSync(process.execPath, [serverPath], { env: { ...coverageEnvironment(), ...environment }, input: '', encoding: 'utf8', timeout: 20_000 });
    return { status, stdout, stderr };
  }

  it('a value that is no whole number from 1 stops the server at its start, with a message that names the variable', () => {
    expect(started({ ALPHATEX_MCP_MAX_IMAGES: '0' })).toEqual({
      status: 1,
      stdout: '',
      stderr: 'alphatex-mcp: ALPHATEX_MCP_MAX_IMAGES must be a whole number from 1, but it is "0". Correct it or remove the variable.\n',
    });
    expect(started({ ALPHATEX_MCP_MAX_IMAGE_CHARS: 'many' })).toEqual({
      status: 1,
      stdout: '',
      stderr: 'alphatex-mcp: ALPHATEX_MCP_MAX_IMAGE_CHARS must be a whole number from 1, but it is "many". Correct it or remove the variable.\n',
    });
  });

  it('a font folder that does not exist stops the server at its start', () => {
    expect(started({ ALPHATEX_MCP_FONT_DIR: '/nowhere/alphatex-fonts' })).toEqual({
      status: 1,
      stdout: '',
      stderr: 'alphatex-mcp: ALPHATEX_MCP_FONT_DIR must name a folder of font files, but "/nowhere/alphatex-fonts" is not a folder that can be read. Correct it or remove the variable.\n',
    });
  });

  it('with good values the server starts, and leaves without an error when its input closes', () => {
    expect(started({ ALPHATEX_MCP_MAX_IMAGES: '3', ALPHATEX_MCP_MAX_IMAGE_CHARS: '200000', ALPHATEX_MCP_FONT_DIR: resolve('fonts') })).toEqual({ status: 0, stdout: '', stderr: '' });
  });
});
