import { describe, expect, it } from 'vitest';
import { replyTo } from '#dist/engine/reference/answer.js';
import { basicsText, entryText, fullText, overviewText } from '#dist/engine/reference/format.js';
import { entry, smallIndex } from './support/entries.js';

describe('the answer to a reference request', () => {
  it('overview: the basics and the list of topics', () => {
    expect(replyTo(smallIndex, { kind: 'overview' })).toBe(overviewText(smallIndex));
  });

  it('topics: each in the order asked, a blank line between them, an unknown one among them', () => {
    expect(replyTo(smallIndex, { kind: 'topics', topics: ['\\ac', 'nosuch', 'basics'], search: null })).toBe(
      [
        entryText(smallIndex[8]!) + '\n\nThere is also the topic ac.',
        'Unknown topic "nosuch". Call alphatex_reference with no arguments for the list of topics, or pass a word as search.',
        entryText(smallIndex[0]!),
      ].join('\n\n'),
    );
  });

  it('search: the hits', () => {
    expect(replyTo(smallIndex, { kind: 'search', search: 'pickup' })).toBe('Search "pickup", hits: 1.\n\\ac (bar tag): \\ac — Mark a pickup bar');
  });

  it('topics and search together: the topics first, then the hits', () => {
    expect(replyTo(smallIndex, { kind: 'topics', topics: ['hide'], search: 'pickup' })).toBe(
      [entryText(smallIndex[6]!), entryText(smallIndex[14]!), 'Search "pickup", hits: 1.\n\\ac (bar tag): \\ac — Mark a pickup bar'].join('\n\n'),
    );
  });

  it('stops at 20,000 characters at an entry boundary, names what is left out and still shows the hits', () => {
    const big = [entry('one', 'beat-property', { body: 'x'.repeat(12_000) }), entry('two', 'beat-property', { body: 'y'.repeat(12_000) }), entry('three', 'note-property')];
    const reply = replyTo(big, { kind: 'topics', topics: ['one', 'two', 'three'], search: 'three' });
    expect(reply).toBe(
      [entryText(big[0]!), 'Not shown, because one reply holds at most 20,000 characters: two, three. Ask for them in another call.', 'Search "three", hits: 1.\nthree (note property): three — About three'].join('\n\n'),
    );
    expect(reply.length).toBeLessThanOrEqual(20_000);
  });

  it('resources: the basics alone, and everything without a cap', () => {
    expect(replyTo(smallIndex, { kind: 'resource', which: 'basics' })).toBe(basicsText(smallIndex));
    expect(replyTo(smallIndex, { kind: 'resource', which: 'full' })).toBe(fullText(smallIndex));
    const big = [entry('one', 'beat-property', { body: 'x'.repeat(30_000) })];
    expect(replyTo(big, { kind: 'resource', which: 'full' }).length).toBeGreaterThan(30_000);
  });
});
