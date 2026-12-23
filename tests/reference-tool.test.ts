import { documentation } from '@coderline/alphatab-language-server';
import type { Client } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rules } from '#dist/engine/check/problem.js';
import { referenceIndex, referenceText } from '#dist/engine/reference/answer.js';
import { check } from '#dist/engine/check/check.js';
import { entryText, foundText, searchText } from '#dist/engine/reference/format.js';
import { findTopic, searchEntries } from '#dist/engine/reference/lookup.js';
import { MAX_REFERENCE_LENGTH, MAX_SEARCH_HITS, MAX_TOPIC_LENGTH, MAX_TOPICS } from '#dist/limits.js';
import { guideText, pairsOf } from './support/content.js';
import { closingTimeMs, connect, promptlyMs } from './support/server.js';

const t = String.raw;

/**
 * alphaTab's own words for a few topics, read from its data: its text is not copied into our files,
 * and that includes this one.
 */
const said = {
  ts: documentation.barMetaData.get(t`\ts`)?.shortDescription,
  pickup: documentation.barMetaData.get(t`\ac`)?.shortDescription,
  accent: documentation.noteProperties.get('ac')?.shortDescription,
  capo: documentation.staffMetaData.get(t`\capo`)?.shortDescription,
  tempoTag: documentation.barMetaData.get(t`\tempo`)?.shortDescription,
  tempoProperty: documentation.beatProperties.get('tempo')?.shortDescription,
  trackInstrument: documentation.structuralMetaData.get(t`\track`)?.properties?.get('instrument')?.shortDescription,
  beatInstrument: documentation.beatProperties.get('instrument')?.shortDescription,
};

interface Answer {
  readonly isError: boolean;
  readonly text: string;
  readonly structured: unknown;
}

async function reference(client: Client, args: Record<string, unknown> = {}): Promise<Answer> {
  const result = await client.callTool({ name: 'alphatex_reference', arguments: args });
  const text = result.content.map((block) => (block.type === 'text' ? block.text : '[' + block.type + ']')).join('\n');
  return { isError: result.isError === true, text, structured: result.structuredContent };
}

async function resource(client: Client, uri: string): Promise<{ uri: string; mimeType: string | undefined; text: string }[]> {
  const { contents } = await client.readResource({ uri });
  return contents.map((item) => ({ uri: item.uri, mimeType: item.mimeType, text: 'text' in item ? item.text : '' }));
}

describe('alphatex_reference over stdio', () => {
  let client: Client;
  beforeAll(async () => {
    client = await connect();
  });
  afterAll(async () => {
    expect(await closingTimeMs(client)).toBeLessThan(promptlyMs);
  });

  it('is listed with the description of the specification, as a tool that only reads and takes two optional arguments', async () => {
    const { tools } = await client.listTools();
    const tool = tools.find((found) => found.name === 'alphatex_reference');
    expect(tool?.description).toBe(
      'Look up alphaTex syntax (alphaTab 1.9.0). Call it with no arguments before you write your first score: you get the basics and the list of topics. Pass topics to read about tags and properties (\\ts, tu) or the guides (basics, durations, percussion, instruments, examples), for example the topics a validation problem names under "see". Pass search to find a construct by a word. One call returns at most 20,000 characters.',
    );
    expect(tool?.annotations).toEqual({ readOnlyHint: true });
    expect(tool?.outputSchema).toBeUndefined();
    expect(tool?.inputSchema.required).toBeUndefined();
    expect(Object.keys(tool?.inputSchema.properties || {})).toEqual(['topics', 'search']);
  });

  it('without arguments: one line with the alphaTab version, the basics, then the topic names by kind', async () => {
    const answer = await reference(client);
    expect(answer).toMatchObject({ isError: false, structured: undefined });
    const lines = answer.text.split('\n');
    expect(lines.slice(0, 5)).toEqual(['alphaTex reference for alphaTab 1.9.0.', '', 'Read this before you write alphaTex. Check every score with alphatex_validate.', '', '## 1. How a score is built']);
    expect(answer.text).toContain(guideText('basics'));
    const list = answer.text.slice(answer.text.indexOf('\nTopics for alphatex_reference.') + 1).split('\n');
    expect(list[0]).toBe('Topics for alphatex_reference. Write a tag with its backslash and a property without.');
    expect(list.slice(1).map((line) => line.slice(0, line.indexOf(':')))).toEqual([
      'Guides',
      'Structural tags',
      'Score tags',
      'Staff tags',
      'Bar tags',
      'Duration properties',
      'Beat properties',
      'Note properties',
      t`Properties of \track`,
      t`Properties of \staff`,
      t`Properties of \defaultStaffDisplay`,
      t`Properties of \tuning`,
      t`Properties of \chord`,
      t`Properties of \staffDisplay`,
      t`Properties of \barDisplay`,
    ]);
    expect(list[1]).toBe('Guides: basics, durations, percussion, instruments, examples');
    expect(list[5]).toContain(t`\ts, \ro, \rc`);
    expect(answer.text.length).toBeLessThanOrEqual(MAX_REFERENCE_LENGTH);
    // In-process, the engine's function gives the same text.
    expect(answer.text).toBe(referenceText({ kind: 'overview' }));
  });

  it('an empty list of topics and an empty search are no arguments', async () => {
    const plain = await reference(client);
    expect((await reference(client, { topics: [] })).text).toBe(plain.text);
    expect((await reference(client, { search: '' })).text).toBe(plain.text);
    expect((await reference(client, { topics: ['  '], search: ' ' })).text).toBe(plain.text);
  });

  it('several topics at once: each in full, in the order asked, a guide of ours among them', async () => {
    const answer = await reference(client, { topics: [t`\ts`, 'durations', 'tu'] });
    expect(answer.isError).toBe(false);
    const index = referenceIndex();
    const entry = (topic: string, kind: string) => entryText(index.find((found) => found.topic === topic && found.kind === kind)!);
    const [signature, durations, ...tuplets] = answer.text.split('\n\n' + 'durations (guide)').flatMap((part, at) => (at === 0 ? [part] : ['durations (guide)' + part]));
    expect(signature).toBe(entry(t`\ts`, 'bar-tag'));
    expect(signature?.split('\n').slice(0, 3)).toEqual([t`\ts (bar tag): ` + said.ts, t`Signature: \ts (common)`, t`Signature: \ts (numerator:number denominator:number)`]);
    // alphaTab's own example comes with what the checker makes of it.
    expect(signature).toContain('\nExample, a snippet, not a complete score (no-notes; warning: AT301):\n  ');
    expect(tuplets).toEqual([]);
    expect(durations?.startsWith('durations (guide): Duration values, dots, tuplets, multipliers, ties, grace notes, and how a voice fills its bar\n## Values\n')).toBe(true);
    expect(durations).toContain(guideText('durations'));
    // The property tu is two things, a duration property and a beat property, and both come back.
    expect(durations).toContain('\n\n' + entry('tu', 'duration-property') + '\n\n' + entry('tu', 'beat-property'));
    expect(answer.text.endsWith(entry('tu', 'beat-property'))).toBe(true);
  });

  it('a tag and a property of the same name are two topics, told apart by the backslash', async () => {
    const tag = await reference(client, { topics: [t`\ac`] });
    const property = await reference(client, { topics: ['ac'] });
    expect(tag.text.split('\n')[0]).toBe(t`\ac (bar tag): ` + said.pickup);
    expect(tag.text.endsWith('\n\nThere is also the topic ac.')).toBe(true);
    expect(property.text.split('\n')[0]).toBe('ac (note property): ' + said.accent);
    expect(property.text.endsWith('\n\n' + t`There is also the topic \ac.`)).toBe(true);
    expect(tag.text).not.toContain(said.accent);
    expect(property.text).not.toContain(said.pickup);
    expect([said.pickup, said.accent].every((words) => (words || '').length > 5)).toBe(true);
  });

  it('a bare name that several things share returns each of them, labelled with its kind and its tag', async () => {
    const answer = await reference(client, { topics: ['instrument'] });
    const headings = answer.text.split('\n').filter((line) => /^instrument \((property of \\track|beat property)\): /.test(line));
    expect(headings).toEqual([t`instrument (property of \track): ` + said.trackInstrument, 'instrument (beat property): ' + said.beatInstrument]);
    expect(answer.text).toContain('See the topic instruments for the names that alphaTab really accepts.');
    expect(answer.text).toContain(t`There is also the topic \instrument.`);
  });

  it('matches topics without regard to letter case', async () => {
    expect((await reference(client, { topics: [t`\TS`] })).text).toBe((await reference(client, { topics: [t`\ts`] })).text);
    expect((await reference(client, { topics: ['BASICS'] })).text.startsWith('basics (guide): ')).toBe(true);
  });

  it('an unknown topic is no tool error: it gets a line with the nearest names, and the other topics still come back', async () => {
    const answer = await reference(client, { topics: [t`\tempoo`, t`\capo`, 'nosuchthingatall'] });
    expect(answer).toMatchObject({ isError: false, structured: undefined });
    const parts = answer.text.split('\n\n');
    expect(parts[0]).toBe(t`Unknown topic "\tempoo". Nearest topics: \tempo, tempo. Call alphatex_reference with no arguments for the list of topics, or pass a word as search.`);
    expect(parts[1]?.split('\n')[0]).toBe(t`\capo (staff tag): ` + said.capo);
    expect(parts.at(-1)).toBe('Unknown topic "nosuchthingatall". Call alphatex_reference with no arguments for the list of topics, or pass a word as search.');
  });

  it('gives a tag its backslash back when the JSON of the call lost it to an escape', async () => {
    const tab = String.fromCharCode(9);
    expect((await reference(client, { topics: [tab + 's'] })).text).toBe((await reference(client, { topics: [t`\ts`] })).text);
  });

  it('search: name matches first, at most ten hits, one line each with topic, kind, signature and short description', async () => {
    const answer = await reference(client, { search: 'Tempo' });
    expect(answer).toMatchObject({ isError: false, structured: undefined });
    const [head, ...hits] = answer.text.split('\n');
    expect(head).toBe('Search "Tempo", hits: 7.');
    expect(hits).toHaveLength(7);
    expect(hits.slice(0, 2)).toEqual([
      t`\tempo (bar tag): \tempo (tempo:number label?:string) ; \tempo (tempo:number label:string position?:number hide?) — ` + said.tempoTag,
      'tempo (beat property): tempo (bpm:number hide?) ; tempo (bpm:number label:string hide?) — ' + said.tempoProperty,
    ]);
    const many = await reference(client, { search: 'note' });
    const found = searchEntries(referenceIndex(), 'note');
    expect(found.length).toBeGreaterThan(MAX_SEARCH_HITS);
    expect(many.text.split('\n')[0]).toBe('Search "note", hits: ' + found.length + ' (the first 10 are listed; search for a longer word to narrow it down).');
    expect(many.text.split('\n')).toHaveLength(1 + MAX_SEARCH_HITS);
    expect(many.text).toBe(searchText('note', found));
    // A word in a short description counts for more than the same word somewhere in a long text.
    expect(found.slice(0, MAX_SEARCH_HITS).every((entry) => entry.summary.toLowerCase().includes('note'))).toBe(true);
  });

  it('search: a word that is only in a description finds its topic, and a word that is nowhere says so', async () => {
    const pickup = await reference(client, { search: 'anacrusis' });
    expect(said.pickup).toContain('anacrusis');
    expect(pickup.text.split('\n')).toEqual(['Search "anacrusis", hits: 1.', t`\ac (bar tag): \ac — ` + said.pickup]);
    const guide = await reference(client, { search: 'ukulele' });
    expect(guide.text.split('\n')).toEqual(['Search "ukulele", hits: 1.', 'instruments (guide): How to set the sound of a track, the 128 instrument names alphaTab accepts with their numbers, which sounds have strings']);
    const none = await reference(client, { search: 'zzzz' });
    expect(none).toMatchObject({ isError: false, text: 'Search "zzzz", hits: 0. The search looks for these exact characters in the names and descriptions of all topics.' });
  });

  it('topics and search together: the topics first, then the hits', async () => {
    const answer = await reference(client, { topics: [t`\capo`], search: 'anacrusis' });
    expect(answer.text).toBe((await reference(client, { topics: [t`\capo`] })).text + '\n\n' + (await reference(client, { search: 'anacrusis' })).text);
  });

  it('a reply over 20,000 characters stops at an entry boundary and names the topics left out', async () => {
    const asked = ['basics', 'durations', 'percussion', 'instruments', 'examples', t`\ts`];
    const answer = await reference(client, { topics: asked });
    expect(answer.isError).toBe(false);
    expect(answer.text.length).toBeLessThanOrEqual(MAX_REFERENCE_LENGTH);
    const single = await Promise.all(asked.map(async (topic) => (await reference(client, { topics: [topic] })).text));
    expect(single.every((text) => text.length <= MAX_REFERENCE_LENGTH)).toBe(true);
    expect(single.join('\n\n').length).toBeGreaterThan(MAX_REFERENCE_LENGTH);
    // As many whole entries as fit, in the order asked, then the line that names the rest.
    const shown = single.filter((_, at) => single.slice(0, at + 1).join('\n\n').length + 150 <= MAX_REFERENCE_LENGTH).length;
    expect(shown).toBeGreaterThan(0);
    expect(answer.text).toBe([...single.slice(0, shown), 'Not shown, because one reply holds at most 20,000 characters: ' + asked.slice(shown).join(', ') + '. Ask for them in another call.'].join('\n\n'));
  });

  it('refuses arguments beyond its bounds with a tool error, before the engine is asked', async () => {
    const tooMany = await reference(client, { topics: Array.from({ length: MAX_TOPICS + 1 }, () => 'tu') });
    expect(tooMany.isError).toBe(true);
    const tooLong = await reference(client, { topics: ['x'.repeat(MAX_TOPIC_LENGTH + 1)] });
    expect(tooLong.isError).toBe(true);
    const longSearch = await reference(client, { search: 'x'.repeat(MAX_TOPIC_LENGTH + 1) });
    expect(longSearch.isError).toBe(true);
    const wrongType = await reference(client, { topics: 'tu' });
    expect(wrongType.isError).toBe(true);
    // At the bounds it answers.
    const atBounds = await reference(client, { topics: Array.from({ length: MAX_TOPICS }, () => 'x'.repeat(MAX_TOPIC_LENGTH)), search: 'y'.repeat(MAX_TOPIC_LENGTH) });
    expect(atBounds.isError).toBe(false);
    expect(atBounds.text.length).toBeLessThanOrEqual(MAX_REFERENCE_LENGTH);
  });

  it('offers the basics and the complete reference as resources', async () => {
    const { resources } = await client.listResources();
    expect(resources.map((found) => [found.uri, found.name, found.mimeType])).toEqual([
      ['alphatex://reference/basics', 'reference-basics', 'text/markdown'],
      ['alphatex://reference/full', 'reference-full', 'text/markdown'],
    ]);
    expect(resources.every((found) => (found.description || '').length > 20 && (found.title || '').length > 5)).toBe(true);
    // The size the description of the complete reference names is the one the test of that resource holds it to.
    expect(resources[1]?.description).toContain('Over 100,000 characters.');
  });

  it('the basics resource is the basics with the version line, and nothing else', async () => {
    const [item, ...more] = await resource(client, 'alphatex://reference/basics');
    expect(more).toEqual([]);
    expect([item?.uri, item?.mimeType]).toEqual(['alphatex://reference/basics', 'text/markdown']);
    expect(item?.text).toBe('alphaTex reference for alphaTab 1.9.0.\n\n' + guideText('basics'));
    expect(item?.text.length).toBeLessThanOrEqual(10_000);
  });

  it('the full resource holds the basics, every guide and every entry of alphaTab, without a cap', async () => {
    const [item, ...more] = await resource(client, 'alphatex://reference/full');
    expect(more).toEqual([]);
    expect([item?.uri, item?.mimeType]).toEqual(['alphatex://reference/full', 'text/markdown']);
    const text = item?.text || '';
    expect(text.length).toBeGreaterThan(100_000);
    expect(text.startsWith('alphaTex reference for alphaTab 1.9.0.\n\nbasics (guide): How to write a valid score: ')).toBe(true);
    expect(text).toContain(guideText('basics'));
    const index = referenceIndex();
    expect(index).toHaveLength(230);
    for (const entry of index) expect(text, entry.topic).toContain('\n\n' + entryText(entry));
    expect(text).toBe(referenceText({ kind: 'resource', which: 'full' }));
  });

  it('an unknown resource is an error of the protocol', async () => {
    await expect(client.readResource({ uri: 'alphatex://reference/nosuch' })).rejects.toThrow();
  });
});

describe('the reference and the checker', () => {
  it('every topic the checker names under "see" is a topic of the reference', () => {
    const index = referenceIndex();
    const topics = new Set(index.map((entry) => entry.topic.toLowerCase()));
    const named = [...new Set(Object.values(rules).flatMap((rule) => rule.see))];
    expect(named.sort()).toEqual(['basics', 'durations', 'gr', 'instruments', 'tu', t`\ac`, t`\capo`, t`\rc`, t`\tempo`, t`\ts`].sort());
    for (const topic of named) expect(topics.has(topic.toLowerCase()), topic).toBe(true);
    // The checker also names the topic of any tag or property whose arguments are wrong: each of those is a topic by construction.
    const maps = [documentation.structuralMetaData, documentation.scoreMetaData, documentation.staffMetaData, documentation.barMetaData, documentation.durationChangeProperties, documentation.beatProperties, documentation.noteProperties];
    const keys = maps.flatMap((map) => [...map.keys()]);
    expect(keys).toHaveLength(166);
    for (const key of keys) expect(topics.has(key), key).toBe(true);
  });

  it('what the checker says to see, in real reports, is always a topic that can be read', () => {
    const index = referenceIndex();
    const texts = [
      ...pairsOf(guideText('basics')).map((pair) => pair.wrong),
      // Arguments that do not fit: of a tag, of a beat property, of a note property, of a property of \track and of \staff.
      t`\ts (3 4 5) 3.3.1 |`,
      t`\tempo ("fast" 1 2 3 4) 3.3.1 |`,
      t`\capo ("x" "y") 3.3.1 |`,
      '3.3.4{tu (3 2 1)} 3.3 3.3 3.3 |',
      '3.3.4{dy (f f f)} 3.3 3.3 3.3 |',
      '3.3{b (bend fast 0 4) x}.1 |',
      '3.3{lf (1 2 3)}.1 |',
      t`\track "A" { instrument (1 2) } C4.1 |`,
      t`\track "A" { volume ("x" "y") } C4.1 |`,
      t`\staff { score (1 2 3) } C4.1 |`,
      // Our own rules.
      '3.3.4 |',
      '3.3.4 3.3 3.3 3.3 3.3 |',
      t`\ac 3.3.1 3.3.4 | 3.3.1 |`,
      t`3.3.1 | \ac 3.3.4 | 3.3.1 |`,
      '3.3.8{gr} |',
      '3.3.4{tu (0 2)} 3.3 3.3 3.3 |',
      t`\title "Nothing"`,
      t`\track "A" \ts (3 4) 3.3.2{d} | \track "B" \ts (4 4) 3.3.1 |`,
      '-1.3.1 |',
      t`\tempo 0 3.3.1 |`,
      t`\track "A" { instrument nosuchsound } C4.1 |`,
      t`\track "A" { instrument 200 } C4.1 |`,
      t`\capo -1 3.3.1 |`,
      t`\ro 3.3.1 | \rc 0 3.3.1 |`,
      t`\track "P" { instrument acousticgrandpiano } 3.3.1 |`,
      t`\tuning piano C4.1 |`,
      t`\track "D" { instrument percussion } KickHit.1 |`,
    ];
    const seen = [...new Set(texts.flatMap((alphatex) => [...check(alphatex).errors, ...check(alphatex).warnings].flatMap((problem) => problem.see)))];
    for (const topic of seen) expect(findTopic(index, topic).kind, topic).toBe('entries');
    // Tags, a property of a beat, a property of \track, and guides: every sort of topic the checker names.
    expect(seen.sort()).toEqual([t`\ac`, t`\capo`, t`\rc`, t`\section`, t`\tempo`, t`\ts`, t`\tuning`, 'basics', 'durations', 'gr', 'instruments', 'percussion', 'tu', 'volume']);
  });

  it('every topic that can be asked for fits into one reply together with the line that names what is left out and a full list of hits', () => {
    const index = referenceIndex();
    // What is cut is what one asked topic brings: every entry of that name and the line about its namesake.
    const asked = [...new Set(index.flatMap((entry) => [entry.topic, entry.topic.replace(/^\\/, '')]))];
    const longest = Math.max(...asked.map((topic) => foundText(findTopic(index, topic)).length), ...index.map((entry) => entryText(entry).length));
    expect(asked.length).toBeGreaterThan(index.length / 2);
    const notShown = 'Not shown, because one reply holds at most 20,000 characters: . Ask for them in another call.'.length + MAX_TOPICS * (MAX_TOPIC_LENGTH + 2);
    const hits = Math.max(...['a', 'e', 't', 'the', 'bar', 'note', 'beat'].map((word) => searchText('x'.repeat(MAX_TOPIC_LENGTH), searchEntries(index, word)).length));
    expect(longest + notShown + hits + 4).toBeLessThanOrEqual(MAX_REFERENCE_LENGTH);
  });
});
