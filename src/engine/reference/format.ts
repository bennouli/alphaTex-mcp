/** The reference as text: one entry, the answer for a topic, search hits, the list of topics and the whole texts. Pure. */
import { ALPHATAB_VERSION, MAX_SEARCH_HITS } from '../../limits.js';
import type { EntryKind, Example, ExampleStatus, ReferenceEntry } from '../../shapes.js';
import { grouped } from '../../texts.js';
import type { Found } from './lookup.js';

const kindLabels: Readonly<Record<EntryKind, string>> = {
  'structural-tag': 'structural tag',
  'score-tag': 'score tag',
  'staff-tag': 'staff tag',
  'bar-tag': 'bar tag',
  'duration-property': 'duration property',
  'beat-property': 'beat property',
  'note-property': 'note property',
  'tag-property': 'tag property',
  own: 'guide',
};

const groupLabels: Readonly<Record<EntryKind, string>> = {
  own: 'Guides',
  'structural-tag': 'Structural tags',
  'score-tag': 'Score tags',
  'staff-tag': 'Staff tags',
  'bar-tag': 'Bar tags',
  'duration-property': 'Duration properties',
  'beat-property': 'Beat properties',
  'note-property': 'Note properties',
  'tag-property': 'Tag properties',
};

/** What an entry is, in words. A property that only one tag takes names that tag. */
function label(entry: ReferenceEntry): string {
  return entry.parent ? 'property of ' + entry.parent : kindLabels[entry.kind];
}

function header(entry: ReferenceEntry): string {
  return entry.topic + ' (' + label(entry) + '): ' + entry.summary;
}

function warningsText(warnings: readonly string[]): string[] {
  if (warnings.length === 0) return [];
  return [(warnings.length === 1 ? 'warning: ' : 'warnings: ') + warnings.join(', ')];
}

/** What the checker says about an example. A snippet names the errors that make it one. */
function statusText(status: ExampleStatus): string {
  const warnings = warningsText(status.warnings);
  if (status.kind === 'snippet') return 'a snippet, not a complete score (' + [status.errors.join(', '), ...warnings].join('; ') + ')';
  return ['a complete valid score', ...warnings.map((text) => '(' + text + ')')].join(' ');
}

/** alphaTab's text line for line, each line set in by two spaces. Indentation means nothing in alphaTex. */
function exampleLines(example: Example): string[] {
  const lines = example.alphatex.trimEnd().split('\n');
  return ['Example, ' + statusText(example.status) + ':', ...lines.map((line) => (line.trim() === '' ? '' : '  ' + line.trimEnd()))];
}

function optionalLine(prefix: string, value: string | undefined, suffix = ''): string[] {
  return value ? [prefix + value + suffix] : [];
}

/** One entry in full. */
export function entryText(entry: ReferenceEntry): string {
  return [
    header(entry),
    ...optionalLine('Deprecated: ', entry.deprecated),
    ...entry.signatures.map((signature) => 'Signature: ' + signature),
    ...optionalLine('See the topic ', entry.guide, ' for the names that alphaTab really accepts.'),
    ...optionalLine('', entry.body),
    ...entry.examples.flatMap(exampleLines),
  ].join('\n');
}

const HOW_TO_FIND = 'Call alphatex_reference with no arguments for the list of topics, or pass a word as search.';

/** The answer for one topic that was asked for. An unknown topic is an answer too, not a failure. */
export function foundText(found: Found): string {
  if (found.kind === 'unknown') {
    return ['Unknown topic "' + found.asked + '".', ...optionalLine('Nearest topics: ', found.nearest.join(', '), '.'), HOW_TO_FIND].join(' ');
  }
  return [...found.entries.map(entryText), ...optionalLine('There is also the topic ', found.also, '.')].join('\n\n');
}

/** A search hit in one line: topic, kind, signatures, short description. */
export function hitLine(entry: ReferenceEntry): string {
  const what = [...optionalLine('', entry.signatures.join(' ; ')), entry.summary].join(' — ');
  return entry.topic + ' (' + label(entry) + '): ' + what;
}

function hitCount(hits: number): string {
  if (hits === 0) return '0. The search looks for these exact characters in the names and descriptions of all topics.';
  return hits > MAX_SEARCH_HITS ? hits + ' (the first ' + MAX_SEARCH_HITS + ' are listed; search for a longer word to narrow it down).' : hits + '.';
}

/** @param hits Every entry that matches, best first. */
export function searchText(search: string, hits: readonly ReferenceEntry[]): string {
  return ['Search "' + search.trim() + '", hits: ' + hitCount(hits.length), ...hits.slice(0, MAX_SEARCH_HITS).map(hitLine)].join('\n');
}

/** The heading an entry stands under in a list by kind. */
function groupOf(entry: ReferenceEntry): string {
  return entry.parent ? 'Properties of ' + entry.parent : groupLabels[entry.kind];
}

/** The entries by heading: the kinds in the order of the reference, then the properties of single tags. */
function groups(index: readonly ReferenceEntry[]): Map<string, ReferenceEntry[]> {
  const byHeading = new Map<string, ReferenceEntry[]>();
  const ordered = [...index.filter((entry) => !entry.parent), ...index.filter((entry) => entry.parent)];
  for (const entry of ordered) byHeading.set(groupOf(entry), [...(byHeading.get(groupOf(entry)) || []), entry]);
  return byHeading;
}

/** Every topic name once, by kind. */
export function topicList(index: readonly ReferenceEntry[]): string {
  return [...groups(index)].map(([heading, entries]) => heading + ': ' + [...new Set(entries.map((entry) => entry.topic))].join(', ')).join('\n');
}

const VERSION_LINE = 'alphaTex reference for alphaTab ' + ALPHATAB_VERSION + '.';

function isBasics(entry: ReferenceEntry): boolean {
  return entry.kind === 'own' && entry.topic === 'basics';
}

/** The alphaTab version, then the text of our basics guide. */
export function basicsText(index: readonly ReferenceEntry[]): string {
  return [VERSION_LINE, ...index.filter(isBasics).map((entry) => entry.body)].join('\n\n');
}

/** What a call without arguments gets: the basics and every topic name. */
export function overviewText(index: readonly ReferenceEntry[]): string {
  return basicsText(index) + '\n\nTopics for alphatex_reference. Write a tag with its backslash and a property without.\n' + topicList(index);
}

/** Everything: every guide and every entry in full. It has no cap. */
export function fullText(index: readonly ReferenceEntry[]): string {
  return [VERSION_LINE, ...index.map(entryText)].join('\n\n');
}

/** The answer for one topic, ready to print. */
export interface Block {
  /** The topic as it was asked for. */
  readonly asked: string;
  readonly text: string;
}

function leftOutLine(blocks: readonly Block[], limit: number): string[] {
  if (blocks.length === 0) return [];
  const names = blocks.map((block) => block.asked).join(', ');
  return ['Not shown, because one reply holds at most ' + grouped(limit) + ' characters: ' + names + '. Ask for them in another call.'];
}

function replyWith(blocks: readonly Block[], count: number, after: readonly string[], limit: number): string {
  return [...blocks.slice(0, count).map((block) => block.text), ...leftOutLine(blocks.slice(count), limit), ...after].join('\n\n');
}

/**
 * As many blocks as fit under the limit, in their order, then a line that names the topics left
 * out, then what follows the topics in any case. The reply stops at a block boundary: a block is
 * shown whole or not at all.
 * @param after What comes after the topics whatever happens, such as the hits of a search.
 */
export function cappedReply(blocks: readonly Block[], after: readonly string[], limit: number): string {
  const counts = blocks.map((_, index) => blocks.length - index);
  const replies = counts.map((count) => replyWith(blocks, count, after, limit));
  return replies.find((reply) => reply.length <= limit) || replyWith(blocks, 0, after, limit);
}
