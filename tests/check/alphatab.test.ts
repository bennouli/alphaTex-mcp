import { documentation } from '@coderline/alphatab-language-server';
import { describe, expect, it } from 'vitest';
import { check, judge } from '#dist/engine/check/check.js';
import { parse } from '#dist/engine/parse.js';
import { MAX_CULPRITS_TRIED } from '#dist/limits.js';
import { all, checked, codes, expectCheck, expectShape, find, only, own, textAt } from '../support/checked.js';

const everythingRan = { values: 'whole-text', signatureConflicts: 'whole-text', signatureApplied: 'ran', barLengths: 'ran', wholeScore: 'ran' };
const scoreRulesNotRun = { signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' };
const byteOrderMark = String.fromCharCode(0xfeff);

describe("rules A and B: alphaTab's own diagnostics", () => {
  it('an error keeps its code and place, and its text where that does not mislead', () => {
    const report = expectCheck('3.9 |', { atErrors: ['AT208'], stage: 'semantic-error' });
    expect(report.errors).toEqual([
      {
        id: 'AT208',
        severity: 'error',
        message: 'Note string is out of range. Available range: 1-6',
        position: { start: { line: 1, col: 3, offset: 2 }, end: { line: 1, col: 4, offset: 3 } },
        excerpt: '  1 | 3.9 |\n    |   ^',
        see: ['basics'],
      },
    ]);
  });

  it('warnings and hints are warnings, and never make a score invalid', () => {
    const report = checked('\\title "Old"\n.\n\\ts 4 4 :4 3.3 4.3 5.3 6.3 |');
    expect(report.valid).toBe(true);
    expect(codes(report.warnings)).toEqual(['AT301', 'AT400']);
    expect(report.warnings.map((problem) => problem.severity)).toEqual(['warning', 'warning']);
    expect(report.errors).toEqual([]);
  });

  it('all semantic errors are reported, in the order of the text', () => {
    const report = checked(':5 3.7 4.3 |\n:4 3.3 4.8 |');
    expect(report.stage).toBe('semantic-error');
    expect(report.errors.map((problem) => [problem.id, problem.position?.start.offset])).toEqual([
      ['AT209', 1],
      ['AT208', 5],
      ['AT208', 22],
    ]);
  });

  it('a code below 100 is padded to three digits', () => {
    expect(codes(checked('/').errors)).toEqual(['AT001']);
    expect(codes(checked('"').errors)).toEqual(['AT006']);
  });

  it('QUIRK: AT219 can end before it starts; its end is moved to its start', () => {
    // Pins alphaTab's fault. Without the repair the range would have a negative length.
    const problem = only(checked('\\tempo "fast"\n:4 3.3 |'), 'AT219');
    expect(problem.position?.end).toEqual(problem.position?.start);
  });

  it('QUIRK: a diagnostic that ends at a string literal gets the closing quote back', () => {
    // Pins the repair of alphaTab's fault for its own diagnostics: without it the range would end before the closing quote.
    const alphatex = '"foo".4 |';
    const problem = checked(alphatex).errors[0];
    expect(problem?.id).toBe('AT209');
    expect(textAt(alphatex, problem!)).toBe('"foo"');
  });
});

describe('rule C: alphaTab fails without an error diagnostic', () => {
  const start = 'alphaTab failed while reading this score and gave no diagnostic. ';

  it('a bare number where a note belongs: names the note and points at it', () => {
    const alphatex = ':4 12 14 15';
    const report = expectCheck(alphatex, { errors: ['alphatab-exception'], stage: 'exception' });
    expect(report.errors).toEqual([
      {
        id: 'alphatab-exception',
        severity: 'error',
        message:
          start +
          'The syntax tree reaches line 1, column 12. Known cause: the note "12" has no string. A bare number is not a note: a fretted note is written fret.string, such as 12.3.',
        position: { start: { line: 1, col: 4, offset: 3 }, end: { line: 1, col: 6, offset: 5 } },
        excerpt: '  1 | :4 12 14 15\n    |    ^^',
        see: ['basics'],
      },
    ]);
    expect(textAt('3', only(checked('3'), 'alphatab-exception'))).toBe('3');
  });

  it.each([
    ['3.3{b ()}.4 |', 'b ()'],
    ['3.3.4{tb ()} |', 'tb ()'],
    ['3.3{be ()}.4 |', 'be ()'],
    ['3.3.4{tbe ()} |', 'tbe ()'],
    ['3.3{ah ()}.4 |', 'ah ()'],
  ])('an empty argument list: %s', (alphatex, effect) => {
    const problem = only(expectCheck(alphatex, { errors: ['alphatab-exception'], stage: 'exception' }), 'alphatab-exception');
    expect(textAt(alphatex, problem)).toBe(effect);
    expect(problem.message).toContain('Known cause: the empty argument list of {' + effect + '}. Write the values between the parentheses, or remove the effect.');
  });

  const cause = (alphatex: string) => only(checked(alphatex), 'alphatab-exception');
  const drums = '\\track "Drums" { instrument percussion } ';
  const accepted = 'alphaTab accepts the drum numbers 29 to 31, 33 to 87, 91 to 120 and 122 to 127, and fails on any other.';

  it.each([
    ['the bad number of a drum track, not the first one', drums + ':4 36 38 88 38 |', '88', 'no drum'],
    ['a track for drums by \\instrument', '\\instrument percussion :4 36 38 38 200 |', '200', 'no drum'],
    ['a track for drums by \\articulation', '\\articulation (defaults) :4 KickHit 38 0 38 |', '0', 'no drum'],
    ['a staff that its first number made one for drums', ':4 36 38 121 38 |', '121', 'no drum'],
    ['a drum in a chord', drums + ':4 (36 42) (38 32) 36 38 |', '32', 'no drum'],
    ['a negative number', drums + ':4 36 38 -5 38 |', '-5', 'no drum'],
    ['a broken guitar after correct drums', drums + ':4 36 38 36 38 | \\track "Guitar" :4 12 14 12 14 |', '12', 'no string'],
    ['a broken guitar before correct drums', '\\track "Guitar" { instrument acousticguitarsteel } :4 12 14 12 14 | ' + drums + ':4 36 38 36 38 |', '12', 'no string'],
  ])('a bare number: names %s', (_, alphatex, number, what) => {
    const problem = cause(alphatex);
    expect(textAt(alphatex, problem)).toBe(number);
    expect(problem.message).toContain(
      what === 'no drum'
        ? 'Known cause: the number ' + number + ' is no drum. ' + accepted
        : 'Known cause: the note "' + number + '" has no string. A bare number is not a note: a fretted note is written fret.string, such as ' + number + '.3.',
    );
    expect(problem.see).toEqual([what === 'no drum' ? 'percussion' : 'basics']);
  });

  it('PROPERTY: blames the one bad number wherever it stands among good ones', () => {
    for (const bad of [-1, 0, 28, 32, 88, 89, 90, 121, 128, 999]) {
      for (let place = 0; place < 4; place++) {
        const alphatex = drums + ':4 ' + [36, 127, 29, 91].map((good, index) => (index === place ? bad : good)).join(' ') + ' | 36 38 36 38 |';
        expect(textAt(alphatex, cause(alphatex)), alphatex).toBe(String(bad));
      }
    }
  });

  it.each(['\\track ("D") { instrument percussion }', '\\track ("D") { volume 8 instrument percussion }', '\\instrument (percussion)', '\\instrument (percussion) \\instrument (percussion)', '\\articulation (defaults)'])(
    'a bad first number is a drum after %s, and a note without a string elsewhere',
    (setup) => {
      expect(cause(setup + ' :4 88 36 36 36 |').message).toContain('the number 88 is no drum.');
      expect(cause('\\track ("A") { volume 8 } :4 12 14 15 14 |').message).toContain('the note "12" has no string.');
    },
  );

  it('what a tag left over of a note is not blamed: note-swallowed names the tag', () => {
    const alphatex = '\\section "Intro"\n"x".4 |';
    const report = expectCheck(alphatex, { errors: ['alphatab-exception', 'note-swallowed'], stage: 'exception' });
    const problem = only(report, 'alphatab-exception');
    expect(problem.position).toBeUndefined();
    expect(problem.message).toContain('a tag without parentheses that takes the start of the next note for its argument (the error note-swallowed names it)');
    expect(codes(report.warnings)).toEqual(['AT301', 'AT400']);
  });

  it.each(['SnareHit3', 'TinkleBellHat'])('the drum name %s, which alphaTab lists and then fails on', (name) => {
    const alphatex = '\\track "D" {instrument percussion} \\articulation (defaults) :4 36 ' + name + ' 36 36 |';
    const problem = only(expectCheck(alphatex, { errors: ['alphatab-exception'], stage: 'exception' }), 'alphatab-exception');
    expect(textAt(alphatex, problem)).toBe(name);
    expect(problem.message).toContain('Known cause: the drum name "' + name + '". alphaTab lists it and then fails on it. Write another drum from the topic percussion, such as SnareHit.');
    expect(problem.see).toEqual(['percussion']);
    expect(checked(alphatex.replace(name, 'SnareHit')).valid).toBe(true);
  });

  it('voice tags directly before a new track: no place is known', () => {
    const problem = only(expectCheck('\\staff \\voice \\voice \\track "T" 3.3.4', { errors: ['alphatab-exception'], stage: 'exception' }), 'alphatab-exception');
    expect(problem.position).toBeUndefined();
    expect(problem.message).toBe(
      start + 'The syntax tree reaches line 1, column 38. Known cause: \\voice tags directly before a new \\track. Remove them, or write the notes of each voice after its tag.',
    );
  });

  it.each([
    ['\\tuning (3) 3.3.1 |', '\\tuning (3)'],
    ['\\title ("A") \\tuning 3.3.4 5.3.4 7.3.4 5.3.4 |', '\\tuning'],
    ['\\track ("A") \\systemsLayout C4.1 |', '\\systemsLayout'],
    ['\\track (3) 3.3.1 |', '\\track (3)'],
    ['\\ks (3 "a") 3.3.1 |', '\\ks (3 "a")'],
    ['3.3.8{gr (ob)} 3.3.8{gr (3)} 3.3.1 |', 'gr (3)'],
    ['3.3{v}.2 3.3{b x}.2 |', 'b'],
  ])('an argument that is missing or of the wrong kind: %s', (alphatex, written) => {
    const problem = only(expectCheck(alphatex, { errors: ['alphatab-exception'], stage: 'exception' }), 'alphatab-exception');
    expect(textAt(alphatex, problem)).toBe(written);
    const name = written.split(' ')[0] || '';
    expect(problem.message).toContain('Known cause: in "' + written + '" an argument is missing or of the wrong kind, such as a number in place of a name. It is written ');
    expect(problem.message.toLowerCase()).toContain(' it is written ' + name.toLowerCase() + ' (');
    expect(problem.see).toEqual([name]);
  });

  it('UPGRADE GUARD: no tag and no effect with wrong arguments makes alphaTab fail without a known cause', () => {
    const { structuralMetaData, scoreMetaData, staffMetaData, barMetaData, durationChangeProperties, beatProperties, noteProperties } = documentation;
    const texts = ['', '3', 'C4', '()', '(3)', '(3 4)', '(3 "a")', '(C4)', '(C4 3)'].flatMap((written) => [
      ...[structuralMetaData, scoreMetaData, staffMetaData, barMetaData].flatMap((map) => [...map.keys()].flatMap((tag) => [tag + ' ' + written + ' 3.3.1 |', tag + ' ' + written + ' C4.1 |'])),
      ...[...durationChangeProperties.keys()].map((name) => ':1{' + name + ' ' + written + '} 3.3 |'),
      ...[...beatProperties.keys()].map((name) => '3.3.1{' + name + ' ' + written + '} |'),
      ...[...noteProperties.keys()].map((name) => '3.3{' + name + ' ' + written + '}.1 |'),
    ]);
    const failed = texts.flatMap((alphatex) => find(check(alphatex), 'alphatab-exception').map((problem) => alphatex + ': ' + problem.message));
    expect(failed.length).toBeGreaterThan(50);
    expect(failed.filter((message) => message.includes('No known cause'))).toEqual([]);
  });

  it('the search for such an argument ends after a fixed number of tags', () => {
    const tags = Array.from({ length: MAX_CULPRITS_TRIED }, (_, index) => '\\tempo (' + (index + 1) + ')').join(' ');
    const message = (alphatex: string) => only(checked(alphatex), 'alphatab-exception').message;
    expect(message(tags.replace('\\tempo (1) ', '') + ' \\tuning (3) 3.3.1 |')).toContain('Known cause: in "\\tuning (3)"');
    expect(message(tags + ' \\tuning (3) 3.3.1 |')).toContain('No known cause matches. alphaTab said: ');
    // The same text again costs nothing.
    expect(message('\\tempo (90) '.repeat(MAX_CULPRITS_TRIED + 5) + '\\tuning (3) 3.3.1 |')).toContain('Known cause: in "\\tuning (3)"');
  });

  it('never shows a stack trace or the name of the exception', () => {
    for (const alphatex of [':4 12 14 15', '3.3{b ()}.4 |', '\\staff \\voice \\voice \\track "T" 3.3.4']) {
      const { message } = only(checked(alphatex), 'alphatab-exception');
      expect(message).not.toMatch(/TypeError|\n|at .*\(/);
    }
  });

  const failed = (thrown: unknown, alphatex = '3.3.4*4 |') => judge({ ...parse(alphatex), score: null, thrown });

  it('a failure that matches no known cause shows what alphaTab said, and no position', () => {
    const report = failed(new Error('something new'));
    expectShape(report);
    expect(report.stage).toBe('exception');
    expect(report.errors).toEqual([
      {
        id: 'alphatab-exception',
        severity: 'error',
        message: start + 'The syntax tree reaches line 1, column 10. No known cause matches. alphaTab said: something new',
        see: ['basics'],
      },
    ]);
    expect(only(failed('just a string'), 'alphatab-exception').message).toContain('alphaTab said: just a string');
  });

  it('each known cause is told by the text of the exception, and falls back to a general hint when the tree shows nothing', () => {
    const told = (message: string) => only(failed(new Error(message)), 'alphatab-exception').message.split('column 10. ')[1];
    expect(told("Cannot read properties of undefined (reading 'outputMidiNumber')")).toMatch(/^Known causes: a bare number where a note belongs/);
    expect(told("Cannot read properties of undefined (reading 'nodeType')")).toBe('Known cause: an empty argument list "()" on one of the effects b, be, tb, tbe or ah.');
    expect(told("Cannot read properties of undefined (reading 'value')")).toBe('Known cause: an empty argument list "()" on one of the effects b, be, tb, tbe or ah.');
    expect(told("Cannot read properties of undefined (reading 'beats')")).toMatch(/^Known cause: \\voice tags directly before a new \\track/);
    expect(told("Cannot read properties of undefined (reading 'addBeat')")).toMatch(/^Known cause: \\voice tags directly before a new \\track/);
    expect(told('the value is wrong')).toBe('No known cause matches. alphaTab said: the value is wrong');
  });

  it('an empty argument list is only named for an effect that has parentheses and nothing in them', () => {
    const alphatex = '3.3{v}.4 3.3.4{tu (3 2)} 3.3{b ()}.4 |';
    const problem = only(expectCheck(alphatex, { errors: ['alphatab-exception'], stage: 'exception' }), 'alphatab-exception');
    expect(problem.message).toContain('the empty argument list of {b ()}');
    expect(textAt(alphatex, problem)).toBe('b ()');
  });
});

describe('what alphaTab or the text says inside a message', () => {
  it('a long effect name is quoted only up to 40 characters', () => {
    const name = 'b'.repeat(3_000);
    const report = checked('3.3{' + name + ' ()}.4 |');
    for (const problem of [...report.errors, ...report.warnings]) expect(problem.message).not.toContain('b'.repeat(41));
  });
});

describe('a byte order mark', () => {
  it('is an error of its own: alphaTab is not run, and nothing is checked', () => {
    const report = checked(byteOrderMark + '3.3.4*4 |');
    expect(report).toEqual({
      stage: 'not-read',
      valid: false,
      errors: [
        {
          id: 'byte-order-mark',
          severity: 'error',
          message:
            'The text starts with a byte order mark (U+FEFF), an invisible character before the first visible one. alphaTab cannot read a score that starts with it, so nothing was checked. Send the text again without that character.',
          position: { start: { line: 1, col: 1, offset: 0 }, end: { line: 1, col: 2, offset: 1 } },
          excerpt: '  1 | ' + byteOrderMark + '3.3.4*4 |\n    | ^',
          see: [],
        },
      ],
      warnings: [],
      errorCount: 1,
      warningCount: 0,
      checks: { values: 'not-run', signatureConflicts: 'not-run', signatureApplied: 'not-run', barLengths: 'not-run', wholeScore: 'not-run' },
      summary: null,
    });
  });

  it('only at the very start of the text', () => {
    expect(find(checked('3.3.4*4 |' + byteOrderMark), 'byte-order-mark')).toEqual([]);
    expect(find(checked(' ' + byteOrderMark + '3.3.4*4 |'), 'byte-order-mark')).toEqual([]);
  });
});

describe('which checks run when (section 5)', () => {
  it('parsed: everything, and the report has a summary', () => {
    const report = checked('\\track "Lead" \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\ts (4 4) 3.3.4*4 | \\track "Bass" 3.3.2{d} | 3.3.2{d} | 3.3.1 |');
    expect(report.stage).toBe('parsed');
    expect(report.valid).toBe(true);
    expect(report.checks).toEqual(everythingRan);
    expect(report.summary).toEqual({
      tracks: ['Lead', 'Bass'],
      bars: 3,
      timeSignatures: [
        { fromBar: 1, signature: '3/4' },
        { fromBar: 3, signature: '4/4' },
      ],
    });
  });

  it('parsed: an empty text is still a parsed score, with one bar in 4/4 and one track without a name', () => {
    const report = checked('');
    expect(report.stage).toBe('parsed');
    expect(report.checks).toEqual(everythingRan);
    expect(report.summary).toEqual({ tracks: [''], bars: 1, timeSignatures: [{ fromBar: 1, signature: '4/4' }] });
  });

  it('semantic error: the syntax tree is complete, so its rules cover the whole text; the score rules do not run', () => {
    const report = checked('3.9.4 |\n:4 -5.3 3.3 3.3 3.3 3.3 |\n\\track "B" { instrument "Kazoo" } 3.3.4*4 |');
    expect(report.stage).toBe('semantic-error');
    expect(report.valid).toBe(false);
    expect(report.summary).toBeNull();
    expect(report.checks).toEqual({ values: 'whole-text', signatureConflicts: 'whole-text', ...scoreRulesNotRun });
    expect(own(report.errors)).toEqual(['fret-negative']); // the five-beat bar 2 is not reported
    expect(own(report.warnings)).toEqual(['instrument-unknown']);
  });

  it('syntax error: the score does not exist, so no length, pickup, silence or applied-signature check', () => {
    const report = checked('\\titel "x"\n3.3.4*5 |');
    expect(report.stage).toBe('syntax-error');
    expect(report.valid).toBe(false);
    expect(report.summary).toBeNull();
    expect(report.checks).toEqual({ values: 'before-first-error', signatureConflicts: 'before-first-error', ...scoreRulesNotRun });
    expect(report.errors.map((problem) => problem.id)).toEqual(['AT204']); // the over-long bar is not reported
  });

  it('syntax error: the rules of the syntax tree still report what is written before the first error', () => {
    const report = checked('\\track "T" { instrument "Kazoo" }\n:4 -5.3 99.3 3.3{tu (0 2)} 3.3{tempo 0} |\n3.3.4{foo} |');
    expect(report.stage).toBe('syntax-error');
    expect(own(report.errors)).toEqual(['fret-negative', 'tempo-not-positive', 'tuplet-invalid']);
    expect(own(report.warnings)).toEqual(['fret-above-30', 'instrument-unknown']);
    expect(codes(report.errors)).toEqual(['AT205']);
  });

  it('syntax error: nothing at or after the first error is reported by the checker', () => {
    const report = checked('3.3.4{foo} |\n:4 -5.3 99.3 |\n\\instrument "Kazoo"');
    expect(report.errors.map((problem) => problem.id)).toEqual(['AT205']);
    expect(report.warnings).toEqual([]);
  });

  it('syntax error: the first error is the earliest lexer or parser error, wherever alphaTab lists it', () => {
    // The parser error at "{foo}" comes first in the text; the lexer error at the end is listed first by alphaTab.
    const alphatex = ':4 -1.3 3.3.4{foo} -2.3 | -3.3 "';
    const report = checked(alphatex);
    expect(report.stage).toBe('syntax-error');
    expect(find(report, 'fret-negative').map((problem) => textAt(alphatex, problem))).toEqual(['-1.3']);
  });

  it('syntax error: conflicting signatures before the error are still found, lost signatures are not looked for', () => {
    expect(own(checked('\\track "A" \\ts (4 4) 3.3.4*4 | \\track "B" \\ts (3 4) 3.3.4*3 | \\foo 1').errors)).toEqual(['ts-conflict']);
    expect(own(checked('\\foo 1 \\track "A" \\ts (4 4) 3.3.4*4 | \\track "B" \\ts (3 4) 3.3.4*3 |').errors)).toEqual([]);
    expect(own(checked('\\track "A" 3.3.4*4 | 3.3.4*3 | 3.3.4*3 | \\track "B" 3.3.4*4 | \\ts (3 4) 3.3.4*3 | 3.3.4*3 | \\foo 1').errors)).toEqual([]);
  });

  it('exception: the rules of the syntax tree cover the whole tree; the score rules do not run', () => {
    const report = checked('\\track "A" \\ts (4 4) -1.3.4 3.3{b ()}.4 | \\track "B" \\ts (3 4) 3.3.4*3 |');
    expect(report.stage).toBe('exception');
    expect(report.summary).toBeNull();
    expect(report.checks).toEqual({ values: 'whole-text', signatureConflicts: 'whole-text', ...scoreRulesNotRun });
    expect(own(report.errors)).toEqual(['alphatab-exception', 'fret-negative', 'ts-conflict']);
  });

  it('a report is valid exactly when it is parsed and has no error; warnings do not count', () => {
    expect(checked('3.3.4*4 |').valid).toBe(true);
    expect(checked(':4 31.3 3.3 3.3 3.3 |').valid).toBe(true);
    expect(checked('3.3.4*3 |').valid).toBe(false);
  });
});

describe('check', () => {
  it('never throws, whatever text it is given, and always answers in the shape of the specification', () => {
    for (const alphatex of ['\\', '{', '(', '3.', '*4', ':', '"', '/*', '\\title', String.fromCharCode(0), '|'.repeat(2000), '\\track', '3.3.4{', '\\ts (', '(3.3', byteOrderMark]) {
      expect(typeof checked(alphatex).valid, JSON.stringify(alphatex)).toBe('boolean');
    }
  });

  it('gives the same report for the same text every time', () => {
    const alphatex = '\\track "A" \\ts (4 4) -1.3.4*3 | \\track "B" { instrument "Kazoo" } \\ts (3 4) 3.3.4*3 |';
    expect(check(alphatex)).toEqual(check(alphatex));
  });

  it('holds no piece of alphaTab in its report: it survives being sent to another process', () => {
    for (const alphatex of ['3.3.4*3 | -1.3.4*4 |', '3.9 |', ':4 12 14 15', '\\titel "x"']) {
      const report = check(alphatex);
      expect(JSON.parse(JSON.stringify(report))).toEqual(report);
      expect(all(report).every((problem) => Object.getPrototypeOf(problem.position?.start ?? {}) === Object.prototype)).toBe(true);
    }
  });
});
