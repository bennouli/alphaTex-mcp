import { describe, expect, it } from 'vitest';
import { collectInstrumentNames, instrumentNames, nearestInstruments, normaliseInstrument } from '#dist/engine/check/instruments.js';
import { editDistance } from '#dist/engine/nearest.js';
import { parseWithOracle } from './support/oracle.js';

describe('the table of instrument names', () => {
  it("has alphaTab's 128 names, and every one resolves to its own program", () => {
    const names = [...instrumentNames()];
    expect(names).toHaveLength(128);
    names.forEach((name, program) => {
      const { score } = parseWithOracle(`\\track "T" { instrument "${name}" }\nC4.1 |`);
      expect(score?.tracks[0]?.playbackInfo.program, name).toBe(program);
    });
  });

  it('holds the names as alphaTab compares them: lower case, without spaces', () => {
    const names = instrumentNames();
    expect(names.has('acousticgrandpiano')).toBe(true);
    expect(names.has('distortionguitar')).toBe(true);
    expect([...names].filter((name) => name !== normaliseInstrument(name))).toEqual([]);
  });

  it('is built once', () => {
    expect(instrumentNames()).toBe(instrumentNames());
  });

  it('refuses a table that is not 128 different names, instead of guessing', () => {
    expect(collectInstrumentNames((program) => `name${program}`).size).toBe(128);
    expect(() => collectInstrumentNames(() => 'same')).toThrow('128');
    expect(() => collectInstrumentNames((program) => (program === 5 ? undefined : `name${program}`))).toThrow('128');
    // A program that the exporter writes as a number has no name.
    expect(() => collectInstrumentNames((program) => (program === 127 ? '127' : `name${program}`))).toThrow('128');
    expect(() => collectInstrumentNames((program) => (program === 0 ? '0' : `name${program}`))).toThrow('128');
  });
});

describe('normaliseInstrument', () => {
  it('lower-cases and removes U+0020 spaces, nothing else', () => {
    expect(normaliseInstrument(' Distortion  Guitar ')).toBe('distortionguitar');
    expect(normaliseInstrument('Distortion-Guitar')).toBe('distortion-guitar');
    expect(normaliseInstrument('distortion\tguitar')).toBe('distortion\tguitar');
  });
});

describe('editDistance', () => {
  it.each([
    ['', '', 0],
    ['abc', 'abc', 0],
    ['', 'abc', 3],
    ['abc', '', 3],
    ['violn', 'violin', 1],
    ['violin', 'violn', 1],
    ['violn', 'viola', 1],
    ['kitten', 'sitting', 3],
    ['flaw', 'lawn', 2],
    ['abc', 'xyz', 3],
    ['ab', 'ba', 2],
    ['abcdef', 'azced', 3],
  ])('%j to %j is %i', (from, to, distance) => {
    expect(editDistance(from, to)).toBe(distance);
  });
});

describe('nearestInstruments', () => {
  const nearest = (written: string) => nearestInstruments(written, instrumentNames());

  it('finds the name behind a typing error', () => {
    expect(nearest('violn')).toEqual(['viola', 'violin']);
    expect(nearest('Xylophon')).toEqual(['xylophone']);
    expect(nearest('Acoustic Grand Pian')).toEqual(['acousticgrandpiano']);
  });

  it('lists names that contain the written word before names that are merely close', () => {
    expect(nearest('cello')).toEqual(['cello']);
    expect(nearest('piano')).toEqual(['electricpiano1', 'electricpiano2', 'honkytonkpiano', 'acousticgrandpiano', 'electricgrandpiano']);
    expect(nearest('electric guitar').slice(0, 2)).toEqual(['electricguitarjazz', 'electricguitarclean']);
    expect(nearest('violins')).toEqual(['violin']);
  });

  it('never offers more than five names', () => {
    expect(nearest('guitar')).toHaveLength(5);
    expect(nearest('a')).toHaveLength(5);
  });

  it('puts percussion first for a name that speaks of drums', () => {
    expect(nearest('drums')).toEqual(['percussion', 'steeldrums']);
    expect(nearest('synth drums')).toEqual(['percussion', 'synthdrum']);
    expect(nearestInstruments('drum', ['drum1', 'drum2', 'drum3', 'drum4', 'drum5', 'drum6'])).toEqual(['percussion', 'drum1', 'drum2', 'drum3', 'drum4']);
    expect(nearest('Drum Kit')).toEqual(['percussion']);
  });

  it('offers nothing for a name that is close to none, and nothing for an empty name', () => {
    expect(nearest('qqqqqqqq')).toEqual([]);
    expect(nearest('kazoo')).toEqual([]);
    expect(nearest('')).toEqual([]);
  });

  it('allows one typing error per three full letters', () => {
    expect(nearestInstruments('abcdxy', ['abcdef'])).toEqual(['abcdef']);
    expect(nearestInstruments('abcxyz', ['abcdef'])).toEqual([]);
    expect(nearestInstruments('abcdefgh', ['abcdefxy'])).toEqual(['abcdefxy']);
    expect(nearestInstruments('abcdefgh', ['abcdexyz'])).toEqual([]);
    expect(nearestInstruments('ab', ['ax'])).toEqual([]);
    expect(nearestInstruments('abc', ['abx'])).toEqual(['abx']);
  });

  it('orders by: contains the written name, then fewest typing errors, then shortest, then alphabet', () => {
    expect(nearestInstruments('abcd', ['abcx', 'xabcdx', 'abcdxxx', 'abcy', 'abc', 'abcdzz', 'abcdyy'])).toEqual(['abc', 'abcdyy', 'abcdzz', 'xabcdx', 'abcdxxx']);
    expect(nearestInstruments('abcdef', ['abcdxy', 'abcdex', 'abcdeg'])).toEqual(['abcdeg', 'abcdex', 'abcdxy']);
  });

  it('counts a name inside the written word, or around it, as as far away as the letters that are left over', () => {
    expect(nearestInstruments('abcdef', ['abc', 'abcde'])).toEqual(['abcde', 'abc']);
    expect(nearestInstruments('abc', ['xxabcxx', 'abcx'])).toEqual(['abcx', 'xxabcxx']);
  });

  it('finds a name that is exactly as many letters shorter as typing errors are allowed', () => {
    expect(nearestInstruments('abcdef', ['acdf'])).toEqual(['acdf']);
    expect(nearestInstruments('abcdef', ['acd'])).toEqual([]);
  });

  it('does not compare letter by letter with a written name far too long to be near any known one', () => {
    const started = performance.now();
    expect(nearestInstruments('a'.repeat(99_900), instrumentNames())).toEqual([]);
    expect(nearestInstruments('violin' + 'x'.repeat(50_000), instrumentNames())).toEqual(['violin']);
    // Without the cut on the difference in length these two take several seconds. The bound is wide, for a busy machine.
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it('each of these four decides only when the ones before it are equal, whatever the order of the alphabet says', () => {
    // Contains beats shorter: both are one typing error away.
    expect(nearestInstruments('flute', ['flutz', 'fluteq'])).toEqual(['fluteq', 'flutz']);
    // Fewer typing errors beats the alphabet: both are as long as each other.
    expect(nearestInstruments('abcdef', ['abcdaa', 'abcdez'])).toEqual(['abcdez', 'abcdaa']);
    // Shorter beats the alphabet: both are one typing error away.
    expect(nearestInstruments('flute', ['flaute', 'flutz'])).toEqual(['flutz', 'flaute']);
    // The alphabet decides last, whichever name is known first.
    expect(nearestInstruments('flute', ['flutb', 'fluta'])).toEqual(['fluta', 'flutb']);
    expect(nearestInstruments('flute', ['fluta', 'flutb'])).toEqual(['fluta', 'flutb']);
  });
});
