/** Finding topics in the reference: by name, by the nearest names for an unknown one, and by a word. Pure. */
import { MAX_TOPIC_SUGGESTIONS } from '../../limits.js';
import type { ReferenceEntry } from '../../shapes.js';
import { nearestNames, wordInside } from '../nearest.js';

/** What the reference has for one topic that was asked for. */
export type Found =
  | {
      readonly kind: 'entries';
      /** The topic as it was written, without the spaces around it. */
      readonly asked: string;
      readonly entries: readonly ReferenceEntry[];
      /** The topic of the same name of the other sort: the tag for a property, a property for the tag. */
      readonly also?: string;
    }
  | { readonly kind: 'unknown'; readonly asked: string; readonly nearest: readonly string[] };

/** Topics are compared without regard to letter case. A tag keeps its backslash: \ac and ac are two topics. */
function keyOf(topic: string): string {
  return topic.trim().toLowerCase();
}

/** The name without the backslash that marks a tag. */
function bare(key: string): string {
  return key.replace(/^\\/, '');
}

function named(index: readonly ReferenceEntry[], key: string): ReferenceEntry[] {
  return index.filter((entry) => keyOf(entry.topic) === key);
}

/** The same name as a tag when it was asked as a property, and the other way round. */
function otherSort(key: string): string {
  return key.startsWith('\\') ? bare(key) : '\\' + key;
}

function distinct(values: readonly string[]): string[] {
  return [...new Set(values)];
}

/** The topics whose name without the backslash is nearest to the unknown one. */
function nearestTopics(index: readonly ReferenceEntry[], key: string): string[] {
  const names = distinct(index.map((entry) => bare(keyOf(entry.topic))));
  const near = nearestNames(bare(key), names, wordInside);
  const topics = near.flatMap((name) => index.filter((entry) => bare(keyOf(entry.topic)) === name).map((entry) => entry.topic));
  return distinct(topics).slice(0, MAX_TOPIC_SUGGESTIONS);
}

export function findTopic(index: readonly ReferenceEntry[], topic: string): Found {
  const asked = topic.trim();
  const key = keyOf(topic);
  const entries = named(index, key);
  if (entries.length === 0) return { kind: 'unknown', asked, nearest: nearestTopics(index, key) };
  const [other] = named(index, otherSort(key));
  return { kind: 'entries', asked, entries, ...(other ? { also: other.topic } : {}) };
}

/** Each topic once, in the order asked. */
export function findTopics(index: readonly ReferenceEntry[], topics: readonly string[]): Found[] {
  const keys = topics.map(keyOf);
  const first = topics.filter((topic, at) => keys.indexOf(keyOf(topic)) === at);
  return first.map((topic) => findTopic(index, topic));
}

/** Where a word is found, best first: the topic has that very name, its name contains the word, its short description does, its text does. */
const RANKS = [0, 1, 2, 3];

/** The rank of an entry for a word, or -1 when the word is nowhere in it. */
function rank(entry: ReferenceEntry, word: string): number {
  const name = keyOf(entry.topic);
  return [bare(name) === bare(word), name.includes(word), entry.summary.toLowerCase().includes(word), entry.body.toLowerCase().includes(word)].indexOf(true);
}

/** Every entry whose name or description contains the word, without regard to letter case. Name matches come first. */
export function searchEntries(index: readonly ReferenceEntry[], search: string): ReferenceEntry[] {
  const word = keyOf(search);
  return RANKS.flatMap((wanted) => index.filter((entry) => rank(entry, word) === wanted));
}
