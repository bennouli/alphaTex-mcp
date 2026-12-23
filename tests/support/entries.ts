import type { ReferenceEntry } from '#dist/shapes.js';

/** An entry with words of our own, for the tests of the pure reference functions. */
export function entry(topic: string, kind: ReferenceEntry['kind'], extra: Partial<ReferenceEntry> = {}): ReferenceEntry {
  return { topic, kind, summary: 'About ' + topic, signatures: [topic], body: '', examples: [], ...extra };
}

/** A small reference in the order of the real one: our guides, the tags with their properties, the other properties. */
export const smallIndex: readonly ReferenceEntry[] = [
  entry('basics', 'own', { summary: 'How to write a score', signatures: [], body: 'Basics body.\nSecond line.' }),
  entry('percussion', 'own', { summary: 'Drums', signatures: [], body: 'Drum names and the tempo of a groove.' }),
  entry('\\track', 'structural-tag', { signatures: ['\\track (name?:string)'] }),
  entry('instrument', 'tag-property', { parent: '\\track', signatures: ['instrument (program:number)', 'instrument (percussion)'] }),
  entry('\\wordsAndMusic', 'score-tag'),
  entry('\\tuning', 'staff-tag'),
  entry('hide', 'tag-property', { parent: '\\tuning' }),
  entry('\\tempo', 'bar-tag', { signatures: ['\\tempo (bpm:number)'], summary: 'Set the speed' }),
  entry('\\ac', 'bar-tag', { summary: 'Mark a pickup bar' }),
  entry('tu', 'duration-property'),
  entry('tu', 'beat-property'),
  entry('tempo', 'beat-property', { body: 'Changes the speed from this beat on.' }),
  entry('instrument', 'beat-property'),
  entry('ac', 'note-property', { summary: 'Accent', body: 'A louder NOTE.' }),
  entry('hide', 'note-property'),
];
