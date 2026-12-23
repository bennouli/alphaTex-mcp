import { describe, expect, it } from 'vitest';
import { budgetFor, clientNameOf } from '#dist/budget.js';
import { settingsFrom } from '#dist/settings.js';

describe('the image budget of a client', () => {
  it('is one image and 140,000 characters for a client that is not known, or gives no name', () => {
    expect(budgetFor('some-editor', {})).toEqual({ maxImages: 1, maxBase64Chars: 140_000 });
    expect(budgetFor(undefined, {})).toEqual({ maxImages: 1, maxBase64Chars: 140_000 });
    expect(budgetFor('', {})).toEqual({ maxImages: 1, maxBase64Chars: 140_000 });
  });

  it('is eight images and 900,000 characters for Claude Code, by the exact name it gives itself', () => {
    expect(budgetFor('claude-code', {})).toEqual({ maxImages: 8, maxBase64Chars: 900_000 });
    expect(budgetFor('Claude-Code', {})).toEqual({ maxImages: 1, maxBase64Chars: 140_000 });
    expect(budgetFor('claude-code-2', {})).toEqual({ maxImages: 1, maxBase64Chars: 140_000 });
  });

  it('a name that every object knows is no known client', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) expect(budgetFor(name, {}), name).toEqual({ maxImages: 1, maxBase64Chars: 140_000 });
  });

  it('what the environment sets replaces that value for every client, and leaves the other value alone', () => {
    expect(budgetFor('claude-code', { maxImages: 3 })).toEqual({ maxImages: 3, maxBase64Chars: 900_000 });
    expect(budgetFor(undefined, { maxBase64Chars: 50_000 })).toEqual({ maxImages: 1, maxBase64Chars: 50_000 });
    expect(budgetFor('claude-code', { maxImages: 2, maxBase64Chars: 7 })).toEqual({ maxImages: 2, maxBase64Chars: 7 });
  });
});

describe('the name of the client', () => {
  const key = 'io.modelcontextprotocol/clientInfo';

  it('comes with every request of the 2026-07-28 protocol', () => {
    expect(clientNameOf({ [key]: { name: 'claude-code', version: '2.1.357' } }, undefined)).toBe('claude-code');
  });

  it('comes from the handshake before that protocol', () => {
    expect(clientNameOf(undefined, { name: 'claude-code' })).toBe('claude-code');
    expect(clientNameOf({}, { name: 'claude-code' })).toBe('claude-code');
  });

  it('the name of the request wins over an older one', () => {
    expect(clientNameOf({ [key]: { name: 'new' } }, { name: 'old' })).toBe('new');
  });

  it('is not known when neither gives one, or when what the request carries is no name', () => {
    expect(clientNameOf(undefined, undefined)).toBeUndefined();
    expect(clientNameOf({ [key]: { name: 7 } }, undefined)).toBeUndefined();
    expect(clientNameOf({ [key]: 'claude-code' }, undefined)).toBeUndefined();
    expect(clientNameOf('claude-code', undefined)).toBeUndefined();
    expect(clientNameOf(null, { name: 'old' })).toBe('old');
  });
});

describe('the settings from the environment', () => {
  const isFolder = (path: string) => path.endsWith('fonts');

  it('nothing set: no override and no extra fonts', () => {
    expect(settingsFrom({}, isFolder)).toEqual({ ok: true, settings: { budget: {}, fontDir: null } });
    expect(settingsFrom({ PATH: '/usr/bin', ALPHATEX_MCP_OTHER: 'x' }, isFolder)).toEqual({ ok: true, settings: { budget: {}, fontDir: null } });
  });

  it('each variable sets its own value', () => {
    expect(settingsFrom({ ALPHATEX_MCP_MAX_IMAGES: '4' }, isFolder)).toEqual({ ok: true, settings: { budget: { maxImages: 4 }, fontDir: null } });
    expect(settingsFrom({ ALPHATEX_MCP_MAX_IMAGE_CHARS: '250000' }, isFolder)).toEqual({ ok: true, settings: { budget: { maxBase64Chars: 250_000 }, fontDir: null } });
    expect(settingsFrom({ ALPHATEX_MCP_MAX_IMAGES: '1', ALPHATEX_MCP_MAX_IMAGE_CHARS: '1', ALPHATEX_MCP_FONT_DIR: '/usr/share/fonts' }, isFolder)).toEqual({
      ok: true,
      settings: { budget: { maxImages: 1, maxBase64Chars: 1 }, fontDir: '/usr/share/fonts' },
    });
  });

  it('a number that is no whole number from 1 is refused, with the variable, the value and what to do', () => {
    for (const value of ['0', '-1', '1.5', 'eight', '', ' 8', '8 ', '0x10', '1e3', '08', 'Infinity', '9007199254740993']) {
      expect(settingsFrom({ ALPHATEX_MCP_MAX_IMAGES: value }, isFolder), JSON.stringify(value)).toEqual({
        ok: false,
        message: 'ALPHATEX_MCP_MAX_IMAGES must be a whole number from 1, but it is ' + JSON.stringify(value) + '. Correct it or remove the variable.',
      });
    }
    expect(settingsFrom({ ALPHATEX_MCP_MAX_IMAGE_CHARS: 'many' }, isFolder)).toEqual({
      ok: false,
      message: 'ALPHATEX_MCP_MAX_IMAGE_CHARS must be a whole number from 1, but it is "many". Correct it or remove the variable.',
    });
  });

  it('the largest whole number is taken', () => {
    expect(settingsFrom({ ALPHATEX_MCP_MAX_IMAGE_CHARS: '9007199254740991' }, isFolder)).toMatchObject({ ok: true, settings: { budget: { maxBase64Chars: 9_007_199_254_740_991 } } });
  });

  it('a font folder that is no folder is refused', () => {
    expect(settingsFrom({ ALPHATEX_MCP_FONT_DIR: '/tmp/missing' }, isFolder)).toEqual({
      ok: false,
      message: 'ALPHATEX_MCP_FONT_DIR must name a folder of font files, but "/tmp/missing" is not a folder that can be read. Correct it or remove the variable.',
    });
    expect(settingsFrom({ ALPHATEX_MCP_FONT_DIR: '' }, isFolder)).toMatchObject({ ok: false });
  });

  it('the first wrong variable is the one that is named', () => {
    const outcome = settingsFrom({ ALPHATEX_MCP_MAX_IMAGES: 'x', ALPHATEX_MCP_MAX_IMAGE_CHARS: 'y', ALPHATEX_MCP_FONT_DIR: 'z' }, isFolder);
    expect(outcome).toMatchObject({ ok: false });
    expect(outcome.ok ? '' : outcome.message).toContain('ALPHATEX_MCP_MAX_IMAGES');
  });

  it('looks at the real folders when no other way is given', () => {
    expect(settingsFrom({ ALPHATEX_MCP_FONT_DIR: 'fonts' })).toEqual({ ok: true, settings: { budget: {}, fontDir: 'fonts' } });
    expect(settingsFrom({ ALPHATEX_MCP_FONT_DIR: 'package.json' })).toMatchObject({ ok: false });
    expect(settingsFrom({ ALPHATEX_MCP_FONT_DIR: 'no-such-folder' })).toMatchObject({ ok: false });
  });
});
