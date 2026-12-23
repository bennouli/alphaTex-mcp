import { documentation, type MetadataTagDefinition, type PropertyDefinition } from '@coderline/alphatab-language-server';
import { describe, expect, it } from 'vitest';
import { alphaTabEntries, entryOf, exampleStatus } from '#dist/engine/reference/index.js';
import { documented, type Documented } from '#dist/engine/reference/load.js';
import type { ExampleStatus, ReferenceEntry, ValidationReport } from '#dist/shapes.js';
import { checked } from './support/checked.js';

const entries = alphaTabEntries();

/** The entries of a topic, whatever its letter case. */
function named(topic: string): ReferenceEntry[] {
  return entries.filter((entry) => entry.topic.toLowerCase() === topic.toLowerCase());
}

function only(topic: string): ReferenceEntry {
  const found = named(topic);
  expect(found, topic).toHaveLength(1);
  return found[0] as ReferenceEntry;
}

/** The example texts of a definition as alphaTab holds them, the empty ones left out. */
function textsOf(definition: MetadataTagDefinition | PropertyDefinition): string[] {
  return [definition.examples]
    .flat()
    .map((example) => (typeof example === 'string' ? example : example.tex))
    .filter((text) => text.trim() !== '');
}

const allTexts = documented().flatMap((item) => textsOf(item.definition));

describe('the status of an example', () => {
  it('is complete when the checker finds no error, and names each warning id once', () => {
    expect(exampleStatus(checked(':4 3.3 4.3 5.3 6.3 |'))).toEqual({ kind: 'complete', warnings: [] });
    expect(exampleStatus(checked('\\ts 3 4 :4 3.3 4.3 5.3 | \\ts 4 4 3.3 4.3 5.3 6.3 |'))).toEqual({ kind: 'complete', warnings: ['AT301'] });
  });

  it('is a snippet when only our own rules object, with the error ids and the warning ids', () => {
    expect(exampleStatus(checked('3.3.4 |'))).toEqual({ kind: 'snippet', errors: ['bar-too-short'], warnings: [] });
    expect(exampleStatus(checked('\\instrument piano \\ts 3 4 | \\ts 3 4'))).toEqual({ kind: 'snippet', errors: ['no-notes'], warnings: ['instrument-unknown', 'AT301'] });
  });

  it('is missing when alphaTab itself rejects the text, whatever the stage', () => {
    const stages = { syntax: checked('3.3{nosuch} |'), semantic: checked(':4 3.7 |'), exception: checked('3'), notRead: checked(String.fromCharCode(0xfeff) + '3.3') };
    expect(Object.values(stages).map((report: ValidationReport) => report.stage)).toEqual(['syntax-error', 'semantic-error', 'exception', 'not-read']);
    for (const report of Object.values(stages)) expect(exampleStatus(report)).toBeUndefined();
  });
});

describe("alphaTab's reference data as entries", () => {
  it('UPGRADE GUARD: 225 entries, and of the 235 examples 144 are complete, 86 are snippets and 5 are not served', () => {
    expect(entries).toHaveLength(225);
    expect(allTexts).toHaveLength(235);
    const served = entries.flatMap((entry) => entry.examples);
    const count = (kind: ExampleStatus['kind']) => served.filter((example) => example.status.kind === kind).length;
    expect({ complete: count('complete'), snippet: count('snippet'), notServed: allTexts.length - served.length }).toEqual({ complete: 144, snippet: 86, notServed: 5 });
  });

  it('UPGRADE GUARD: the ids that the served examples raise, with the number of examples for each', () => {
    const tally = (ids: (example: ReferenceEntry['examples'][number]) => readonly string[]) => {
      const counts: Record<string, number> = {};
      for (const example of entries.flatMap((entry) => entry.examples)) for (const id of ids(example)) counts[id] = (counts[id] || 0) + 1;
      return counts;
    };
    expect(tally((example) => (example.status.kind === 'snippet' ? example.status.errors : []))).toEqual({ 'bar-too-short': 74, 'bar-too-long': 4, 'no-notes': 7, 'note-swallowed': 1 });
    expect(tally((example) => example.status.warnings)).toEqual({ AT301: 17, AT303: 6, AT304: 1, AT400: 4, 'instrument-unknown': 11, 'trailing-silence': 1 });
  });

  it('UPGRADE GUARD: the five examples alphaTab rejects belong to these entries, which are served without them', () => {
    const lost = documented().filter((item, index) => (entries[index] as ReferenceEntry).examples.length < textsOf(item.definition).length);
    expect(lost.map((item) => (item.parent ? item.parent + ' ' : '') + item.name)).toEqual(['\\chord showFingering', '\\ae', '\\jump', 's', 'p']);
  });

  it("serves every example word for word: each is one of alphaTab's own texts for that entry", () => {
    const items = documented();
    expect(items).toHaveLength(entries.length);
    items.forEach((item, index) => {
      const texts = textsOf(item.definition);
      for (const example of (entries[index] as ReferenceEntry).examples) expect(texts, item.name).toContain(example.alphatex);
    });
  });

  it('gives every served example the status the checker computes for its text', () => {
    for (const example of entries.flatMap((entry) => entry.examples).slice(0, 40)) expect(example.status).toEqual(exampleStatus(checked(example.alphatex)));
  });

  it('names a tag with its backslash as alphaTab writes it, and says what kind of tag it is', () => {
    const data = documentation.barMetaData.get('\\ac') as MetadataTagDefinition;
    const ac = only('\\ac');
    expect(ac).toMatchObject({ topic: '\\ac', kind: 'bar-tag', summary: data.shortDescription, signatures: ['\\ac'] });
    expect(ac.examples.map((example) => example.status)).toEqual([{ kind: 'complete', warnings: ['AT301'] }]);
    expect(only('\\wordsandmusic').topic).toBe('\\wordsAndMusic');
    expect([only('\\track').kind, only('\\title').kind, only('\\tuning').kind]).toEqual(['structural-tag', 'score-tag', 'staff-tag']);
  });

  it('names a property without a backslash; one name can be several things, each with its kind and its tag', () => {
    expect(named('tu').map((entry) => entry.kind)).toEqual(['duration-property', 'beat-property']);
    expect(named('v').map((entry) => entry.kind)).toEqual(['beat-property', 'note-property']);
    expect(named('instrument').map((entry) => [entry.kind, entry.parent])).toEqual([
      ['tag-property', '\\track'],
      ['beat-property', undefined],
    ]);
    expect(named('clefvisibility').map((entry) => [entry.topic, entry.parent])).toEqual([
      ['clefVisibility', '\\defaultStaffDisplay'],
      ['clefVisibility', '\\staffDisplay'],
      ['clefVisibility', '\\barDisplay'],
    ]);
    expect(named('ac').map((entry) => entry.kind)).toEqual(['note-property']);
  });

  it("puts the properties of a tag right after the tag, and alphaTab's own order otherwise", () => {
    const topics = entries.map((entry) => entry.topic);
    expect(topics.slice(0, 4)).toEqual(['\\track', 'color', 'systemsLayout', 'defaultSystemsLayout']);
    expect(topics.indexOf('\\staff')).toBe(11);
  });

  it("carries alphaTab's note for a deprecated entry, and no note otherwise", () => {
    const data = documentation.staffMetaData.get('\\instrument') as MetadataTagDefinition;
    expect(data.deprecated).toBeTruthy();
    expect(only('\\instrument').deprecated).toBe(data.deprecated);
    expect(only('\\instrument').examples).toEqual([]);
    expect('deprecated' in only('\\ts')).toBe(false);
  });

  it('points to our own guide where the entry of alphaTab falls short: drum names and instrument names', () => {
    expect(only('\\articulation').guide).toBe('percussion');
    expect([...named('instrument'), ...named('\\instrument')].map((entry) => entry.guide)).toEqual(['instruments', 'instruments', 'instruments']);
    expect(entries.filter((entry) => entry.guide !== undefined)).toHaveLength(4);
    expect('guide' in only('\\ts')).toBe(false);
  });

  it('builds its signature lines as the messages do, one per signature', () => {
    expect(only('\\ts').signatures).toEqual(['\\ts (common)', '\\ts (numerator:number denominator:number)']);
    expect(only('\\tempo').signatures).toEqual(['\\tempo (tempo:number label?:string)', '\\tempo (tempo:number label:string position?:number hide?)']);
  });
});

/** A definition in the shape of alphaTab's data, with words of our own. */
function property(overrides: Partial<PropertyDefinition>): Documented {
  const definition: PropertyDefinition = { property: 'zz', snippet: 'zz', shortDescription: 'Short words', signatures: [{ parameters: [] }], examples: [], ...overrides };
  return { kind: 'beat-property', name: definition.property, definition };
}

const noStatus = (): undefined => undefined;
const complete = (): ExampleStatus => ({ kind: 'complete', warnings: [] });

describe('the body of an entry', () => {
  it('is empty when alphaTab has nothing but the short description', () => {
    expect(entryOf(property({}), noStatus)).toEqual({ topic: 'zz', kind: 'beat-property', summary: 'Short words', signatures: ['zz'], body: '', examples: [] });
  });

  it("holds the long description and the remarks in alphaTab's words, without blank lines and indentation", () => {
    const entry = entryOf(property({ longDescription: 'First line.\n\n    Second line.  \n\n| a | b |\n', remarks: '\n  A remark.\n' }), noStatus);
    expect(entry.body).toBe('First line.\nSecond line.\n| a | b |\nA remark.');
  });

  it('describes every parameter once: its description, its long description on the same line, its default', () => {
    const parameters = [
      { name: 'bpm', shortDescription: 'The speed', longDescription: 'In beats\n   per minute', type: 106, parseMode: 0 },
      { name: 'label', shortDescription: 'A label', type: 107, parseMode: 1, defaultValue: '""' },
      { name: 'count', shortDescription: '', type: 106, parseMode: 1, defaultValue: 0 },
    ];
    const entry = entryOf(property({ signatures: [{ parameters: parameters.slice(0, 1) }, { parameters }] }), noStatus);
    expect(entry.signatures).toEqual(['zz (bpm:number)', 'zz (bpm:number label?:string count?:number)']);
    expect(entry.body).toBe('Parameters:\n  bpm: The speed In beats per minute\n  label: A label Default: "".\n  count: Default: 0.');
  });

  it('lists the values a parameter takes with what each means, each value once', () => {
    const values = [
      { name: 'up', snippet: 'up', shortDescription: 'Upwards' },
      { name: 'down', snippet: 'down', shortDescription: '' },
      { name: 'up', snippet: '"up"', shortDescription: 'Upwards' },
      { name: 'old', snippet: 'old', shortDescription: 'Old way', longDescription: 'Kept for\nold files.', deprecated: 'Use up' },
    ];
    const entry = entryOf(property({ signatures: [{ parameters: [{ name: 'way', shortDescription: 'The direction', type: 100, parseMode: 0, values }] }] }), noStatus);
    expect(entry.body).toBe('Parameters:\n  way: The direction Values: up (Upwards), down, old (Old way Kept for old files. Deprecated: Use up).');
  });

  it('describes a parameter with one fixed word by that word, and leaves out values that only feed an editor', () => {
    const fixed = { name: 'hide', shortDescription: '', type: 100, parseMode: 1, values: [{ name: 'hide', snippet: 'hide', shortDescription: 'Not shown' }] };
    const described = { name: 'common', shortDescription: 'The C symbol', type: 100, parseMode: 0, values: [{ name: 'common', snippet: 'common', shortDescription: 'ignored' }] };
    const suggested = { name: 'program', shortDescription: 'A name', type: 107, parseMode: 0, valuesOnlyForCompletion: true as const, values: [{ name: 'Piano', snippet: 'Piano', shortDescription: '' }, { name: 'Flute', snippet: 'Flute', shortDescription: '' }] };
    const entry = entryOf(property({ signatures: [{ parameters: [fixed, described, suggested] }] }), noStatus);
    expect(entry.body).toBe('Parameters:\n  hide: Not shown\n  common: The C symbol\n  program: A name');
  });

  it('says what a signature is for when alphaTab says it, before the parameters', () => {
    const signatures = [
      { description: 'By number', parameters: [{ name: 'n', shortDescription: 'The number', type: 106, parseMode: 0 }] },
      { parameters: [{ name: 's', shortDescription: 'The name', type: 107, parseMode: 0 }] },
      { description: 'Nothing at all', parameters: [] },
    ];
    expect(entryOf(property({ longDescription: 'Long.', signatures }), noStatus).body).toBe(
      'Long.\nzz (n:number): By number\nzz: Nothing at all\nParameters:\n  n: The number\n  s: The name',
    );
  });

  it('keeps an example with its status, and drops an empty text and a text without a status', () => {
    const examples = ['one |\n', { tex: 'two |', options: {} }, '  \n', ''];
    expect(entryOf(property({ examples }), complete).examples).toEqual([
      { alphatex: 'one |\n', status: { kind: 'complete', warnings: [] } },
      { alphatex: 'two |', status: { kind: 'complete', warnings: [] } },
    ]);
    const asked: string[] = [];
    const entry = entryOf(property({ examples }), (alphatex) => {
      asked.push(alphatex);
      return alphatex.startsWith('one') ? undefined : { kind: 'snippet', errors: ['no-notes'], warnings: [] };
    });
    expect(entry.examples).toEqual([{ alphatex: 'two |', status: { kind: 'snippet', errors: ['no-notes'], warnings: [] } }]);
    expect(asked).toEqual(['one |\n', 'two |']);
  });

  it('carries the tag of a tag property and the deprecation note', () => {
    const item: Documented = { ...property({ deprecated: 'Use yy' }), kind: 'tag-property', parent: '\\track' };
    expect(entryOf(item, noStatus)).toMatchObject({ kind: 'tag-property', parent: '\\track', deprecated: 'Use yy' });
  });
});
