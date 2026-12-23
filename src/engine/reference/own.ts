/**
 * Our own guides: the files in content/, one per topic. Two lists in them are not written by hand
 * but read from alphaTab when the reference is built, so that they cannot be wrong: the
 * instrument names and the drum names.
 */
import { readFileSync } from 'node:fs';
import { guideTopics, type ReferenceEntry } from '../../shapes.js';
import { instrumentNames } from '../check/instruments.js';
import { drumList, drumNames } from './drums.js';

/** The text of a list by the name a guide calls it with, as {{name}}. */
export type Lists = Readonly<Record<string, string>>;

/** "0 acousticgrandpiano, 1 brightacousticpiano": every program number with its name. */
export function instrumentList(names: readonly string[]): string {
  return names.map((name, program) => program + ' ' + name).join(', ');
}

export function generatedLists(): Lists {
  return { 'instrument-names': instrumentList([...instrumentNames()]), 'drum-names': drumList(drumNames()) };
}

function filled(topic: string, text: string, lists: Lists): string {
  return text.replace(/\{\{(?<name>[^}]*)\}\}/g, (_, name: string) => {
    const list = lists[name];
    if (list === undefined) throw new Error('content/' + topic + '.md names the list "' + name + '", which does not exist.');
    return list;
  });
}

/**
 * @param markdown The file: a heading line that says what the guide covers, then the text.
 */
export function ownEntry(topic: string, markdown: string, lists: Lists): ReferenceEntry {
  // A checkout on Windows can give the file its line ends.
  const [heading = '', ...rest] = markdown.split(/\r?\n/);
  const summary = /^# +(?<summary>.+)$/.exec(heading)?.groups?.['summary'];
  if (summary === undefined) throw new Error('content/' + topic + '.md must start with a heading line: "# " and what the guide covers.');
  return { topic, kind: 'own', summary: summary.trim(), signatures: [], body: filled(topic, rest.join('\n').trim(), lists), examples: [] };
}

/** The files lie beside dist/ in the package, three levels above this module. */
function readContent(topic: string): string {
  return readFileSync(new URL('../../../content/' + topic + '.md', import.meta.url), 'utf8');
}

/**
 * @param read Tests pass their own reader and lists.
 */
export function ownEntries(read: (topic: string) => string = readContent, lists: Lists = generatedLists()): ReferenceEntry[] {
  return guideTopics.map((topic) => ownEntry(topic, read(topic), lists));
}
