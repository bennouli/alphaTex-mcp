/**
 * The text of a validation report as a model reads it: the verdict with the counts and a summary
 * of the score, every listed problem, how many are not listed, and which checks did not run.
 * One pure function of the report. It adds nothing that the report does not hold.
 */
import { counted, shortened } from '../engine/check/words.js';
import { MAX_NAMED_ITEMS } from '../limits.js';
import type { Problem, ScoreSummary, ValidationReport, Where } from '../shapes.js';
import { closingOf } from './closing.js';

/** A message is broken into lines of at most this many characters. */
const WRAP_WIDTH = 90;

function counts(errors: number, warnings: number): string {
  return counted(errors, 'error') + ', ' + counted(warnings, 'warning');
}

/** The first five of a list and how many more there are, so that the line does not grow with the score. */
function firstFew<Item>(items: readonly Item[], shown: (item: Item, index: number) => string, more: (rest: number) => string): string {
  const rest = items.length - MAX_NAMED_ITEMS;
  const first = items.slice(0, MAX_NAMED_ITEMS).map(shown).join(', ');
  return rest > 0 ? first + ' and ' + more(rest) : first;
}

/** " (Guitar, Bass)": the names of tracks in brackets, with a leading space. Empty without a track. */
export function trackNames(names: readonly string[]): string {
  if (names.length === 0) return '';
  const shown = firstFew(
    names,
    (name) => (name === '' ? 'unnamed' : shortened(name)),
    (rest) => rest + ' more',
  );
  return ' (' + shown + ')';
}

/** Every time signature with the bar it starts in. The first one starts in bar 1. */
function signatures(changes: ScoreSummary['timeSignatures']): string[] {
  if (changes.length === 0) return [];
  const shown = firstFew(
    changes,
    ({ fromBar, signature }, index) => (index === 0 ? signature : signature + ' from bar ' + fromBar),
    (rest) => counted(rest, 'more change'),
  );
  return [shown];
}

/** What alphaTab made of the text, so that a model sees whether that is what it meant to write. */
function summaryText(summary: ScoreSummary | null): string {
  if (!summary) return 'No summary: alphaTab could not read the score.';
  const tracks = counted(summary.tracks.length, 'track') + trackNames(summary.tracks);
  return [tracks, counted(summary.bars, 'bar'), ...signatures(summary.timeSignatures)].join(', ') + '.';
}

const whereParts = ['track', 'staff', 'bar', 'voice'] as const;

/** " (track 1, staff 1, bar 2, voice 1)", with the parts that are known. */
function placeOf(where: Where | undefined): string {
  const known = whereParts.flatMap((part) => (where?.[part] === undefined ? [] : [part + ' ' + where[part]]));
  return known.length > 0 ? ' (' + known.join(', ') + ')' : '';
}

/** One line of a message as lines of at most 90 characters, broken between words. A longer word gets a line of its own. */
function wrapped(text: string): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  // A split always gives at least one part.
  let line = words[0] as string;
  for (const word of words.slice(1)) {
    if (line.length + 1 + word.length > WRAP_WIDTH) {
      lines.push(line);
      line = word;
    } else line += ' ' + word;
  }
  return [...lines, line];
}

function block(problem: Problem): string {
  const { position } = problem;
  const at = position ? ' at line ' + position.start.line + ', column ' + position.start.col : '';
  const head = problem.severity + ' ' + problem.id + at + placeOf(problem.where);
  const message = problem.message.split('\n').flatMap(wrapped).map((line) => ('  ' + line).trimEnd());
  const excerpt = problem.excerpt === undefined ? [] : [problem.excerpt];
  const see = problem.see.length > 0 ? ['  see: ' + problem.see.join(', ')] : [];
  return [head, ...message, ...excerpt, ...see].join('\n');
}

function notListed(report: ValidationReport): string[] {
  const errors = report.errorCount - report.errors.length;
  const warnings = report.warningCount - report.warnings.length;
  const hidden = errors + warnings;
  if (hidden === 0) return [];
  return ['... and ' + counted(hidden, 'more problem') + ' (' + counts(errors, warnings) + ') ' + (hidden === 1 ? 'is' : 'are') + ' not listed.'];
}

/** The first line of a report: the verdict, the counts and what the score holds. */
export function verdictLine(report: ValidationReport): string {
  return (report.valid ? 'VALID' : 'INVALID') + ': ' + counts(report.errorCount, report.warningCount) + '. ' + summaryText(report.summary);
}

export function reportText(report: ValidationReport): string {
  const problems = [...report.errors, ...report.warnings].map(block);
  const { coverage, nextStep } = closingOf(report);
  // What to do with a valid score stands on a line of its own.
  const closing = nextStep ? coverage + (report.valid ? '\n' : ' ') + nextStep : coverage;
  return [verdictLine(report), ...problems, ...notListed(report), closing].join('\n\n');
}
