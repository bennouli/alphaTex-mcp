/**
 * The drum names alphaTab's parser really accepts. alphaTab's own table of them is partly wrong,
 * so the names are read from the parser: its message for an unknown name lists every name it knows.
 */
import type * as alphaTab from '@coderline/alphatab';
import { MAX_DRUM_SUGGESTIONS } from '../../limits.js';
import { andList } from '../check/words.js';
import { nearestNames } from '../nearest.js';
import { parse, type Parsed } from '../parse.js';

/** A drum name and the number that can be written in its place. */
export interface DrumName {
  readonly name: string;
  readonly number: number;
}

const HEAD = '\\track "Drums" { instrument percussion }\n\\articulation (defaults)\n';

/** A name that can stand without quotes. alphaTab lists every drum under such a name and under a longer one in quotes. */
function isPlain(name: string): boolean {
  return /^[a-z][a-z0-9]*$/.test(name);
}

/** Every name alphaTab lists when it meets a drum name it does not know, the longer ones too. */
function listedNames(read: (alphatex: string) => Parsed): string[] {
  const messages = read(HEAD + 'nosuchdrumname.1 |').diagnostics.map((found) => found.message);
  const lists = messages.flatMap((message) => /oneOf\((?<names>.*)\)/s.exec(message)?.groups?.['names'] || []);
  return lists.flatMap((list) => list.split(',').map((name) => name.trim()));
}

/** The names that alphaTab lists and that can stand without quotes. */
export function readDrumNames(read: (alphatex: string) => Parsed): string[] {
  return listedNames(read).filter(isPlain);
}

/** The numbers of the drums that the notes of a track stand for. */
function numbersOfNotes(track: alphaTab.model.Track): number[] {
  const notes = track.staves.flatMap((staff) => staff.bars.flatMap((bar) => bar.voices.flatMap((voice) => voice.beats.flatMap((beat) => beat.notes))));
  // A note names its drum by the place of the drum in the list of its track.
  const used = new Set(notes.map((note) => note.percussionArticulation));
  return track.percussionArticulations.filter((_, place) => used.has(place)).map((drum) => drum.id);
}

/** The number of the drum a name stands for, or nothing when alphaTab cannot read a score with that name. */
function numberOf(name: string, read: (alphatex: string) => Parsed): DrumName[] {
  const tracks = read(HEAD + name + '.1 |').score?.tracks || [];
  return tracks.flatMap(numbersOfNotes).map((number) => ({ name, number }));
}

/**
 * Every name that gives a drum, with its number. alphaTab 1.9.0 lists two names that it then
 * fails on; they are left out because each name is tried.
 * @param read Tests pass their own, to prove what happens when alphaTab changes its message.
 */
export function drumNames(read: (alphatex: string) => Parsed = parse): DrumName[] {
  const names = readDrumNames(read).flatMap((name) => numberOf(name, read));
  if (names.length === 0) throw new Error("alphaTab's drum names could not be read: its message for an unknown name lists none.");
  return names;
}

/** The numbers of MIDI. alphaTab takes no drum number outside them. */
const MIDI_NUMBERS = Array.from({ length: 128 }, (_, number) => number);

let names: ReadonlySet<string> | undefined;
let numbers: ReadonlySet<number> | undefined;

/** The drum names alphaTab lists, in lower case, with those that need quotes and those it then fails on. Read once. */
export function listedDrumNames(): ReadonlySet<string> {
  names ??= new Set(listedNames(parse));
  return names;
}

/** Whether alphaTab lists this drum name and then fails on it. */
export function failsAsDrumName(name: string): boolean {
  return listedDrumNames().has(name.toLowerCase()) && !parse(HEAD + '"' + name + '".1 |').score;
}

/** Up to five names near one that alphaTab does not know, all of them names it can play. */
export function nearestDrumNames(written: string): string[] {
  const near = nearestNames(written.toLowerCase(), [...listedDrumNames()].filter(isPlain));
  return near.filter((name) => !failsAsDrumName(name)).slice(0, MAX_DRUM_SUGGESTIONS);
}

/** Every number that alphaTab reads as a drum. On any other it fails with an exception. Read once. */
export function acceptedDrumNumbers(): ReadonlySet<number> {
  numbers ??= new Set(MIDI_NUMBERS.filter((number) => parse(HEAD + ':1 ' + number + ' |').score));
  return numbers;
}

/** The accepted numbers as a message writes them: "29 to 31, 33 to 87 and 91 to 120". */
export function acceptedDrumRanges(): string {
  const accepted = acceptedDrumNumbers();
  const starts = [...accepted].filter((number) => !accepted.has(number - 1));
  const ends = [...accepted].filter((number) => !accepted.has(number + 1));
  return andList(starts.map((start, index) => start + ' to ' + ends[index]));
}

/** The names by number, the names of one drum together: "35 kickhit, 36 kickhit2, 37 snaresidestick snaresidestick3". */
export function drumList(names: readonly DrumName[]): string {
  const numbers = [...new Set(names.map((drum) => drum.number))].sort((a, b) => a - b);
  return numbers.map((number) => [number, ...names.filter((drum) => drum.number === number).map((drum) => drum.name)].join(' ')).join(', ');
}
