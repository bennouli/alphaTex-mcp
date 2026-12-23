/**
 * The shapes of what the server says about a score. Each is written once as a schema, and its
 * type is taken from that schema. Numbers for tracks, staves, bars and voices count from 1.
 */
import { z } from 'zod';
import { MAX_LISTED_PROBLEMS } from './limits.js';

/** A place in the text as alphaTab counts it: line and col from 1, offset from 0, all in code points. */
export const Position = z.object({ line: z.int().min(1), col: z.int().min(1), offset: z.int().min(0) });
export type Position = z.infer<typeof Position>;

/** The end is exclusive and never lies before the start. Slice with `[...text].slice(start.offset, end.offset)`. */
export const Range = z
  .object({ start: Position, end: Position })
  .refine((range) => range.end.offset >= range.start.offset, 'The end of a range lies before its start.');
export type Range = z.infer<typeof Range>;

/** The ids of our own problems. An id never changes once released. */
export const ownIds = [
  'bar-too-long',
  'bar-too-short',
  'pickup-too-long',
  'pickup-voices-differ',
  'pickup-mid-score',
  'grace-only-voice',
  'tuplet-invalid',
  'no-notes',
  'trailing-silence',
  'ts-conflict',
  'ts-not-applied',
  'fret-negative',
  'fret-above-30',
  'tempo-not-positive',
  'instrument-unknown',
  'instrument-number-out-of-range',
  'capo-negative',
  'repeat-count-below-1',
  'note-swallowed',
  'byte-order-mark',
  'alphatab-exception',
  'mapping-unverified',
  'checker-failure',
] as const;
export const OwnId = z.enum(ownIds);
export type OwnId = z.infer<typeof OwnId>;

/** alphaTab's diagnostic code padded to three digits, such as AT208. */
export const AlphaTabId = z
  .templateLiteral(['AT', z.number()])
  .refine((id) => /^AT\d{3,}$/.test(id), 'An alphaTab id is AT and at least three digits.');
export type AlphaTabId = z.infer<typeof AlphaTabId>;

export const ProblemId = z.union([AlphaTabId, OwnId]);
export type ProblemId = z.infer<typeof ProblemId>;

export const Severity = z.enum(['error', 'warning']);
export type Severity = z.infer<typeof Severity>;

const count = z.int().min(1);

/** Where in the score a problem lies, as far as it is known. */
export const Where = z.object({
  track: count.optional(),
  staff: count.optional(),
  bar: count.optional(),
  voice: count.optional(),
});
export type Where = z.infer<typeof Where>;

function problemOf<Level extends Severity>(severity: Level) {
  const common = {
    id: ProblemId,
    severity: z.literal(severity),
    /** What is wrong and how to fix it. */
    message: z.string().min(1),
    where: Where.optional(),
    /** alphaTab's own message, present exactly when ours replaces it. Cut when it is long. */
    original: z.string().min(1).optional(),
    /** Reference topics worth reading. */
    see: z.array(z.string()),
  };
  return z.union([
    /** A problem with a place in the text shows it: the source line, and under it a line that marks the range with ^. */
    z.strictObject({ ...common, position: Range, excerpt: z.string().min(1) }),
    /** A problem that has no place in the text, or whose place could not be verified. */
    z.strictObject({ ...common, position: z.never().optional(), excerpt: z.never().optional() }),
  ]);
}
export const ErrorProblem = problemOf('error');
export type ErrorProblem = z.infer<typeof ErrorProblem>;
export const WarningProblem = problemOf('warning');
export type WarningProblem = z.infer<typeof WarningProblem>;
/** An error makes a score not valid. A warning does not. alphaTab's hints are warnings. */
export type Problem = ErrorProblem | WarningProblem;

export const ScoreSummary = z.object({
  /** Track names in order. */
  tracks: z.array(z.string()),
  bars: z.int().min(0),
  /** The signatures alphaTab applies. The first entry is bar 1. */
  timeSignatures: z.array(z.object({ fromBar: count, signature: z.string() })),
});
export type ScoreSummary = z.infer<typeof ScoreSummary>;

/** How much of the text a rule that reads the syntax tree has covered. */
export const TextCoverage = z.enum(['whole-text', 'before-first-error', 'not-run']);
export type TextCoverage = z.infer<typeof TextCoverage>;

/** Whether a rule that needs the parsed score has run. */
export const ScoreCoverage = z.enum(['ran', 'not-run']);
export type ScoreCoverage = z.infer<typeof ScoreCoverage>;

/** Bars in a row, both ends included. */
export const BarSpan = z.object({ from: count, to: count });
export type BarSpan = z.infer<typeof BarSpan>;

/** Which groups of rules ran. A score is only known to be valid when every group ran in full. */
export const ChecksRun = z
  .object({
    /** Tuplet values, frets, tempo, capo, repeat count, instrument names and numbers, and music that a tag took as an argument. */
    values: TextCoverage,
    /** Two different time signatures written for one bar. */
    signatureConflicts: TextCoverage,
    /** A written time signature that alphaTab does not apply. */
    signatureApplied: ScoreCoverage,
    /** Bar lengths, pickup bars and grace-only voices. "in-part" when the time signature of some bars is open. */
    barLengths: z.enum([...ScoreCoverage.options, 'in-part']),
    /** The bars whose lengths were not checked, present exactly when the lengths were checked in part. */
    uncheckedBars: z.array(BarSpan).min(1).optional(),
    /** A score without notes, and trailing silence. */
    wholeScore: ScoreCoverage,
  })
  .refine((checks) => (checks.barLengths === 'in-part') === (checks.uncheckedBars !== undefined), 'Lengths checked in part name the bars that were left out.');
export type ChecksRun = z.infer<typeof ChecksRun>;

/** The stages without a score in which no syntax error stopped alphaTab. */
const otherUnparsedStages = ['semantic-error', 'exception', 'not-read'] as const;
export const Stage = z.enum(['parsed', 'syntax-error', ...otherUnparsedStages]);
export type Stage = z.infer<typeof Stage>;

const listed = {
  /** The listed problems: errors, then warnings, each in source order, at most 25 together. */
  errors: z.array(ErrorProblem),
  warnings: z.array(WarningProblem),
  /** Totals, including the problems that are not listed. */
  errorCount: z.int().min(0),
  warningCount: z.int().min(0),
  checks: ChecksRun,
};

interface Listing {
  readonly errors: readonly unknown[];
  readonly warnings: readonly unknown[];
  readonly errorCount: number;
  readonly warningCount: number;
}

function countsHold({ errors, warnings, errorCount, warningCount }: Listing): boolean {
  return (
    errors.length + warnings.length <= MAX_LISTED_PROBLEMS &&
    errors.length <= errorCount &&
    warnings.length <= warningCount
  );
}
const countsMessage = `A report lists at most ${MAX_LISTED_PROBLEMS} problems and never more than it counts.`;

const unparsed = { ...listed, valid: z.literal(false), summary: z.null() };
const noSyntaxError = { firstSyntaxError: z.never().optional() };

/**
 * What the checker found. Without a parsed score a report is never valid and has no summary.
 * After a syntax error it names the place of the first one: the rules that read the text cover only what stands before it.
 */
export const ValidationReport = z.discriminatedUnion('stage', [
  z
    .object({ ...listed, ...noSyntaxError, stage: z.literal('parsed'), valid: z.boolean(), summary: ScoreSummary })
    .refine(countsHold, countsMessage)
    .refine((report) => report.valid === (report.errorCount === 0), 'A score is valid exactly when it has no error.'),
  z.object({ ...unparsed, stage: z.literal('syntax-error'), firstSyntaxError: Position }).refine(countsHold, countsMessage),
  z.object({ ...unparsed, ...noSyntaxError, stage: z.enum(otherUnparsedStages) }).refine(countsHold, countsMessage),
]);
export type ValidationReport = z.infer<typeof ValidationReport>;

/** The sentences that close a report. The text ends with them, and the structured content holds them as they are. */
export const Closing = z.object({
  /** Which checks did not run in full, and why. */
  coverage: z.string().min(1),
  /** What to do now. Absent when a score has no error and was not checked in full. */
  nextStep: z.string().min(1).optional(),
});
export type Closing = z.infer<typeof Closing>;

/**
 * The same report with its closing sentences as one object schema, because the output schema of an
 * MCP tool has an object at its root. It leaves out what only the three variants above can say:
 * which fields go with which stage.
 */
export const ValidationReportOutput = z.object({
  ...listed,
  stage: Stage,
  valid: z.boolean(),
  summary: ScoreSummary.nullable(),
  firstSyntaxError: Position.optional(),
  ...Closing.shape,
});
export type ParsedReport = Extract<ValidationReport, { stage: 'parsed' }>;
export type UnparsedReport = Exclude<ValidationReport, ParsedReport>;

/** The guides of our own, in the order they are listed and served. Each is a file in content/. */
export const guideTopics = ['basics', 'durations', 'percussion', 'instruments', 'examples'] as const;

/** What a reference entry describes. A tag property is a property that only one tag takes, such as the instrument of \track. */
export type EntryKind =
  | 'structural-tag'
  | 'score-tag'
  | 'staff-tag'
  | 'bar-tag'
  | 'duration-property'
  | 'beat-property'
  | 'note-property'
  | 'tag-property'
  | 'own';

/** What the checker says about an example of alphaTab's reference data. An example that alphaTab itself rejects has no status and is never served. */
export type ExampleStatus =
  /** Valid by the full rules. */
  | { readonly kind: 'complete'; readonly warnings: readonly ProblemId[] }
  /** alphaTab reads it, but it is not a complete score: our own rules object. */
  | { readonly kind: 'snippet'; readonly errors: readonly ProblemId[]; readonly warnings: readonly ProblemId[] };

/** An example of alphaTab's reference data, word for word. */
export interface Example {
  readonly alphatex: string;
  readonly status: ExampleStatus;
}

/** One topic of the reference: a tag, a property, or a guide of our own. */
export interface ReferenceEntry {
  /** As written in alphaTex: "\ts" for a tag, "tu" for a property, "basics" for a guide of ours. */
  readonly topic: string;
  readonly kind: EntryKind;
  /** For a tag property: the tag it belongs to, such as "\track". */
  readonly parent?: string;
  /** alphaTab's short description, unchanged. For a guide: what it covers. */
  readonly summary: string;
  /** One line each, built from alphaTab's data, optional parameters marked with "?". */
  readonly signatures: readonly string[];
  /** alphaTab's long description, remarks and parameters. For a guide: our text. */
  readonly body: string;
  /** alphaTab's deprecation note. */
  readonly deprecated?: string;
  /** The guide of ours that says more, where alphaTab's own entry falls short. */
  readonly guide?: string;
  readonly examples: readonly Example[];
}

/** What a caller wants from the reference. */
export type ReferenceQuery =
  /** The basics and the topic list. */
  | { readonly kind: 'overview' }
  | { readonly kind: 'topics'; readonly topics: readonly [string, ...string[]]; readonly search: string | null }
  | { readonly kind: 'search'; readonly search: string }
  | { readonly kind: 'resource'; readonly which: 'basics' | 'full' };

/** How much one result of alphatex_render may hold. It depends on the client. */
export interface ImageBudget {
  readonly maxImages: number;
  /** Over all images of the result together. */
  readonly maxBase64Chars: number;
}

/** One image of a result: whole systems, cut nowhere. */
export interface PngImage {
  readonly base64: string;
  readonly width: number;
  readonly height: number;
  /** The bars it shows, counted from 1. */
  readonly firstBar: number;
  readonly lastBar: number;
}

/** Something about a result that the reader of its images should know. */
export type RenderNote =
  /** An image is higher than `MAX_IMAGE_HEIGHT`, because one system alone does not fit into that height. */
  | { readonly kind: 'tall-system'; readonly image: number; readonly height: number }
  /** The header and the first system alone exceed the budget. They are returned all the same. */
  | { readonly kind: 'over-budget'; readonly base64Chars: number; readonly maxBase64Chars: number }
  /** Characters of the score's text that no loaded font can draw: the first of them, and how many there are. */
  | { readonly kind: 'missing-glyphs'; readonly characters: readonly string[]; readonly count: number };

/** How to ask for the bars that a result left out. */
export interface Continuation {
  readonly startBar: number;
  /** Null when the caller asked for the bars to the end. */
  readonly barCount: number | null;
}

/** What alphatex_render made of a score. */
export type RenderResult =
  | {
      readonly kind: 'rendered';
      /** The first image holds the header and the first system of this render, and with them alphaTab's credit. */
      readonly images: readonly [PngImage, ...PngImage[]];
      /** The tracks shown, counted from 1, in the order of the score. */
      readonly tracks: readonly number[];
      /** The bars shown. */
      readonly firstBar: number;
      readonly lastBar: number;
      readonly totalBars: number;
      /** Null when no bar that was asked for is left out. */
      readonly continuation: Continuation | null;
      readonly notes: readonly RenderNote[];
      readonly report: ParsedReport;
    }
  /** alphaTab could not parse the text, so there is no image. */
  | { readonly kind: 'not-parsed'; readonly report: UnparsedReport };

/** A limit on the raw text that was exceeded. It is a tool error, not a problem of the score. */
export interface LimitFailure {
  readonly code: 'input-too-long' | 'too-many-beats' | 'too-many-bar-cells';
  readonly limit: number;
  readonly measured: number;
}

/** A request that the engine read and could not answer. */
export interface RequestFailure {
  /** invalid-arguments: a track or bar number outside the score. render-failed: no image could be produced. */
  readonly code: 'invalid-arguments' | 'render-failed';
  readonly message: string;
}

/** A request that the engine did not answer at all. The server has replaced that engine. */
export type EngineFailure = { readonly code: 'timed-out'; readonly limitMs: number } | { readonly code: 'engine-exited' };

/** Every tool error a model can see. An invalid score is not one of them: that is a normal report. */
export type ToolFailure = RequestFailure | LimitFailure | EngineFailure;
