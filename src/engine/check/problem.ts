/** Our own problems: one table of ids with their severity and reference topics, and one way to make them. */
import type { OwnId, ProblemId, Range, Severity, Where } from '../../shapes.js';

/**
 * What a rule or alphaTab found, before the report lists it. A listed finding is a problem: it
 * has its final wording and, with a position, its excerpt.
 */
export interface Finding<Level extends Severity = Severity> {
  readonly id: ProblemId;
  readonly severity: Level;
  readonly message: string;
  readonly where?: Where;
  /** alphaTab's own message, once ours has replaced it. */
  readonly original?: string;
  readonly position?: Range;
  readonly see: string[];
}

interface Rule {
  readonly severity: Severity;
  /** Reference topics worth reading for this problem. */
  readonly see: readonly string[];
}

const error = (...see: string[]): Rule => ({ severity: 'error', see });
const warning = (...see: string[]): Rule => ({ severity: 'warning', see });

/** Spec section 4. An id never changes once released. */
export const rules: Readonly<Record<OwnId, Rule>> = {
  'bar-too-long': error('durations'),
  'bar-too-short': error('durations'),
  'pickup-too-long': error('\\ac'),
  'pickup-voices-differ': error('\\ac'),
  'pickup-mid-score': warning('\\ac'),
  'grace-only-voice': error('gr'),
  'tuplet-invalid': error('tu'),
  'no-notes': error('basics'),
  'trailing-silence': warning(),
  'ts-conflict': error('\\ts'),
  'ts-not-applied': error('\\ts'),
  'fret-negative': error('basics'),
  'fret-above-30': warning(),
  'tempo-not-positive': error('\\tempo'),
  'instrument-unknown': warning('instruments'),
  'instrument-number-out-of-range': error('instruments'),
  'capo-negative': error('\\capo'),
  'repeat-count-below-1': error('\\rc'),
  'note-swallowed': error('basics'),
  'byte-order-mark': error(),
  'alphatab-exception': error('basics'),
  'mapping-unverified': error(),
  'checker-failure': error(),
};

/** Where a problem lies, as far as it is known. */
export interface Place {
  readonly where?: Where;
  readonly position?: Range | undefined;
  /** Topics that fit this case better than the rule's own. */
  readonly see?: readonly string[];
}

/** A finding of our own rules. Its severity comes from the table, and so do its topics unless the place names others. */
export function problem(id: OwnId, message: string, place: Place = {}): Finding {
  const rule = rules[id];
  return {
    id,
    severity: rule.severity,
    message,
    ...(place.where && { where: place.where }),
    ...(place.position && { position: place.position }),
    see: [...(place.see || rule.see)],
  };
}
