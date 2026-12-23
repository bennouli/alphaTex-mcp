/** Names for the nodes of alphaTab's syntax tree, and the small questions every rule asks of them. */
import * as alphaTab from '@coderline/alphatab';

export type ScoreNode = alphaTab.importer.alphaTex.AlphaTexScoreNode;
export type BarNode = alphaTab.importer.alphaTex.AlphaTexBarNode;
export type BeatNode = alphaTab.importer.alphaTex.AlphaTexBeatNode;
export type NoteNode = alphaTab.importer.alphaTex.AlphaTexNoteNode;
export type MetaDataNode = alphaTab.importer.alphaTex.AlphaTexMetaDataNode;
export type PropertyNode = alphaTab.importer.alphaTex.AlphaTexPropertyNode;
export type NumberNode = alphaTab.importer.alphaTex.AlphaTexNumberLiteral;
export type TextNode = alphaTab.importer.alphaTex.AlphaTexStringLiteral | alphaTab.importer.alphaTex.AlphaTexIdentifier;
export type ValueNode = alphaTab.importer.alphaTex.IAlphaTexArgumentValue | alphaTab.importer.alphaTex.IAlphaTexNoteValueNode;

const { AlphaTexNodeType } = alphaTab.importer.alphaTex;

/** A tag's name as alphaTab compares it: lower case, without the backslash. */
export function tagName(meta: MetaDataNode): string {
  return meta.tag.tag.text.toLowerCase();
}

/** A property's name as alphaTab compares it. */
export function propertyName(property: PropertyNode): string {
  return property.property.text.toLowerCase();
}

/** The arguments of a tag or a property, with or without parentheses. */
export function argumentsOf(node: MetaDataNode | PropertyNode): readonly ValueNode[] {
  return node.arguments ? node.arguments.arguments : [];
}

export function isNumber(node: ValueNode | undefined): node is NumberNode {
  return node?.nodeType === AlphaTexNodeType.Number;
}

export function isString(node: unknown): node is TextNode {
  return (node as { nodeType?: unknown } | null)?.nodeType === AlphaTexNodeType.String;
}

/** A bare word, written without quotes. */
export function isWord(node: unknown): node is TextNode {
  return (node as { nodeType?: unknown } | null)?.nodeType === AlphaTexNodeType.Ident;
}

/** A quoted string or a bare word. */
export function isText(node: unknown): node is TextNode {
  return isString(node) || isWord(node);
}

/** What of a node leads to further nodes. Places and comments hold no node. */
function children(node: object): unknown[] {
  return Object.entries(node)
    .filter(([key]) => !['start', 'end', 'leadingComments', 'trailingComments'].includes(key))
    .map(([, value]) => value);
}

function isUnseenObject(value: unknown, seen: WeakSet<object>): value is object {
  return typeof value === 'object' && value !== null && !seen.has(value);
}

/** Every node of a syntax tree, each once, whatever the tree is made of. */
export function everyNode(tree: unknown): object[] {
  const nodes: object[] = [];
  const seen = new WeakSet<object>();
  const open: unknown[] = [tree];
  while (open.length > 0) {
    const node = open.pop();
    if (!isUnseenObject(node, seen)) continue;
    seen.add(node);
    nodes.push(node);
    open.push(...children(node));
  }
  return nodes;
}

/** Every text the score writes: the quoted strings as alphaTab reads them, and the bare words, tag names included. */
export function writtenTexts(tree: unknown): string[] {
  return everyNode(tree)
    .filter(isText)
    .map((node) => node.text);
}

/**
 * How many beats of the score one beat node makes. alphaTab copies a beat n - 1 times for `*n`,
 * so a multiplier of zero or less still leaves the beat itself. A multiplier is always a whole number.
 */
export function beatCount(beat: BeatNode): number {
  if (!beat.notes && !beat.rest) return 0; // a lone duration change such as ":8"
  return beat.beatMultiplierValue ? Math.max(1, beat.beatMultiplierValue.value) : 1;
}

/** The properties of a tag's braces, such as `instrument` in `\track "T" { instrument flute }`. */
export function tagProperties(meta: MetaDataNode): readonly PropertyNode[] {
  return meta.properties ? meta.properties.properties : [];
}

/** Every property written on a beat: on its duration change, on the beat itself and on its notes. */
export function beatProperties(beat: BeatNode): PropertyNode[] {
  const groups = [beat.durationChange?.properties, beat.beatEffects, ...notesOf(beat).map((note) => note.noteEffects)];
  return groups.flatMap((group) => (group ? group.properties : []));
}

export function notesOf(beat: BeatNode): readonly NoteNode[] {
  return beat.notes ? beat.notes.notes : [];
}
