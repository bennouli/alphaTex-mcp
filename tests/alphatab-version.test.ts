import { readFileSync } from 'node:fs';
import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ALPHATAB_VERSION } from '#dist/limits.js';

describe('the alphaTab version the server names', () => {
  it('is the version of the alphaTab that is installed', () => {
    // alphaTab's type declarations leave `meta` out, so its version is read as unknown data and checked.
    const meta: object = z.custom<object>((value) => typeof value === 'function').parse(Reflect.get(alphaTab, 'meta'));
    expect(ALPHATAB_VERSION).toBe(z.string().parse(Reflect.get(meta, 'version')));
  });

  it('is the exact version both alphaTab packages are pinned to', () => {
    const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
    expect(dependencies['@coderline/alphatab']).toBe(ALPHATAB_VERSION);
    expect(dependencies['@coderline/alphatab-language-server']).toBe(ALPHATAB_VERSION);
  });
});
