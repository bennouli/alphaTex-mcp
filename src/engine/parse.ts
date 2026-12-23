/** The one place that runs alphaTab's importer. Everything the checker knows about a text comes from here. */
import * as alphaTab from '@coderline/alphatab';
import type { Position } from '../shapes.js';

// alphaTab writes the errors of a rejected score to the console as well. They are in the diagnostics already.
alphaTab.Logger.logLevel = alphaTab.LogLevel.None;

/** Which pass of alphaTab reported a diagnostic. An error of the lexer or the parser is a syntax error. */
export type DiagnosticSource = 'lexer' | 'parser' | 'semantic';

/** One diagnostic of alphaTab. */
export interface Diagnostic {
  readonly source: DiagnosticSource;
  readonly code: number;
  /** 0 is a hint, 1 a warning, 2 an error. */
  readonly severity: number;
  readonly message: string;
  readonly start: Position | undefined;
  readonly end: Position | undefined;
}

/** What alphaTab made of a text. */
export interface Parsed {
  /** The text itself. Every position of a diagnostic or a node points into it. */
  readonly text: string;
  /** Null when alphaTab rejected the text. */
  readonly score: alphaTab.model.Score | null;
  /** The syntax tree. It exists after errors too. */
  readonly tree: alphaTab.importer.alphaTex.AlphaTexScoreNode | undefined;
  /** What readScore threw, when it threw. */
  readonly thrown: unknown;
  readonly diagnostics: readonly Diagnostic[];
}

/** Always with default settings: another notation mode changes the beats. */
export function parse(alphatex: string): Parsed {
  const importer = new alphaTab.importer.AlphaTexImporter();
  importer.initFromString(alphatex, new alphaTab.Settings());
  let score: alphaTab.model.Score | null = null;
  let thrown: unknown;
  try {
    score = importer.readScore();
  } catch (error) {
    // readScore throws on every error. What went wrong is in the diagnostics, except when there are none.
    thrown = error;
  }
  const passes = [
    ['lexer', importer.lexerDiagnostics],
    ['parser', importer.parserDiagnostics],
    ['semantic', importer.semanticDiagnostics],
  ] as const;
  const diagnostics = passes.flatMap(([source, found]) =>
    found.items.map(({ code, severity, message, start, end }) => ({ source, code, severity, message, start, end })),
  );
  return { text: alphatex, score, tree: importer.scoreNode, thrown, diagnostics };
}
