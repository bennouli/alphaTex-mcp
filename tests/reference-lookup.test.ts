import { describe, expect, it } from 'vitest';
import { findTopic, findTopics, searchEntries } from '#dist/engine/reference/lookup.js';
import type { ReferenceEntry } from '#dist/shapes.js';
import { entry, smallIndex } from './support/entries.js';

function kinds(entries: readonly ReferenceEntry[]): string[] {
  return entries.map((found) => found.topic + ' ' + found.kind);
}

/** What a lookup found, in short. */
function found(asked: string): unknown {
  const result = findTopic(smallIndex, asked);
  return result.kind === 'entries' ? { ...result, entries: kinds(result.entries) } : result;
}

describe('looking up a topic', () => {
  it('finds a tag by its name with the backslash, whatever the letter case', () => {
    expect(found('\\track')).toEqual({ kind: 'entries', asked: '\\track', entries: ['\\track structural-tag'] });
    expect(found('\\WORDSANDMUSIC')).toEqual({ kind: 'entries', asked: '\\WORDSANDMUSIC', entries: ['\\wordsAndMusic score-tag'] });
  });

  it('finds every property of a bare name, and a guide of ours by its name', () => {
    expect(found('tu')).toEqual({ kind: 'entries', asked: 'tu', entries: ['tu duration-property', 'tu beat-property'] });
    expect(found('Instrument')).toEqual({ kind: 'entries', asked: 'Instrument', entries: ['instrument tag-property', 'instrument beat-property'] });
    expect(found('Basics')).toEqual({ kind: 'entries', asked: 'Basics', entries: ['basics own'] });
  });

  it('keeps a tag and a property of the same name apart, and names the other one', () => {
    expect(found('\\ac')).toEqual({ kind: 'entries', asked: '\\ac', entries: ['\\ac bar-tag'], also: 'ac' });
    expect(found('ac')).toEqual({ kind: 'entries', asked: 'ac', entries: ['ac note-property'], also: '\\ac' });
    expect(found('TEMPO')).toEqual({ kind: 'entries', asked: 'TEMPO', entries: ['tempo beat-property'], also: '\\tempo' });
  });

  it('ignores spaces around the name', () => {
    expect(found('  \\ac ')).toEqual({ kind: 'entries', asked: '\\ac', entries: ['\\ac bar-tag'], also: 'ac' });
  });

  it('says that a topic is unknown and offers the nearest names: the same name of the other kind first', () => {
    expect(found('track')).toEqual({ kind: 'unknown', asked: 'track', nearest: ['\\track'] });
    expect(found('\\tu')).toEqual({ kind: 'unknown', asked: '\\tu', nearest: ['tu', '\\tuning'] });
    expect(found('\\instrumet')).toEqual({ kind: 'unknown', asked: '\\instrumet', nearest: ['instrument'] });
    expect(found('tempos')).toEqual({ kind: 'unknown', asked: 'tempos', nearest: ['\\tempo', 'tempo'] });
  });

  it('offers nothing for a name that is near to none, and for an empty name', () => {
    expect(found('zzzzzz')).toEqual({ kind: 'unknown', asked: 'zzzzzz', nearest: [] });
    expect(found('\\')).toEqual({ kind: 'unknown', asked: '\\', nearest: [] });
  });

  it('offers five names at most', () => {
    const many = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].map((name) => entry(name, 'beat-property'));
    const result = findTopic(many, 'a');
    expect(result).toEqual({ kind: 'unknown', asked: 'a', nearest: ['a1', 'a2', 'a3', 'a4', 'a5'] });
  });
});

describe('looking up several topics', () => {
  it('answers each in the order asked, the unknown ones too', () => {
    expect(findTopics(smallIndex, ['ac', 'nosuch', '\\track']).map((result) => result.kind + ' ' + result.asked)).toEqual(['entries ac', 'unknown nosuch', 'entries \\track']);
  });

  it('answers a topic that is asked twice once, whatever the letter case and the spaces', () => {
    expect(findTopics(smallIndex, ['\\ac', '\\AC', ' \\ac', 'ac']).map((result) => result.asked)).toEqual(['\\ac', 'ac']);
  });
});

describe('searching the reference', () => {
  it('puts the topic of that very name first, then the names that contain the word, then the descriptions', () => {
    expect(kinds(searchEntries(smallIndex, 'tempo'))).toEqual(['\\tempo bar-tag', 'tempo beat-property', 'percussion own']);
    expect(kinds(searchEntries(smallIndex, 'ac'))).toEqual(['\\ac bar-tag', 'ac note-property', '\\track structural-tag']);
  });

  it('finds a word in the short description and in the body, whatever the letter case', () => {
    expect(kinds(searchEntries(smallIndex, 'PICKUP'))).toEqual(['\\ac bar-tag']);
    expect(kinds(searchEntries(smallIndex, 'louder note'))).toEqual(['ac note-property']);
    expect(kinds(searchEntries(smallIndex, 'SPEED'))).toEqual(['\\tempo bar-tag', 'tempo beat-property']);
  });

  it('finds a tag by its name with the backslash, and nothing for a word that stands nowhere', () => {
    expect(kinds(searchEntries(smallIndex, '\\tu'))).toEqual(['tu duration-property', 'tu beat-property', '\\tuning staff-tag']);
    expect(searchEntries(smallIndex, 'xylophone')).toEqual([]);
  });

  it('puts a word in a short description before the same word in a long text', () => {
    const index = [entry('one', 'own', { summary: 'First', body: 'About a groove.' }), entry('two', 'bar-tag', { summary: 'The Groove' }), entry('grooves', 'beat-property'), entry('three', 'note-property', { body: 'No such word.' })];
    expect(searchEntries(index, 'groove').map((found) => found.topic)).toEqual(['grooves', 'two', 'one']);
  });

  it('keeps the order of the reference within each rank', () => {
    expect(kinds(searchEntries(smallIndex, 'hide'))).toEqual(['hide tag-property', 'hide note-property']);
    expect(kinds(searchEntries(smallIndex, 'about t'))).toEqual(['tu duration-property', 'tu beat-property', 'tempo beat-property']);
  });
});
