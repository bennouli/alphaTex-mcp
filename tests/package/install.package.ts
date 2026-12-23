import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import type { Client } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALPHATAB_VERSION } from '#dist/limits.js';
import { closingTimeMs, connect, goodScore, goodText, promptlyMs, validate } from '../support/server.js';

const windows = process.platform === 'win32';

/** npm is a .cmd file on Windows, which only a shell starts. */
function npm(args: string[], cwd: string): string {
  return execFileSync('npm', args, { cwd, encoding: 'utf8', shell: windows, stdio: ['ignore', 'pipe', 'inherit'] });
}

/** Every file below a folder, as paths from it with forward slashes. */
function filesIn(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

const bytesIn = (folder: string) => filesIn(folder).reduce((sum, name) => sum + statSync(join(folder, name)).size, 0);
const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1) + ' MB';

describe('the package, packed and installed into an empty folder', () => {
  const folder = mkdtempSync(join(tmpdir(), 'alphatex-mcp-package-'));
  const installed = join(folder, 'node_modules/alphatex-mcp');
  let tarball = '';

  beforeAll(() => {
    npm(['pack', '--pack-destination', folder, '--loglevel', 'error'], process.cwd());
    tarball = join(folder, readdirSync(folder).find((name) => name.endsWith('.tgz')) || '');
    npm(['install', tarball, '--no-audit', '--no-fund', '--loglevel', 'error'], folder);
  });
  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('holds the compiled code, the guides, the fonts, the licences and the README, and nothing else', () => {
    const compiled = filesIn('src').map((name) => 'dist/' + name.replace(/\.ts$/, '.js'));
    const others = [...filesIn('content').map((name) => 'content/' + name), ...filesIn('fonts').map((name) => 'fonts/' + name)];
    expect(filesIn(installed)).toEqual([...compiled, ...others, 'LICENSE', 'README.md', 'THIRD-PARTY-NOTICES.md', 'package.json'].sort());
  });

  it('names no home folder and no mail address', () => {
    const texts = filesIn(installed).filter((name) => !name.endsWith('.otf'));
    const personal = texts.filter((name) => {
      const text = readFileSync(join(installed, name), 'utf8');
      return text.includes(homedir()) || /\/home\/|\/Users\/|[\w.+-]+@[\w-]+\.[a-z]{2,}/.test(text);
    });
    expect(personal).toEqual([]);
  });

  it('brings one copy of alphaTab, at the pinned version', () => {
    const copies = filesIn(join(folder, 'node_modules')).filter((name) => name.endsWith('@coderline/alphatab/package.json'));
    expect(copies).toEqual(['@coderline/alphatab/package.json']);
    const { version } = JSON.parse(readFileSync(join(folder, 'node_modules', copies[0] || ''), 'utf8')) as { version: string };
    expect(version).toBe(ALPHATAB_VERSION);
  });

  it('is small: the tarball under 2 MB, everything installed under 45 MB', () => {
    const sizes = { tarball: statSync(tarball).size, installed: bytesIn(join(folder, 'node_modules')) };
    writeSync(1, 'tarball ' + megabytes(sizes.tarball) + ', installed ' + megabytes(sizes.installed) + '\n');
    expect(sizes.tarball).toBeLessThan(2_000_000);
    expect(sizes.installed).toBeLessThan(45_000_000);
  });

  it('starts through its bin entry and validates, reads the reference and draws for a real client', async () => {
    const command = join(folder, 'node_modules/.bin', windows ? 'alphatex-mcp.cmd' : 'alphatex-mcp');
    const client: Client = await connect({}, {}, { command, args: [] });
    try {
      expect(client.getServerVersion()?.name).toBe('alphatex');
      expect((await validate(client, goodScore)).text).toBe(goodText);
      const reference = await client.callTool({ name: 'alphatex_reference', arguments: {} });
      expect(reference.content[0]).toMatchObject({ type: 'text', text: expect.stringContaining('alphaTex reference for alphaTab ' + ALPHATAB_VERSION) });
      const drawn = await client.callTool({ name: 'alphatex_render', arguments: { alphatex: goodScore } });
      expect(drawn.isError).not.toBe(true);
      expect(drawn.content.map((block) => block.type)).toEqual(['text', 'image']);
      const [, image] = drawn.content;
      const png = Buffer.from(image?.type === 'image' ? image.data : '', 'base64');
      expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
      expect(png.readUInt32BE(16)).toBe(900);
    } finally {
      expect(await closingTimeMs(client)).toBeLessThan(promptlyMs);
    }
  });
});
