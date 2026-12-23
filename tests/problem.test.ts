import { describe, expect, it } from 'vitest';
import { problem, rules } from '#dist/engine/check/problem.js';
import { ownIds } from '#dist/shapes.js';

const range = { start: { line: 1, col: 1, offset: 0 }, end: { line: 1, col: 4, offset: 3 } };

describe('the table of our own problems', () => {
  it('has the severity that the specification gives every id', () => {
    const warnings = Object.entries(rules).filter(([, rule]) => rule.severity === 'warning').map(([id]) => id);
    expect(warnings.sort()).toEqual(['fret-above-30', 'instrument-unknown', 'pickup-mid-score', 'trailing-silence']);
    expect(Object.keys(rules).sort()).toEqual([...ownIds].sort());
  });

  it('names the reference topics of the specification', () => {
    expect(Object.fromEntries(Object.entries(rules).map(([id, rule]) => [id, rule.see]))).toEqual({
      'bar-too-long': ['durations'],
      'bar-too-short': ['durations'],
      'pickup-too-long': ['\\ac'],
      'pickup-voices-differ': ['\\ac'],
      'pickup-mid-score': ['\\ac'],
      'grace-only-voice': ['gr'],
      'tuplet-invalid': ['tu'],
      'no-notes': ['basics'],
      'trailing-silence': [],
      'ts-conflict': ['\\ts'],
      'ts-not-applied': ['\\ts'],
      'fret-negative': ['basics'],
      'fret-above-30': [],
      'tempo-not-positive': ['\\tempo'],
      'instrument-unknown': ['instruments'],
      'instrument-number-out-of-range': ['instruments'],
      'capo-negative': ['\\capo'],
      'repeat-count-below-1': ['\\rc'],
      'note-swallowed': ['basics'],
      'byte-order-mark': [],
      'alphatab-exception': ['basics'],
      'mapping-unverified': [],
      'checker-failure': [],
    });
  });
});

describe('problem', () => {
  it('takes severity and topics from the table and leaves out what is not known', () => {
    expect(problem('no-notes', 'Nothing to play.')).toEqual({ id: 'no-notes', severity: 'error', message: 'Nothing to play.', see: ['basics'] });
    expect(Object.keys(problem('no-notes', 'Nothing to play.', { position: undefined }))).toEqual(['id', 'severity', 'message', 'see']);
    expect(problem('fret-above-30', 'High.').severity).toBe('warning');
  });

  it('carries the place it is given, and the topics of the case when it names some', () => {
    expect(problem('bar-too-short', 'Short.', { where: { bar: 2 }, position: range, see: ['\\ac'] })).toEqual({
      id: 'bar-too-short',
      severity: 'error',
      message: 'Short.',
      where: { bar: 2 },
      position: range,
      see: ['\\ac'],
    });
  });

  it('gives every problem its own list of topics', () => {
    const one = problem('no-notes', 'Nothing to play.');
    one.see.push('changed');
    expect(problem('no-notes', 'Nothing to play.').see).toEqual(['basics']);
  });
});
