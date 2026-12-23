import { describe, expect, it } from 'vitest';
import { referenceQuery, referenceText } from '#dist/tools/reference.js';

const TAB = String.fromCharCode(9);
const NEWLINE = String.fromCharCode(10);
const RETURN = String.fromCharCode(13);
const BACKSPACE = String.fromCharCode(8);
const FORM_FEED = String.fromCharCode(12);

describe('the arguments of alphatex_reference as a query', () => {
  it('no arguments ask for the overview, and so do an empty list and an empty search', () => {
    expect(referenceQuery({})).toEqual({ kind: 'overview' });
    expect(referenceQuery({ topics: [] })).toEqual({ kind: 'overview' });
    expect(referenceQuery({ search: '' })).toEqual({ kind: 'overview' });
    expect(referenceQuery({ topics: ['', '  '], search: '   ' })).toEqual({ kind: 'overview' });
  });

  it('topics ask for those topics, without the spaces around them and without the empty ones', () => {
    expect(referenceQuery({ topics: [' \\ts ', '', 'tu'] })).toEqual({ kind: 'topics', topics: ['\\ts', 'tu'], search: null });
  });

  it('a search asks for hits, alone or after the topics', () => {
    expect(referenceQuery({ search: ' bend ' })).toEqual({ kind: 'search', search: 'bend' });
    expect(referenceQuery({ topics: ['tu'], search: 'bend' })).toEqual({ kind: 'topics', topics: ['tu'], search: 'bend' });
  });

  it('gives a tag its backslash back when JSON has read it as an escape: a tab for \\t, a line break for \\n', () => {
    expect(referenceQuery({ topics: [TAB + 's', TAB + 'empo', NEWLINE + 'otices', RETURN + 'c', BACKSPACE + 'arlineleft', FORM_FEED + 't'] })).toEqual({
      kind: 'topics',
      topics: ['\\ts', '\\tempo', '\\notices', '\\rc', '\\barlineleft', '\\ft'],
      search: null,
    });
    expect(referenceQuery({ search: TAB + 'empo' })).toEqual({ kind: 'search', search: '\\tempo' });
    expect(referenceQuery({ topics: ['a' + TAB + 's'] })).toEqual({ kind: 'topics', topics: ['a' + TAB + 's'], search: null });
  });
});

const { signal } = new AbortController();
const call = { mcpReq: { signal } };

describe('the text of the reference from the engine', () => {
  it('is the text the engine answers with, and the engine learns when the call is cancelled', async () => {
    const asked: unknown[] = [];
    const engine = {
      request: async (...request: unknown[]) => {
        asked.push(request);
        return { ok: true as const, reply: { ok: true as const, kind: 'reference' as const, text: 'The text.' } };
      },
    };
    expect(await referenceText(engine, call, { kind: 'resource', which: 'basics' })).toBe('The text.');
    expect(asked).toEqual([[{ kind: 'reference', query: { kind: 'resource', which: 'basics' } }, signal]]);
  });

  it('fails with the words of the tool error when the engine gives no answer', async () => {
    const gone = { request: async () => ({ ok: false as const, failure: { code: 'engine-exited' as const } }) };
    await expect(referenceText(gone, call, { kind: 'resource', which: 'full' })).rejects.toThrow(
      'engine-exited: the process that runs alphaTab stopped while it built the reference, so there is no result. Call alphatex_reference again.',
    );
    const slow = { request: async () => ({ ok: false as const, failure: { code: 'timed-out' as const, limitMs: 5_000 } }) };
    await expect(referenceText(slow, call, { kind: 'overview' })).rejects.toThrow(
      'timed-out: the reference was not ready within 5 seconds, so there is no result. Call alphatex_reference again.',
    );
  });
});
