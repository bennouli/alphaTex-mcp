/** alphaTab's documentation data: the tag names, which the walk of the syntax tree needs, the signatures, which the messages need, and every definition for the reference. */
import { documentation, type MetadataTagDefinition, type PropertyDefinition } from '@coderline/alphatab-language-server';
import type { EntryKind } from '../../shapes.js';
import { signatureEntry, type SignatureEntry } from './signatures.js';

function names(tags: ReadonlyMap<string, unknown>): string[] {
  return [...tags.keys()].map((tag) => tag.replace(/^\\/, '').toLowerCase());
}

/** The names of alphaTab's tags by what they apply to, in lower case and without the backslash. */
export const tagNames = {
  structural: names(documentation.structuralMetaData),
  score: names(documentation.scoreMetaData),
  staff: names(documentation.staffMetaData),
  bar: names(documentation.barMetaData),
} as const;

const tagGroups = [
  ['structural-tag', documentation.structuralMetaData],
  ['score-tag', documentation.scoreMetaData],
  ['staff-tag', documentation.staffMetaData],
  ['bar-tag', documentation.barMetaData],
] as const;

const propertyGroups = [
  ['duration-property', documentation.durationChangeProperties],
  ['beat-property', documentation.beatProperties],
  ['note-property', documentation.noteProperties],
] as const;

export type Definition = MetadataTagDefinition | PropertyDefinition;

/** One tag or property of alphaTab's data, with what it is. */
export interface Documented {
  readonly kind: Exclude<EntryKind, 'own'>;
  /** For a property that only one tag takes: that tag. */
  readonly parent?: string;
  /** As alphaTab writes it: a tag with its backslash, such as \wordsAndMusic, a property without. */
  readonly name: string;
  readonly definition: Definition;
}

function propertiesOf(tag: MetadataTagDefinition): Documented[] {
  const properties = tag.properties ? [...tag.properties.values()] : [];
  return properties.map((definition) => ({ kind: 'tag-property', parent: tag.tag, name: definition.property, definition }));
}

/** Every tag, each followed by the properties that only it takes, then every property of durations, beats and notes. */
export function documented(): Documented[] {
  const tags = tagGroups.flatMap(([kind, map]) => [...map.values()].flatMap((tag) => [{ kind, name: tag.tag, definition: tag }, ...propertiesOf(tag)]));
  const properties = propertyGroups.flatMap(([kind, map]) => [...map.values()].map((definition) => ({ kind, name: definition.property, definition })));
  return [...tags, ...properties];
}

function sameForms(a: SignatureEntry, b: SignatureEntry): boolean {
  return a.forms.join('\n') === b.forms.join('\n');
}

/** By name in lower case. A property of two kinds, such as tu, is kept once when both read the same. */
function indexed(): Map<string, SignatureEntry[]> {
  const index = new Map<string, SignatureEntry[]>();
  for (const { name, definition } of documented()) {
    const key = name.toLowerCase();
    const known = index.get(key) || [];
    const entry = signatureEntry(key, definition.signatures);
    if (!known.some((other) => sameForms(other, entry))) index.set(key, [...known, entry]);
  }
  return index;
}

let index: Map<string, SignatureEntry[]> | undefined;

/**
 * The signatures of the tags or properties of a name, whatever its letter case. A tag is asked for
 * with its backslash and a property without, because some names are both. The index is built on the first call.
 */
export function signaturesNamed(name: string): SignatureEntry[] {
  index ??= indexed();
  return index.get(name.toLowerCase()) || [];
}
