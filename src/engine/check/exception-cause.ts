/** Rule C: alphaTab threw and left no error diagnostic. Names the known cause when one matches. */
import { MAX_CULPRITS_TRIED } from '../../limits.js';
import type { Range } from '../../shapes.js';
import { parse } from '../parse.js';
import { acceptedDrumNumbers, acceptedDrumRanges, failsAsDrumName } from '../reference/drums.js';
import { signaturesNamed } from '../reference/load.js';
import { offsetsOf, rangeOf } from './positions.js';
import { problem, type Finding } from './problem.js';
import type { Source } from './source.js';
import { argumentsOf, beatProperties, isNumber, isText, notesOf, propertyName, tagName, tagProperties, type BarNode, type MetaDataNode, type NoteNode, type PropertyNode, type ScoreNode } from './tree.js';
import { shortened } from './words.js';

/** What in the text made alphaTab fail, as far as the syntax tree shows it. */
interface Cause {
  readonly text: string;
  readonly position: Range | undefined;
  /** Topics that say more than the basics do. */
  readonly see?: readonly string[];
}

/** One failure of alphaTab 1.9.0 that is known by the text of its exception. All were found by running it. */
interface KnownCause {
  /** The exception message contains one of these. */
  readonly marks: readonly string[];
  /** Looks for the place in the syntax tree. */
  find(bars: readonly BarNode[], source: Source): Cause | undefined;
  /** What to say when the tree does not show the place. */
  readonly general: string;
}

function namesPercussion(node: MetaDataNode | PropertyNode): boolean {
  const [first] = argumentsOf(node);
  return isText(first) && first.text.toLowerCase() === 'percussion';
}

/** Whether the text is on a track for drums after a tag, given what it was before. */
function onDrumsAfter(onDrums: boolean, meta: MetaDataNode): boolean {
  switch (tagName(meta)) {
    case 'track':
      return tagProperties(meta).some((property) => propertyName(property) === 'instrument' && namesPercussion(property));
    case 'instrument':
      return onDrums || namesPercussion(meta);
    case 'articulation':
      return true;
    default:
      return onDrums;
  }
}

/** A note of the text that is written as a bare number or a word, and whether it stands on a track for drums. */
interface Candidate {
  readonly note: NoteNode;
  readonly onDrums: boolean;
}

/** What a tag left over of a note stands right after a dot, and is no note of its own. */
function isLeftOver(note: NoteNode, source: Source): boolean {
  return source.points[offsetsOf(note)[0] - 1] === '.';
}

function candidates(bars: readonly BarNode[], source: Source): Candidate[] {
  let onDrums = false;
  return bars.flatMap((bar) => {
    onDrums = bar.metaData.reduce(onDrumsAfter, onDrums);
    const notes = bar.beats.flatMap(notesOf).filter((note) => !note.noteString && !isLeftOver(note, source));
    return notes.map((note) => {
      // The first drum on a staff makes it one for drums.
      onDrums ||= isDrum(note);
      return { note, onDrums };
    });
  });
}

function isDrum({ noteValue }: NoteNode): boolean {
  return isNumber(noteValue) && acceptedDrumNumbers().has(noteValue.value);
}

function badNumber(all: readonly Candidate[]): Cause | undefined {
  const bad = all.find(({ note }) => isNumber(note.noteValue) && !isDrum(note));
  if (!bad || !isNumber(bad.note.noteValue)) return undefined;
  const { value } = bad.note.noteValue;
  const position = rangeOf(bad.note);
  if (bad.onDrums) {
    return { text: 'the number ' + value + ' is no drum. alphaTab accepts the drum numbers ' + acceptedDrumRanges() + ', and fails on any other.', position, see: ['percussion'] };
  }
  return { text: 'the note "' + value + '" has no string. A bare number is not a note: a fretted note is written fret.string, such as ' + value + '.3.', position };
}

function badDrumName(all: readonly Candidate[]): Cause | undefined {
  const names = all.flatMap(({ note }) => (isText(note.noteValue) ? [{ name: note.noteValue.text, note }] : []));
  // Each name is tried once, however often the text writes it.
  const failing = new Set([...new Set(names.map(({ name }) => name))].filter(failsAsDrumName));
  const bad = names.find(({ name }) => failing.has(name));
  if (!bad) return undefined;
  return {
    text: 'the drum name "' + bad.name + '". alphaTab lists it and then fails on it. Write another drum from the topic percussion, such as SnareHit.',
    position: rangeOf(bad.note),
    see: ['percussion'],
  };
}

/** alphaTab looks a drum up and does not find it: a number that is none, or one of the names it lists by mistake. */
function unknownDrum(bars: readonly BarNode[], source: Source): Cause | undefined {
  const all = candidates(bars, source);
  return badNumber(all) || badDrumName(all);
}

function emptyArguments(bars: readonly BarNode[]): Cause | undefined {
  const effects = bars.flatMap((bar) => bar.beats.flatMap(beatProperties));
  const effect = effects.find((property) => property.arguments?.openParenthesis && argumentsOf(property).length === 0);
  if (!effect) return undefined;
  return {
    text: 'the empty argument list of {' + shortened(effect.property.text) + ' ()}. Write the values between the parentheses, or remove the effect.',
    position: rangeOf(effect),
  };
}

function nowhere(): undefined {
  return undefined;
}

const emptyArgumentList = 'Known cause: an empty argument list "()" on one of the effects b, be, tb, tbe or ah.';

const knownCauses: readonly KnownCause[] = [
  {
    marks: ['outputMidiNumber'],
    find: unknownDrum,
    general:
      'Known causes: a bare number where a note belongs (a fretted note is written fret.string, such as 12.3), or a tag without parentheses that takes the start of the next note for its argument (the error note-swallowed names it).',
  },
  { marks: ['nodeType', "'value'"], find: emptyArguments, general: emptyArgumentList },
  {
    // alphaTab 1.9.0 says 'addBeat'. The specification names 'beats'.
    marks: ["'beats'", "'addBeat'"],
    find: nowhere,
    general: 'Known cause: \\voice tags directly before a new \\track. Remove them, or write the notes of each voice after its tag.',
  },
];

/** A tag or an effect as the text writes it, with its topic and short scores that hold nothing else. */
interface Suspect {
  readonly topic: string;
  readonly written: string;
  readonly position: Range | undefined;
  readonly alone: readonly string[];
}

function suspects(bars: readonly BarNode[], source: Source): Suspect[] {
  const suspect = (node: MetaDataNode | PropertyNode, topic: string, alone: (written: string) => string[]): Suspect => {
    const written = source.points.slice(...offsetsOf(node)).join('');
    return { topic, written, position: rangeOf(node), alone: alone(written) };
  };
  return bars.flatMap((bar) => [
    ...bar.metaData.map((meta) => suspect(meta, '\\' + meta.tag.tag.text, (written) => [written + ' 3.3.1 |', written + ' C4.1 |'])),
    ...bar.beats.flatMap(beatProperties).map((property) => suspect(property, property.property.text, (written) => ['3.3.1{' + written + '} |', '3.3{' + written + '}.1 |'])),
  ]);
}

/** alphaTab does not check the kind of every argument, and fails on some. The first tag or effect that fails on its own in the same way is the cause. */
function wrongArgument(said: string, bars: readonly BarNode[], source: Source): Cause | undefined {
  const each = new Map(suspects(bars, source).reverse().map((suspect) => [suspect.written, suspect]));
  const failsAlone = ({ alone }: Suspect): boolean => alone.some((alphatex) => messageOf(parse(alphatex).thrown) === said);
  const culprit = [...each.values()].reverse().slice(0, MAX_CULPRITS_TRIED).find(failsAlone);
  if (!culprit) return undefined;
  const { topic, written, position } = culprit;
  const forms = signaturesNamed(topic).flatMap((entry) => entry.forms);
  return {
    text: 'in "' + shortened(written) + '" an argument is missing or of the wrong kind, such as a number in place of a name. It is written ' + [...new Set(forms)].join(' or ') + '.',
    position,
    see: [topic],
  };
}

function explain(said: string, bars: readonly BarNode[], source: Source): Cause {
  const known = knownCauses.find((cause) => cause.marks.some((mark) => said.includes(mark)));
  if (!known) {
    const wrong = wrongArgument(said, bars, source);
    return wrong ? { ...wrong, text: 'Known cause: ' + wrong.text } : { text: 'No known cause matches. alphaTab said: ' + said, position: undefined };
  }
  const found = known.find(bars, source);
  return found ? { ...found, text: 'Known cause: ' + found.text } : { text: known.general, position: undefined };
}

/** The last place the syntax tree reached, as a sentence. */
function reach(tree: ScoreNode | undefined): string {
  return tree?.end ? 'The syntax tree reaches line ' + tree.end.line + ', column ' + tree.end.col + '. ' : '';
}

function messageOf(thrown: unknown): string {
  return thrown instanceof Error ? thrown.message : String(thrown);
}

/** The problem for a failure of alphaTab that left no error diagnostic. Never a stack trace. */
export function exceptionProblem(thrown: unknown, tree: ScoreNode | undefined, source: Source): Finding {
  const said = messageOf(thrown);
  const cause = explain(said, tree ? tree.bars : [], source);
  const message = 'alphaTab failed while reading this score and gave no diagnostic. ' + reach(tree) + cause.text;
  return problem('alphatab-exception', message, { position: cause.position, ...(cause.see && { see: cause.see }) });
}
