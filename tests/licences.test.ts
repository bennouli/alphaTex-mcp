import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const packageJson = (path: string) => z.object({ license: z.string(), version: z.string() }).parse(JSON.parse(readFileSync(path, 'utf8')));
const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

/**
 * The licence terms of alphaTab 1.9.0, recorded on 2026-12-23. When this test fails, alphaTab has
 * changed them: a person reads the new terms, decides whether the server still keeps them, and only
 * then records the new values. alphaTab has announced a licence with an attribution clause.
 * LICENSE points to LICENSE.header, which holds the rule about the attribution, so both are recorded.
 * docs/upgrading-alphatab.md has the steps.
 */
const recorded = [
  {
    name: '@coderline/alphatab',
    license: 'MPL-2.0',
    files: {
      LICENSE: 'de981130586154b6ce2cf91528b9291789192d62234d0d7e6e41d085b8e1d351',
      'LICENSE.header': '9d1bc88ab016a2e92dd2d16c479ada8803a21ada7888a1c10d56d03a28a2546d',
    },
  },
  {
    name: '@coderline/alphatab-language-server',
    license: 'MPL-2.0',
    files: {
      LICENSE: '911e07eada3f3221a8a2c83044d3413353c45f120622ba3237bafae3f9749723',
      'LICENSE.header': 'a05091cb3cd679d3163e4fbf9d79a9b61bc818e5e8b7b781cb8350bbd669b42e',
    },
  },
];

describe('the licence terms of alphaTab are the ones that were read', () => {
  it.each(recorded)('$name', ({ name, license, files }) => {
    // Read by path: @coderline/alphatab does not export its package.json.
    const folder = 'node_modules/' + name + '/';
    const found = Object.fromEntries(Object.keys(files).map((file) => [file, sha256(folder + file)]));
    expect({ license: packageJson(folder + 'package.json').license, files: found }).toEqual({ license, files });
  });
});

describe('the third-party notices', () => {
  const notices = readFileSync('THIRD-PARTY-NOTICES.md', 'utf8');

  it.each(['@coderline/alphatab', '@coderline/alphatab-language-server', '@resvg/resvg-wasm'])('name %s with the installed version and its licence', (name) => {
    const { version, license } = packageJson('node_modules/' + name + '/package.json');
    expect(notices).toContain('`' + name + '` ' + version);
    expect(license).toBe('MPL-2.0');
  });

  it('name Bravura and the Noto fonts with the copyright lines of their licence files', () => {
    const line = (path: string, start: string) => readFileSync(path, 'utf8').split('\n').find((text) => text.startsWith(start));
    expect(notices).toContain('Copyright © 2015, Steinberg Media Technologies GmbH');
    expect(line('node_modules/@coderline/alphatab/dist/font/Bravura-OFL.txt', 'Copyright')).toContain('Copyright © 2015, Steinberg Media Technologies GmbH');
    expect(notices).toContain(line('fonts/OFL.txt', 'Copyright'));
  });
});
