import { describe, expect, it } from 'vitest';
import { basicsText, cappedReply, entryText, foundText, fullText, hitLine, overviewText, searchText, topicList } from '#dist/engine/reference/format.js';
import type { ExampleStatus } from '#dist/shapes.js';
import { entry, smallIndex } from './support/entries.js';

const VERSION_LINE = 'alphaTex reference for alphaTab 1.9.0.';

describe('the text of an entry', () => {
  it('starts with the topic, what it is and what it does, then one line per signature', () => {
    expect(entryText(entry('\\ts', 'bar-tag', { summary: 'How long a bar is', signatures: ['\\ts (common)', '\\ts (n:number d:number)'] }))).toBe(
      '\\ts (bar tag): How long a bar is\nSignature: \\ts (common)\nSignature: \\ts (n:number d:number)',
    );
  });

  it('names each kind in words, and the tag of a property that only one tag takes', () => {
    const header = (kind: Parameters<typeof entry>[1], extra = {}) => entryText(entry('x', kind, { signatures: [], ...extra }));
    expect(header('structural-tag')).toBe('x (structural tag): About x');
    expect(header('score-tag')).toBe('x (score tag): About x');
    expect(header('staff-tag')).toBe('x (staff tag): About x');
    expect(header('duration-property')).toBe('x (duration property): About x');
    expect(header('beat-property')).toBe('x (beat property): About x');
    expect(header('note-property')).toBe('x (note property): About x');
    expect(header('tag-property', { parent: '\\track' })).toBe('x (property of \\track): About x');
    expect(header('own')).toBe('x (guide): About x');
  });

  it('puts the deprecation note first, then the signatures, our pointer to a guide, the body and the examples', () => {
    const full = entry('\\old', 'staff-tag', {
      deprecated: 'Use the new one',
      guide: 'percussion',
      body: 'Long words.\nMore words.',
      examples: [{ alphatex: 'one |\n  two |\n\nthree |\n', status: { kind: 'complete', warnings: [] } }],
    });
    expect(entryText(full)).toBe(
      [
        '\\old (staff tag): About \\old',
        'Deprecated: Use the new one',
        'Signature: \\old',
        'See the topic percussion for the names that alphaTab really accepts.',
        'Long words.',
        'More words.',
        'Example, a complete valid score:',
        '  one |',
        '    two |',
        '',
        '  three |',
      ].join('\n'),
    );
  });

  it('says of every example what it is, with the ids of what the checker found', () => {
    const line = (status: ExampleStatus) => entryText(entry('x', 'own', { signatures: [], examples: [{ alphatex: 'a', status }] })).split('\n')[1];
    expect(line({ kind: 'complete', warnings: [] })).toBe('Example, a complete valid score:');
    expect(line({ kind: 'complete', warnings: ['AT301'] })).toBe('Example, a complete valid score (warning: AT301):');
    expect(line({ kind: 'complete', warnings: ['AT301', 'instrument-unknown'] })).toBe('Example, a complete valid score (warnings: AT301, instrument-unknown):');
    expect(line({ kind: 'snippet', errors: ['bar-too-short'], warnings: [] })).toBe('Example, a snippet, not a complete score (bar-too-short):');
    expect(line({ kind: 'snippet', errors: ['bar-too-short', 'no-notes'], warnings: ['AT303'] })).toBe('Example, a snippet, not a complete score (bar-too-short, no-notes; warning: AT303):');
  });

  it('gives a guide of ours as its summary and its text', () => {
    expect(entryText(smallIndex[0]!)).toBe('basics (guide): How to write a score\nBasics body.\nSecond line.');
  });
});

describe('the text for a topic that was asked for', () => {
  it('holds every entry of that name, a blank line between them', () => {
    const tu = smallIndex.filter((found) => found.topic === 'tu');
    expect(foundText({ kind: 'entries', asked: 'tu', entries: tu })).toBe('tu (duration property): About tu\nSignature: tu\n\ntu (beat property): About tu\nSignature: tu');
  });

  it('names the topic of the same name of the other sort', () => {
    expect(foundText({ kind: 'entries', asked: 'x', entries: [entry('x', 'note-property')], also: '\\x' })).toBe(
      'x (note property): About x\nSignature: x\n\nThere is also the topic \\x.',
    );
  });

  it('says that a topic is unknown, with the nearest names and the way to the list and the search', () => {
    expect(foundText({ kind: 'unknown', asked: 'trak', nearest: ['\\track', 'tr'] })).toBe(
      'Unknown topic "trak". Nearest topics: \\track, tr. Call alphatex_reference with no arguments for the list of topics, or pass a word as search.',
    );
    expect(foundText({ kind: 'unknown', asked: 'zz', nearest: [] })).toBe(
      'Unknown topic "zz". Call alphatex_reference with no arguments for the list of topics, or pass a word as search.',
    );
  });
});

describe('a search hit', () => {
  it('is one line: topic, kind, every signature, short description', () => {
    expect(hitLine(smallIndex[3]!)).toBe('instrument (property of \\track): instrument (program:number) ; instrument (percussion) — About instrument');
    expect(hitLine(smallIndex[8]!)).toBe('\\ac (bar tag): \\ac — Mark a pickup bar');
  });

  it('has no signature for a guide of ours', () => {
    expect(hitLine(smallIndex[0]!)).toBe('basics (guide): How to write a score');
  });
});

describe('the text of a search', () => {
  it('lists the hits under a line that counts them', () => {
    expect(searchText('ac', [smallIndex[8]!, smallIndex[13]!])).toBe('Search "ac", hits: 2.\n\\ac (bar tag): \\ac — Mark a pickup bar\nac (note property): ac — Accent');
  });

  it('lists ten hits at most and says how many there are', () => {
    const hits = Array.from({ length: 11 }, (_, index) => entry('p' + index, 'beat-property'));
    const lines = searchText('p', hits).split('\n');
    expect(lines[0]).toBe('Search "p", hits: 11 (the first 10 are listed; search for a longer word to narrow it down).');
    expect(lines).toHaveLength(11);
    expect(lines[10]).toBe('p9 (beat property): p9 — About p9');
    expect(searchText('p', hits.slice(0, 10)).split('\n')[0]).toBe('Search "p", hits: 10.');
  });

  it('says what the search does when nothing matches', () => {
    expect(searchText('xylophone', [])).toBe('Search "xylophone", hits: 0. The search looks for these exact characters in the names and descriptions of all topics.');
  });
});

describe('the list of topics', () => {
  it('groups the names by kind, each name once, the properties of single tags last', () => {
    expect(topicList(smallIndex)).toBe(
      [
        'Guides: basics, percussion',
        'Structural tags: \\track',
        'Score tags: \\wordsAndMusic',
        'Staff tags: \\tuning',
        'Bar tags: \\tempo, \\ac',
        'Duration properties: tu',
        'Beat properties: tu, tempo, instrument',
        'Note properties: ac, hide',
        'Properties of \\track: instrument',
        'Properties of \\tuning: hide',
      ].join('\n'),
    );
  });

  it('writes a name once that alphaTab holds twice in one group', () => {
    expect(topicList([entry('a', 'beat-property'), entry('a', 'beat-property'), entry('b', 'beat-property')])).toBe('Beat properties: a, b');
  });
});

describe('the whole texts', () => {
  it('overview: the alphaTab version, the basics, the topics', () => {
    const lines = overviewText(smallIndex).split('\n');
    expect(lines.slice(0, 7)).toEqual([
      VERSION_LINE,
      '',
      'Basics body.',
      'Second line.',
      '',
      'Topics for alphatex_reference. Write a tag with its backslash and a property without.',
      'Guides: basics, percussion',
    ]);
    expect(lines.at(-1)).toBe('Properties of \\tuning: hide');
  });

  it('basics: the alphaTab version and the basics, nothing else', () => {
    expect(basicsText(smallIndex)).toBe(VERSION_LINE + '\n\nBasics body.\nSecond line.');
  });

  it('full: the alphaTab version and every entry in full', () => {
    const text = fullText(smallIndex);
    expect(text.startsWith(VERSION_LINE + '\n\nbasics (guide): How to write a score\nBasics body.\nSecond line.\n\npercussion (guide): Drums\n')).toBe(true);
    expect(text.endsWith('\n\nac (note property): Accent\nSignature: ac\nA louder NOTE.\n\nhide (note property): About hide\nSignature: hide')).toBe(true);
    expect(text.split('\n\n')).toHaveLength(1 + smallIndex.length);
  });
});

describe('a reply under the character cap', () => {
  const blocks = [
    { asked: 'a', text: 'A'.repeat(100) },
    { asked: 'b', text: 'B'.repeat(100) },
    { asked: 'c', text: 'C'.repeat(100) },
  ];
  const [a, b, c] = blocks.map((block) => block.text) as [string, string, string];
  const leftOut = (limit: string, names: string) => 'Not shown, because one reply holds at most ' + limit + ' characters: ' + names + '. Ask for them in another call.';

  it('holds every block when all fit, a blank line between them, and what comes after the topics last', () => {
    expect(cappedReply(blocks, [], 400)).toBe([a, b, c].join('\n\n'));
    expect(cappedReply(blocks.slice(0, 1), ['after'], 400)).toBe(a + '\n\nafter');
    expect(cappedReply([], ['after'], 400)).toBe('after');
  });

  it('holds a reply of exactly the cap whole', () => {
    expect(cappedReply(blocks, [], 304)).toBe([a, b, c].join('\n\n'));
  });

  it('stops at a block boundary and names the topics left out; that line counts too', () => {
    expect(cappedReply(blocks, [], 303)).toBe([a, b, leftOut('303', 'c')].join('\n\n'));
    expect(cappedReply(blocks, [], 295)).toBe([a, b, leftOut('295', 'c')].join('\n\n'));
    expect(cappedReply(blocks, [], 294)).toBe([a, leftOut('294', 'b, c')].join('\n\n'));
    expect(cappedReply(blocks, [], 196)).toBe([a, leftOut('196', 'b, c')].join('\n\n'));
    expect(cappedReply(blocks, [], 195)).toBe(leftOut('195', 'a, b, c'));
  });

  it('counts what comes after the topics as well', () => {
    const after = 'S'.repeat(30);
    expect(cappedReply(blocks.slice(0, 2), [after], 234)).toBe([a, b, after].join('\n\n'));
    expect(cappedReply(blocks.slice(0, 2), [after], 233)).toBe([a, leftOut('233', 'b'), after].join('\n\n'));
  });

  it('never passes the cap as long as the note about what is left out fits', () => {
    for (let limit = 97; limit <= 310; limit++) expect(cappedReply(blocks, [], limit).length, String(limit)).toBeLessThanOrEqual(limit);
    expect(cappedReply(blocks, [], 96)).toBe(leftOut('96', 'a, b, c'));
  });

  it('writes the cap with a thousands separator', () => {
    expect(cappedReply([{ asked: 'a', text: 'A'.repeat(20_000) }, { asked: 'b', text: 'B' }], [], 20_000)).toBe(leftOut('20,000', 'a, b'));
  });
});
