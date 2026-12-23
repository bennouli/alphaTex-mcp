import type * as alphaTab from '@coderline/alphatab';
import { expect } from 'vitest';
import { ownEntries } from '#dist/engine/reference/own.js';
import { parse } from '#dist/engine/parse.js';
import type { ReferenceEntry } from '#dist/shapes.js';
import { all, checked } from './checked.js';

type Score = alphaTab.model.Score;
type Beat = alphaTab.model.Beat;
type Note = alphaTab.model.Note;

const guides: readonly ReferenceEntry[] = ownEntries();

/** The text of a guide as it is served, with the lists from alphaTab filled in. */
export function guideText(topic: string): string {
  const entry = guides.find((guide) => guide.topic === topic);
  if (!entry) throw new Error('There is no guide ' + topic + '.');
  return entry.body;
}

const FENCE = '```';
const fenced = new RegExp(FENCE + '(?<language>[a-z]*)\\n(?<text>[^]*?)' + FENCE, 'g');

/** Every fenced block of a text, with the language its fence names. */
export function blocksOf(text: string): { language: string; text: string }[] {
  return [...text.matchAll(fenced)].map((match) => ({ language: match.groups?.['language'] || '', text: match.groups?.['text'] || '' }));
}

/** Every example of a guide: the alphaTex in its fenced blocks. */
export function examplesOf(text: string): string[] {
  return blocksOf(text).map((block) => block.text);
}

/** The mistakes a guide lists: the wrong form and the right one. */
export function pairsOf(text: string): { wrong: string; right: string }[] {
  return [...text.matchAll(/Wrong: `(?<wrong>[^`]+)` Right: `(?<right>[^`]+)`/g)].map((match) => ({ wrong: match.groups?.['wrong'] || '', right: match.groups?.['right'] || '' }));
}

/** Every piece of inline code of a guide, outside its examples. */
export function spansOf(text: string): string[] {
  return [...text.replaceAll(fenced, '').matchAll(/`(?<span>[^`]+)`/g)].map((match) => match.groups?.['span'] || '');
}

/** Every tag of a text with arguments outside parentheses, as it is written: a note after them can be lost. */
export function bareArguments(alphatex: string): string[] {
  const tags = (parse(alphatex).tree?.bars || []).flatMap((bar) => bar.metaData);
  return tags.flatMap(({ tag, arguments: list }) => {
    if (!list || list.openParenthesis || list.arguments.length === 0) return [];
    const last = list.arguments.at(-1)?.end?.offset || 0;
    // alphaTab gives the end of a string one short.
    return [alphatex.slice(tag.start?.offset, last) + (alphatex.charAt(last) === '"' ? '"' : '')];
  });
}

/** The score alphaTab makes of a text. Fails when it makes none. */
export function scoreOf(alphatex: string): Score {
  const { score } = parse(alphatex);
  if (!score) throw new Error('alphaTab made no score of ' + JSON.stringify(alphatex));
  return score;
}

export function staffOf(score: Score, track = 0, staff = 0): alphaTab.model.Staff {
  const found = score.tracks[track]?.staves[staff];
  if (!found) throw new Error('The score has no staff ' + (staff + 1) + ' in track ' + (track + 1) + '.');
  return found;
}

/** The beats of one voice of a staff, through all bars. */
export function beatsOf(score: Score, track = 0, staff = 0, voice = 0): Beat[] {
  return staffOf(score, track, staff).bars.flatMap((bar) => bar.voices[voice]?.beats || []);
}

export function notesOf(score: Score, track = 0, staff = 0, voice = 0): Note[] {
  return beatsOf(score, track, staff, voice).flatMap((beat) => beat.notes);
}

/** The sounding pitches as MIDI numbers: 60 is middle C. */
export function pitchesOf(score: Score, track = 0, staff = 0): number[] {
  return notesOf(score, track, staff).map((note) => note.realValue);
}

/** The drum numbers of the percussion notes. */
export function drumsOf(score: Score, track = 0): (number | undefined)[] {
  const articulations = score.tracks[track]?.percussionArticulations || [];
  return notesOf(score, track).map((note) => articulations[note.percussionArticulation]?.id);
}

/** The time signature of every bar, as "3/4". */
export function signaturesOf(score: Score): string[] {
  return score.masterBars.map((bar) => bar.timeSignatureNumerator + '/' + bar.timeSignatureDenominator);
}

/**
 * One statement of a guide with its proof.
 * To add a statement to a guide, add a claim for it: the test of the inline code fails otherwise.
 */
export interface Claim {
  /** Words of the guide, exactly as they stand there. */
  readonly says: string;
  /** Scores that are valid and raise no warning. */
  readonly valid?: readonly string[];
  /** A text, the id of a problem it raises, and words that the message of that problem holds. */
  readonly problems?: readonly (readonly [alphatex: string, id: string, words?: string])[];
  /** A text, what to read from the score alphaTab makes of it, and what that is. */
  readonly facts?: readonly (readonly [alphatex: string, read: (score: Score) => unknown, expected: unknown])[];
}

/** Every text a claim runs through alphaTab. */
export function textsOf(claim: Claim): string[] {
  return [...(claim.valid || []), ...(claim.problems || []).map(([alphatex]) => alphatex), ...(claim.facts || []).map(([alphatex]) => alphatex)];
}

/** Fails unless the score is valid and raises no warning. */
export function expectClean(alphatex: string): void {
  const report = checked(alphatex);
  const listing = all(report).map((problem) => problem.severity + ' ' + problem.id + ': ' + problem.message);
  expect({ valid: report.valid, problems: listing }, alphatex).toEqual({ valid: true, problems: [] });
}

function expectProblem(alphatex: string, id: string, words = ''): void {
  const report = checked(alphatex);
  const found = all(report).filter((problem) => problem.id === id && problem.message.includes(words));
  const listing = all(report).map((problem) => problem.id + ': ' + problem.message);
  expect(found.length, [JSON.stringify(alphatex) + ' should raise ' + id + ' with the words "' + words + '". It raises:', ...listing].join('\n')).toBeGreaterThan(0);
}

/** Proves one claim: its words stand in the guide, and alphaTab behaves as they say. */
export function prove(guide: string, claim: Claim): void {
  expect(guide, 'the guide no longer says this').toContain(claim.says);
  for (const alphatex of claim.valid || []) expectClean(alphatex);
  for (const [alphatex, id, words] of claim.problems || []) expectProblem(alphatex, id, words);
  for (const [alphatex, read, expected] of claim.facts || []) expect(read(scoreOf(alphatex)), alphatex).toEqual(expected);
}

const spaces = (text: string) => text.replaceAll(/\s+/g, ' ');

/**
 * The inline code of a guide that no proof has run: not part of an example, of a mistake, or of a
 * text of a claim, and not one of the words that are no alphaTex.
 */
export function unprovenSpans(guide: string, claims: readonly Claim[], words: readonly string[]): string[] {
  const ran = [...examplesOf(guide), ...pairsOf(guide).flatMap((pair) => [pair.wrong, pair.right]), ...claims.flatMap(textsOf)].map(spaces);
  return [...new Set(spansOf(guide))].filter((span) => !words.includes(span) && !ran.some((text) => text.includes(spaces(span))));
}
