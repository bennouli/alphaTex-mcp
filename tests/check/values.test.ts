import { documentation } from '@coderline/alphatab-language-server';
import { describe, expect, it } from 'vitest';
import { instrumentNames, normaliseInstrument } from '#dist/engine/check/instruments.js';
import { checked, expectCheck, find, only, textAt } from '../support/checked.js';
import { parseWithOracle } from '../support/oracle.js';

describe('rule 9: a tuplet with a zero or negative value', () => {
  it.each(['3.3.4{tu (0 4)} |', '3.3.4{tu (3 0)} |', '3.3.4{tu (-3 2)} |', '3.3.4{tu (3 -2)} |', ':4 {tu (0 2)} 3.3 3.3 |', ':4 {tu (3 0)} 3.3 |', '3.3{tu (0 2)}.4 |', '3.3.4{tu 0 4} |'])(
    'is an error: %s',
    (alphatex) => {
      const problem = only(expectCheck(alphatex, { errors: ['tuplet-invalid'] }), 'tuplet-invalid');
      expect(textAt(alphatex, problem)).toMatch(/^tu \(?-?\d+ -?\d+\)?$/);
    },
  );

  it('names the values written and what they must be', () => {
    expect(only(checked('3.3.4{tu (-3 2)} |'), 'tuplet-invalid')).toEqual({
      id: 'tuplet-invalid',
      severity: 'error',
      message: 'The tuplet {tu (-3 2)} has a value of zero or less. Both values must be greater than zero, such as {tu (3 2)} for a triplet.',
      position: { start: { line: 1, col: 7, offset: 6 }, end: { line: 1, col: 16, offset: 15 } },
      excerpt: '  1 | 3.3.4{tu (-3 2)} |\n    |       ^^^^^^^^^',
      see: ['tu'],
    });
    expect(only(checked('3.3.4{tu (3 0)} |'), 'tuplet-invalid').message).toContain('{tu (3 0)}');
  });

  it('the one-value form is an alphaTab error already', () => {
    expectCheck('3.3.4{tu 0} |', { atErrors: ['AT209'], stage: 'semantic-error' });
    expectCheck(':8 {tu -3} 3.3 |', { atErrors: ['AT209'], stage: 'semantic-error' });
  });

  it('leaves alone a tuplet with three values, a word or a single value in parentheses', () => {
    expectCheck('3.3.4{tu (3 2)}*6 |');
    expect(find(checked('3.3.4{tu (3)}*3 3.3.2 |'), 'tuplet-invalid')).toEqual([]);
    expect(find(checked('3.3.4{tu (x 0)} |'), 'tuplet-invalid')).toEqual([]);
    expect(find(checked('3.3.4{tu (0 x)} |'), 'tuplet-invalid')).toEqual([]);
  });
});

describe('rule 16: frets', () => {
  it('-5.3 is read as fret -5 and is an error, with the position of the note', () => {
    const alphatex = ':4 3.3 -5.3 3.3 3.3 |';
    const problem = only(expectCheck(alphatex, { errors: ['fret-negative'] }), 'fret-negative');
    expect(problem).toEqual({
      id: 'fret-negative',
      severity: 'error',
      message: 'Negative fret -5 on string 3. A leading "-" is read as part of the number, not as a tie: write a fret of zero or more, or "-.3" for a tied note.',
      position: { start: { line: 1, col: 8, offset: 7 }, end: { line: 1, col: 12, offset: 11 } },
      excerpt: '  1 | :4 3.3 -5.3 3.3 3.3 |\n    |        ^^^^',
      see: ['basics'],
    });
    expect(textAt(alphatex, problem)).toBe('-5.3');
  });

  it('inside a chord, and fret -1 as the nearest wrong value', () => {
    expectCheck('(3.3 -2.4).1 |', { errors: ['fret-negative'] });
    expectCheck('-1.3.1 |', { errors: ['fret-negative'] });
    expectCheck('0.3.1 |');
  });

  it('a tie "-.3" and a dead note "x.3" are not negative frets', () => {
    expectCheck('3.3.2 -.3.4 x.3.4 |');
  });

  it('rule 18: a fret above 30 is a warning, fret 30 is not', () => {
    const report = expectCheck(':4 30.3 31.3 99.2 3.3 |', { warnings: ['fret-above-30', 'fret-above-30'] });
    expect(report.warnings).toEqual([
      {
        id: 'fret-above-30',
        severity: 'warning',
        message: 'Fret 31 on string 3 is above 30. Few instruments have such a fret: check the number.',
        position: { start: { line: 1, col: 9, offset: 8 }, end: { line: 1, col: 13, offset: 12 } },
        excerpt: '  1 | :4 30.3 31.3 99.2 3.3 |\n    |         ^^^^',
        see: [],
      },
      {
        id: 'fret-above-30',
        severity: 'warning',
        message: 'Fret 99 on string 2 is above 30. Few instruments have such a fret: check the number.',
        position: { start: { line: 1, col: 14, offset: 13 }, end: { line: 1, col: 18, offset: 17 } },
        excerpt: '  1 | :4 30.3 31.3 99.2 3.3 |\n    |              ^^^^',
        see: [],
      },
    ]);
  });

  it('percussion numbers and pitched notes are not frets', () => {
    expectCheck('\\track "D" {instrument percussion}\n:4 36 38 42 49 |');
    expectCheck('\\tuning piano\n:4 C4 D4 E4 F4 |');
  });
});

describe('rule 16: tempo', () => {
  it.each([
    '\\tempo 0 3.3.4*4 |',
    '\\tempo -5 3.3.4*4 |',
    '\\tempo (0) 3.3.4*4 |',
    '\\tempo 120 3.3.4*4 | \\tempo 0 3.3.4*4 |',
    '3.3.4*4 | \\tempo (-30 "x" 0.5) 3.3.4*4 |',
    '3.3.4{tempo 0} 3.3.4*3 |',
    '3.3.4*4 | 3.3.4{tempo -20} 3.3.4*3 |',
    '3.3.4{tempo (0 "stop")} 3.3.4*3 |',
    '3.3{tempo 0}.4 3.3.4*3 |',
    '\\track "A" \\tempo 100 3.3.4*4 | \\track "B" \\tempo 0 3.3.4*4 |',
  ])('zero or less is an error, with the position of the number: %s', (alphatex) => {
    const problem = only(expectCheck(alphatex, { errors: ['tempo-not-positive'] }), 'tempo-not-positive');
    expect(textAt(alphatex, problem)).toMatch(/^(0|-\d+)$/);
  });

  it('names the value, the place it is written in and what it must be', () => {
    expect(only(checked('\\tempo -5 3.3.4*4 |'), 'tempo-not-positive')).toEqual({
      id: 'tempo-not-positive',
      severity: 'error',
      message: 'The tempo -5 in \\tempo is not above zero. Write a tempo above zero, such as 120.',
      position: { start: { line: 1, col: 8, offset: 7 }, end: { line: 1, col: 10, offset: 9 } },
      excerpt: '  1 | \\tempo -5 3.3.4*4 |\n    |        ^^',
      see: ['\\tempo'],
    });
    expect(only(checked('3.3.4{tempo 0} 3.3.4*3 |'), 'tempo-not-positive').message).toBe(
      'The tempo 0 in the beat effect {tempo} is not above zero. Write a tempo above zero, such as 120.',
    );
  });

  it('positive tempos pass, also fractional ones', () => {
    expectCheck('\\tempo 120 3.3.4*4 | \\tempo 0.5 3.3.4{tempo (60.5)} 3.3.4*3 |');
  });

  it('TRAP: a fractional beat tempo without parentheses is a syntax error', () => {
    // Pins alphaTab's behaviour, which a model meets when it writes {tempo 60.5}.
    expectCheck('3.3.4{tempo 60.5} 3.3.4*3 |', { atErrors: ['AT202', 'AT206'], stage: 'syntax-error' });
  });

  it('the score agrees: every tempo alphaTab stores for these comes from a place the rule reads', () => {
    for (const alphatex of ['\\tempo 0 3.3.4*4 |', '3.3.4*4 | 3.3.4{tempo -20} 3.3.4*3 |', '3.3.4*4 | \\tempo (-30 "x" 0.5) 3.3.4*4 |']) {
      const { score } = parseWithOracle(alphatex);
      expect(score?.masterBars.some((bar) => bar.tempoAutomations.some((automation) => automation.value <= 0)), alphatex).toBe(true);
    }
  });
});

describe('rule 16: capo', () => {
  it.each(['\\capo -2 3.3.4*4 |', '\\capo (-1) 3.3.4*4 |', '\\track "A" \\staff \\capo -1 3.3.4*4 |', '3.3.4*4 | \\Capo -7 3.3.4*4 |'])('a negative capo is an error: %s', (alphatex) => {
    const problem = only(expectCheck(alphatex, { errors: ['capo-negative'] }), 'capo-negative');
    expect(textAt(alphatex, problem)).toMatch(/^-\d$/);
  });

  it('names the value and what it must be', () => {
    expect(only(checked('\\capo -2 3.3.4*4 |'), 'capo-negative')).toEqual({
      id: 'capo-negative',
      severity: 'error',
      message: 'The capo -2 in \\capo is negative. Write zero for no capo, or the fret the capo sits on.',
      position: { start: { line: 1, col: 7, offset: 6 }, end: { line: 1, col: 9, offset: 8 } },
      excerpt: '  1 | \\capo -2 3.3.4*4 |\n    |       ^^',
      see: ['\\capo'],
    });
  });

  it('zero and positive capos pass', () => {
    expectCheck('\\capo 0 3.3.4*4 |');
    expectCheck('\\capo 3 3.3.4*4 |');
  });

  it('the score agrees: alphaTab stores the negative capo without a word', () => {
    expect(parseWithOracle('\\capo -2 3.3.4*4 |').score?.tracks[0]?.staves[0]?.capo).toBe(-2);
  });
});

describe('rule 16: repeat count', () => {
  it.each(['\\ro 3.3.4*4 | \\rc 0 3.3.4*4 |', '\\ro 3.3.4*4 | \\rc -1 3.3.4*4 |', '\\ro \\rc (0) 3.3.4*4 |'])('a count below 1 is an error: %s', (alphatex) => {
    const problem = only(expectCheck(alphatex, { errors: ['repeat-count-below-1'] }), 'repeat-count-below-1');
    expect(textAt(alphatex, problem)).toMatch(/^(0|-1)$/);
  });

  it('names the value and what it must be', () => {
    expect(only(checked('\\ro 3.3.4*4 | \\rc 0 3.3.4*4 |'), 'repeat-count-below-1')).toEqual({
      id: 'repeat-count-below-1',
      severity: 'error',
      message: 'The repeat count 0 in \\rc is below 1. Write a count of at least 1.',
      position: { start: { line: 1, col: 19, offset: 18 }, end: { line: 1, col: 20, offset: 19 } },
      excerpt: '  1 | \\ro 3.3.4*4 | \\rc 0 3.3.4*4 |\n    |                   ^',
      see: ['\\rc'],
    });
  });

  it('a count of 1 or more passes', () => {
    expectCheck('\\ro 3.3.4*4 | \\rc 1 3.3.4*4 |');
    expectCheck('\\ro 3.3.4*4 | \\rc 2 3.3.4*4 |');
  });

  it('the score agrees: alphaTab stores the count without a word', () => {
    expect(parseWithOracle('\\ro 3.3.4*4 | \\rc -1 3.3.4*4 |').score?.masterBars[1]?.repeatCount).toBe(-1);
  });
});

describe('rule 16: instrument number', () => {
  it.each(['3.3.4{instrument 200} 3.3.4*3 |', '3.3.4{instrument -1} 3.3.4*3 |', '3.3.4{instrument 128} 3.3.4*3 |', '3.3.4{instrument (128)} 3.3.4*3 |', '3.3{instrument 300}.4 3.3.4*3 |'])(
    'outside 0 to 127 as a beat effect is an error, which alphaTab does not report: %s',
    (alphatex) => {
      const problem = only(expectCheck(alphatex, { errors: ['instrument-number-out-of-range'] }), 'instrument-number-out-of-range');
      expect(textAt(alphatex, problem)).toMatch(/^-?\d+$/);
    },
  );

  it('names the value and the range', () => {
    expect(only(checked('3.3.4{instrument 200} 3.3.4*3 |'), 'instrument-number-out-of-range')).toEqual({
      id: 'instrument-number-out-of-range',
      severity: 'error',
      message: 'The instrument number 200 in the beat effect {instrument} is outside 0 to 127. Write a General MIDI program number from 0 to 127, or an instrument name.',
      position: { start: { line: 1, col: 18, offset: 17 }, end: { line: 1, col: 21, offset: 20 } },
      excerpt: '  1 | 3.3.4{instrument 200} 3.3.4*3 |\n    |                  ^^^',
      see: ['instruments'],
    });
  });

  it('0 and 127 pass', () => {
    expectCheck('3.3.4{instrument 0} 3.3.4{instrument 127} 3.3.4*2 |');
  });

  it('on \\track and \\instrument alphaTab reports the number itself, and the checker adds nothing', () => {
    expectCheck('\\track "T" { instrument 30 }\n3.3.4*4 |');
    expectCheck('\\instrument 128\n3.3.4*4 |', { atErrors: ['AT211'], stage: 'semantic-error' });
    expectCheck('\\track "T" { instrument 128 }\n3.3.4*4 |', { atErrors: ['AT211'], stage: 'semantic-error' });
  });
});

describe('rule 17: an unknown instrument name', () => {
  it('is a warning in all three places, with the position of the name', () => {
    const cases: [string, string][] = [
      ['\\instrument "Kazoo"\nC4.4*4 |', '"Kazoo"'],
      ['\\instrument Kazoo\nC4.4*4 |', 'Kazoo'],
      ['\\track "T" { instrument "Kazoo" }\nC4.4*4 |', '"Kazoo"'],
      ['\\track "T" { instrument (Kazoo) }\nC4.4*4 |', 'Kazoo'],
      ['C4.4 { instrument "Kazoo" } C4.4*3 |', '"Kazoo"'],
    ];
    for (const [alphatex, name] of cases) {
      const report = expectCheck(alphatex, { warnings: ['instrument-unknown'] });
      expect(report.valid).toBe(true);
      expect(textAt(alphatex, only(report, 'instrument-unknown'))).toBe(name);
    }
  });

  it('quotes a long name only up to 40 characters, so that the message does not grow with the text', () => {
    const { message } = only(checked('\\instrument "' + 'Kazoo'.repeat(10_000) + '"\nC4.4*4 |'), 'instrument-unknown');
    expect(message).toBe(
      'Unknown instrument name "' +
        'Kazoo'.repeat(8) +
        '...(cut)" in \\instrument. alphaTab plays an unknown name as a piano, without saying so. For a drum kit write percussion, which works on \\track and \\instrument but not as a beat effect.',
    );
  });

  it('says that a piano will play, names the nearest valid names, and tells how drums are written', () => {
    expect(only(checked('\\instrument "violn"\nC4.4*4 |'), 'instrument-unknown')).toEqual({
      id: 'instrument-unknown',
      severity: 'warning',
      message:
        'Unknown instrument name "violn" in \\instrument. alphaTab plays an unknown name as a piano, without saying so. Nearest valid names: viola, violin. For a drum kit write percussion, which works on \\track and \\instrument but not as a beat effect.',
      position: { start: { line: 1, col: 13, offset: 12 }, end: { line: 1, col: 20, offset: 19 } },
      excerpt: '  1 | \\instrument "violn"\n    |             ^^^^^^^',
      see: ['instruments'],
    });
  });

  it('names the place the name is written in', () => {
    expect(only(checked('\\track "T" { instrument "Kazoo" }\nC4.4*4 |'), 'instrument-unknown').message).toBe(
      'Unknown instrument name "Kazoo" in \\track { instrument }. alphaTab plays an unknown name as a piano, without saying so. For a drum kit write percussion, which works on \\track and \\instrument but not as a beat effect.',
    );
    expect(only(checked('C4.4 { instrument "Kazoo" } C4.4*3 |'), 'instrument-unknown').message).toContain('"Kazoo" in the beat effect {instrument}.');
  });

  it('offers percussion first for drums, and the names that contain the word for guitar, piano and bass', () => {
    const suggestions = (name: string) => / Nearest valid names: ([^.]+)\./.exec(only(checked('\\instrument "' + name + '"\nC4.4*4 |'), 'instrument-unknown').message)?.[1];
    expect(suggestions('drums')).toBe('percussion, steeldrums');
    expect(suggestions('electric guitar')).toBe('electricguitarjazz, electricguitarclean, electricguitarmuted');
    expect(suggestions('piano')).toBe('electricpiano1, electricpiano2, honkytonkpiano, acousticgrandpiano, electricgrandpiano');
    expect(suggestions('bass')).toBe('bassoon, slapbass1, slapbass2, contrabass, synthbass1');
    expect(suggestions('banj')).toBe('banjo');
  });
  it('on a tab track an unknown name also makes alphaTab report AT208 with "range: 1-0", because a piano has no strings', () => {
    const alphatex = '\\track "A" 3.3.4*4 |\n\\track "B" { instrument "electric guitar" } 3.3.4*4 |';
    const report = expectCheck(alphatex, { warnings: ['instrument-unknown'], atErrors: ['AT208'], stage: 'semantic-error' });
    expect(textAt(alphatex, only(report, 'instrument-unknown'))).toBe('"electric guitar"');
    expect(only(report, 'AT208').original).toMatch(/Available range: 1-0/);
    expect(only(report, 'AT208').message).toContain('an instrument name that alphaTab does not know becomes a piano');
  });

  it('alphaTab normalises by lower-casing and removing spaces, nothing else', () => {
    for (const known of ['Distortion Guitar', 'distortionguitar', 'DISTORTION GUITAR', 'Distortion  Guitar', ' distortionguitar ', 'DistortionGuitar', 'Acoustic Grand Piano', 'violin']) {
      expectCheck('\\track "T" { instrument "' + known + '" }\n\\tuning piano\n:4 C4 D4 E4 F4 |');
    }
    for (const unknown of ['distortion-guitar', 'Distortion_Guitar', 'distortion\tguitar', 'guitar', 'piano', 'drums', 'bass', 'percussion ', '30', '']) {
      expectCheck('\\track "T" { instrument "' + unknown + '" }\n\\tuning piano\n:4 C4 D4 E4 F4 |', { warnings: ['instrument-unknown'] });
    }
  });

  it('"percussion" is valid on \\track and \\instrument in any case, but not as a beat effect', () => {
    expectCheck('\\track "D" { instrument percussion }\n:4 36 38 36 38 |');
    expectCheck('\\track "D" { instrument "PERCUSSION" }\n:4 36 38 36 38 |');
    expectCheck('\\instrument percussion\n:4 36 38 36 38 |');
    expectCheck('3.3.4{instrument percussion} 3.3.4*3 |', { warnings: ['instrument-unknown'] });
  });

  it('a property of \\track that is not the instrument is not looked at', () => {
    expectCheck('\\track "T" { color "Kazoo" instrument violin }\n\\tuning piano\n:4 C4 D4 E4 F4 |');
  });

  it("alphaTab's own completion list holds exactly one name that does not resolve: \"Bright Grand Piano\"", () => {
    // Pins why the names are read through the exporter and not from the reference data.
    const names = (documentation.staffMetaData.get('\\instrument')?.signatures ?? []).flatMap((signature) =>
      signature.parameters.flatMap((parameter) => (parameter.values ?? []).map((value) => value.name)),
    );
    expect(names).toHaveLength(129);
    const known = instrumentNames();
    expect(names.filter((name) => name !== 'percussion' && !known.has(normaliseInstrument(name)))).toEqual(['Bright Grand Piano']);
    expectCheck('\\track "T" { instrument "Bright Grand Piano" }\nC4.1 |', { warnings: ['instrument-unknown'] });
    expectCheck('\\track "T" { instrument "Bright Acoustic Piano" }\nC4.1 |');
  });
});
