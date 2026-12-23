/**
 * Every row of the message table on a recorded input, through the real alphaTab: what alphaTab
 * says (so that an upgrade which changes a message is noticed) and what the report says instead.
 */
import { describe, expect, it } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import { parse } from '#dist/engine/parse.js';
import type { Problem } from '#dist/shapes.js';
import { all, checked, expectCheck, only, textAt } from '../support/checked.js';

/** alphaTab's own messages for a text, in its order. */
const alphaTabSays = (alphatex: string) => parse(alphatex).diagnostics.filter((diagnostic) => diagnostic.severity === 2).map((diagnostic) => diagnostic.message);

const drumList = /^Unexpected percussion articulation value '(.*)', expected: oneOf\(hand \(hit\),handhit,cymbal \(hit\),cymbalhit,.*,metronome \(bell\),metronomebell\)\.$/;
const cutOriginal = (value: string) => ("Unexpected percussion articulation value '" + value + "', expected: oneOf(hand (hit),handhit,cymbal (hit),cymbalhit,snare (side stick) 3,").slice(0, 80);

describe('row 1: a score wrapped in a markdown fence', () => {
  const alphatex = '```alphatex\n\\title "Riff"\n:4 3.3 4.3 5.3 6.3 |\n```';

  it('alphaTab takes both fences for drum names', () => {
    const said = alphaTabSays(alphatex);
    expect(said.map((message) => drumList.exec(message)?.[1])).toEqual(['```alphatex', '```']);
    expect(said[0]?.length).toBeGreaterThan(3_000);
  });

  it('the report says to remove the fence, at both fences, and keeps a cut copy of alphaTab’s text', () => {
    const report = expectCheck(alphatex, { atErrors: ['AT209', 'AT209'], stage: 'semantic-error' });
    for (const problem of report.errors) {
      expect(problem.message).toBe('This is a markdown fence (```), not alphaTex. Remove the fence lines and send only the alphaTex text.');
      expect(problem.see).toEqual(['basics']);
      expect(problem.original).toHaveLength(300 + '...(cut)'.length);
    }
    expect(report.errors[0]?.original?.startsWith(cutOriginal('```alphatex'))).toBe(true);
    expect(report.errors.map((problem) => problem.excerpt)).toEqual(['  1 | ```alphatex\n    | ^^^^^^^^^^^', '  4 | ```\n    | ^^^']);
  });
});

describe('row 2: # riff as a comment', () => {
  const alphatex = '# riff\n:4 3.3 4.3 5.3 6.3 |';

  it('alphaTab takes the # and the word for drum names', () => {
    expect(alphaTabSays(alphatex).map((message) => drumList.exec(message)?.[1])).toEqual(['#', 'riff']);
  });

  it('the report says that alphaTex has no # comments, and calls the word unknown note text', () => {
    const report = expectCheck(alphatex, { atErrors: ['AT209', 'AT209'], stage: 'semantic-error' });
    expect(report.errors.map((problem) => problem.message)).toEqual([
      'alphaTex has no # comments. Write a comment as // up to the end of the line, or as /* ... */.',
      'Unknown note text "riff". A note is fret.string (3.3), a pitch (C4) or r for a rest.',
    ]);
  });

  it('the fix it names is valid', () => {
    expectCheck('// riff\n:4 3.3 4.3 5.3 6.3 |');
    expectCheck('/* riff */\n:4 3.3 4.3 5.3 6.3 |');
  });
});

describe('row 2: a color without quotes', () => {
  const alphatex = '\\track "Drums" { color #FF0000 } 3.3.1 |';

  it('the report says that the value needs quotes, at every error on it, and the quoted value is valid', () => {
    const report = expectCheck(alphatex, { atErrors: ['AT205', 'AT219'], stage: 'syntax-error' });
    expect(new Set(report.errors.map((problem) => problem.message))).toEqual(new Set(['A value that starts with # needs quotes: write "#FF0000" instead of #FF0000.']));
    expectCheck(alphatex.replace('#FF0000', '"#FF0000"'));
    const inParentheses = '\\track "Drums" { color (#FF0000) } 3.3.1 |';
    expect(only(checked(inParentheses), 'AT219').message).toContain('needs quotes: write "#FF0000" instead of #FF0000.');
    expectCheck(inParentheses.replace('#FF0000', '"#FF0000"'));
  });
});

describe('row 10: a drum name that is not known yet', () => {
  const missing = (name: string) =>
    'The drum name "' + name + '" is only known after the tag \\articulation (defaults), written before the first note of a track for drums: \\track ("Drums") { instrument percussion } \\articulation (defaults).';

  it.each([
    ['\\track "Drums" { instrument percussion } :4 KickHit SnareHit KickHit SnareHit |', ['KickHit', 'SnareHit', 'KickHit', 'SnareHit']],
    ['\\track "Drums" { instrument percussion } :4 "Kick (hit)" 38 36 38 |', ['Kick (hit)']],
    ['\\track "Drums" { instrument percussion } \\articulation ("Boom" 36) :4 Boom SnareHit Boom Boom |', ['SnareHit']],
    [':4 36 KickHit 38 38 |', ['KickHit']],
  ])('%s: names the tag, and with it the score is valid', (alphatex, names) => {
    const report = expectCheck(alphatex, { atErrors: names.map(() => 'AT209'), stage: 'semantic-error' });
    expect(report.errors.map((problem) => problem.message)).toEqual(names.map(missing));
    expect(report.errors[0]?.see).toEqual(['percussion']);
    const head = '\\track ("Drums") { instrument percussion } \\articulation (defaults)';
    expectCheck(head + alphatex.replace(/^\\track "Drums" \{ instrument percussion \}/, ''));
  });

  it('alphaTab itself lists no name at all', () => {
    expect(alphaTabSays('\\track "Drums" { instrument percussion } KickHit |')).toEqual(["Unexpected percussion articulation value 'kickhit', expected: oneOf()."]);
  });

  it('a name that alphaTab never knows: offers the nearest names, and says what they need', () => {
    const alphatex = '\\track "Drums" { instrument percussion } :4 Snare 38 38 38 |';
    const problem = only(expectCheck(alphatex, { atErrors: ['AT209'], stage: 'semantic-error' }), 'AT209');
    expect(problem.message).toMatch(/^Unknown drum name "Snare"\. Nearest names: snarehit, .*\. A name is only known after the tag \\articulation \(defaults\), .*\. A drum number, such as 36, needs no tag\.$/);
    expect(problem.see).toEqual(['percussion']);
    expectCheck('\\track ("Drums") { instrument percussion } \\articulation (defaults) :4 snarehit 38 38 38 |');
    expect(only(checked('\\track "Drums" { instrument percussion } :4 Qqqqqqq 38 38 38 |'), 'AT209').message).toMatch(/^Unknown drum name "Qqqqqqq"\. A name is only known/);
  });

  it('the names it offers are names that alphaTab can play', () => {
    for (const word of ['Snare', 'Tinkle', 'Bell', 'Hat', 'Kick']) {
      const { message } = only(checked('\\track "Drums" { instrument percussion } ' + word + ' |'), 'AT209');
      const offered = /Nearest names: (.*?)\./.exec(message)?.[1]?.split(', ') || [];
      expect(offered.length, word).toBeGreaterThan(0);
      for (const name of offered) expect(check('\\track "Drums" { instrument percussion } \\articulation (defaults) ' + name + '.1 |').valid, name).toBe(true);
    }
  });
});

describe('row 3: a comma between notes', () => {
  it(':4 3.3, 4.3 | is a parser error about tokens for alphaTab, and a comma for the report', () => {
    const alphatex = ':4 3.3, 4.3 |';
    expect(alphaTabSays(alphatex)).toEqual(["Unexpected 'Ident' token. Expected one of following: Number"]);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT202'], stage: 'syntax-error' }), 'AT202');
    expect(problem.message).toBe('alphaTex separates notes and values with spaces, not with commas. Write a space in place of every comma.');
    expect(problem.original).toBe("Unexpected 'Ident' token. Expected one of following: Number");
    expect(problem.see).toEqual(['basics']);
    expect(textAt(alphatex, problem)).toBe('3,');
  });

  it('a comma that stands alone is a drum name for alphaTab, and a comma for the report', () => {
    const alphatex = ':4 3.3 , 4.3 |';
    expect(alphaTabSays(alphatex)).toEqual(["Unexpected percussion articulation value ',', expected: oneOf()."]);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT209'], stage: 'semantic-error' }), 'AT209');
    expect(problem.message).toBe('alphaTex separates notes and values with spaces, not with commas. Write a space in place of every comma.');
  });
});

describe('row 4: :4 H4 C4 |', () => {
  const alphatex = ':4 H4 C4 |';

  it('alphaTab lists 3,000 characters of drum names, and lower-cases what was written', () => {
    expect(alphaTabSays(alphatex).map((message) => drumList.exec(message)?.[1])).toEqual(['h4']);
  });

  it('the report calls it unknown note text, as written, and says what a note is', () => {
    const problem = only(expectCheck(alphatex, { atErrors: ['AT209'], stage: 'semantic-error' }), 'AT209');
    expect(problem.message).toBe('Unknown note text "H4". A note is fret.string (3.3), a pitch (C4) or r for a rest.');
    expect(problem.see).toEqual(['basics']);
    expect(problem.original?.startsWith(cutOriginal('h4'))).toBe(true);
    expect(problem.excerpt).toBe('  1 | :4 H4 C4 |\n    |    ^^');
  });

  it('every kind of note it names is valid', () => {
    expectCheck(':4 3.3 3.3 r r |');
    expectCheck(':4 C4 C4 r r |');
  });

  it('on a percussion staff with names of its own alphaTab’s message stays, with the percussion topic', () => {
    const drums = '\\articulation ("Boom" 36)\n:4 Snare Foo |';
    expect(alphaTabSays(drums)).toEqual(["Unexpected percussion articulation value 'snare', expected: oneOf(boom).", "Unexpected percussion articulation value 'foo', expected: oneOf(boom)."]);
    const report = expectCheck(drums, { atErrors: ['AT209', 'AT209'], stage: 'semantic-error' });
    expect(report.errors.map((problem) => [problem.message, problem.original, problem.see])).toEqual([
      ["Unexpected percussion articulation value 'snare', expected: oneOf(boom).", undefined, ['percussion']],
      ["Unexpected percussion articulation value 'foo', expected: oneOf(boom).", undefined, ['percussion']],
    ]);
  });
});

describe('row 5: token names, character codes, long lists', () => {
  it(':4 3.3 } 4.3 | 5.9 | names the token RBrace for alphaTab, and the brace itself for the report', () => {
    const alphatex = ':4 3.3 } 4.3 | 5.9 |';
    expect(alphaTabSays(alphatex)).toEqual(["Unexpected 'RBrace' token. Expected one of following: Number,String,Ident"]);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT202'], stage: 'syntax-error' }), 'AT202');
    expect(problem.message).toBe('"}" is not expected here. Expected: a number, a string or a name.');
    expect(problem.original).toBe("Unexpected 'RBrace' token. Expected one of following: Number,String,Ident");
    expect(textAt(alphatex, problem)).toBe('}');
  });

  it('\\tuning (E4 B3 H9 D3 A2 E2) prints character codes for alphaTab, and note names for the report', () => {
    const alphatex = '\\tuning (E4 B3 H9 D3 A2 E2)\n:4 3.3 4.3 5.3 6.3 |';
    const theirs =
      "Unexpected tuning value 'H9', expected: <note><accidental><octave> where <note>=oneOf(67,68,69,70,71,65,66,99,100,101,102,103,97,98,35) <accidental>=oneOf(default,d,,forcenone,-,forcenatural,n,forcesharp,#,forcedoublesharp,##,x,forceflat,b,forcedoubleflat,bb), <octave>=number";
    expect(alphaTabSays(alphatex)).toEqual([theirs]);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT209'], stage: 'semantic-error' }), 'AT209');
    expect(problem.message).toBe(
      'Unknown tuning value "H9". A string is tuned to a note name (C, D, E, F, G, A or B), then # or b if needed, then the octave number: E4, F#2, Bb3.',
    );
    expect(problem.original).toBe(theirs);
    expect(problem.see).toEqual(['\\tuning']);
  });

  it('the tunings it names are valid', () => {
    expectCheck('\\tuning (E4 B3 G3 D3 A2 F#2)\n:4 3.3 4.3 5.3 6.3 |');
    expectCheck('\\tuning (E4 Bb3 G3 D3 A2 E2)\n:4 3.3 4.3 5.3 6.3 |');
    for (const name of ['C', 'D', 'E', 'F', 'G', 'A', 'B']) expectCheck('\\tuning (E4 B3 G3 D3 A2 ' + name + '2)\n:4 3.3 4.3 5.3 6.3 |');
  });

  it('an unknown tag: alphaTab lists every tag, the report the first ten', () => {
    const alphatex = '\\foo (1)\n3.3.4*4 |';
    const [theirs = ''] = alphaTabSays(alphatex);
    expect(theirs).toMatch(/^Unrecognized metadata 'foo', expected one of: title,subtitle,artist,album,words,music,wordsandmusic,copyright,copyright2,instructions,notices,/);
    // One comma stands before the list, after the quoted name.
    const more = theirs.split(',').length - 11;
    expect(more).toBeGreaterThan(50);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT204'], stage: 'semantic-error' }), 'AT204');
    expect(problem.message).toBe(
      "Unrecognized metadata 'foo', expected one of: title, subtitle, artist, album, words, music, wordsandmusic, copyright, copyright2, instructions ... and " + more + ' more (see basics).',
    );
    expect(problem.original).toBe(theirs.slice(0, 300) + '...(cut)');
  });

  it('an unknown property: the same, and a long name is cut', () => {
    const alphatex = '3.3.4{' + 'b'.repeat(3_000) + ' (1)} 3.3.4*3 |';
    const [theirs = ''] = alphaTabSays(alphatex);
    expect(theirs.startsWith("Unrecogized property '" + 'b'.repeat(3_000) + "', expected one of f,fo,vs,v,vw,s,p,tt,d,dd,su,")).toBe(true);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT212'], stage: 'semantic-error' }), 'AT212');
    expect(problem.message).toMatch(/^Unrecogized property 'b{40}\.\.\.\(cut\)', expected one of f, fo, vs, v, vw, s, p, tt, d, dd \.\.\. and \d+ more \(see basics\)\.$/);
  });
});

describe('row 6: :4 3.3 4 5.3 6.3 |', () => {
  it('alphaTab speaks of note kinds, the report of the missing string number', () => {
    const alphatex = ':4 3.3 4 5.3 6.3 |';
    const theirs = "Wrong note kind 'Articulation' for staff with note kind ''Fretted'. Do not mix incompatible staves and notes.";
    expect(alphaTabSays(alphatex)).toEqual([theirs]);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT218'], stage: 'semantic-error' }), 'AT218');
    expect(problem.message).toBe('The string number is missing. A fretted note is written fret.string, such as 4.3.');
    expect(problem.original).toBe(theirs);
    expect(textAt(alphatex, problem)).toBe('4');
    expectCheck(':4 3.3 4.3 5.3 6.3 |');
  });
});

describe('row 11: a fretted note on a staff for drums', () => {
  const theirs = "Wrong note kind 'Fretted' for staff with note kind ''Articulation'. Do not mix incompatible staves and notes.";
  const drums = '\\track ("Drums") { instrument percussion } ';

  it('a drum number with a duration, which alphaTab reads as a fret on a string', () => {
    const alphatex = drums + '36.4 38.4 36.4 38.4 |';
    expect(alphaTabSays(alphatex)).toEqual([theirs, theirs, theirs, theirs]);
    const [problem] = checked(alphatex).errors;
    expect(problem?.message).toBe('alphaTab reads 36.4 as fret 36 on string 4, and a staff for drums has no strings. For a drum with a duration write :4 36 or (36).4.');
    expect(problem?.see).toEqual(['percussion']);
    expect(problem?.original).toBe(theirs);
    expectCheck(drums + ':4 36 38 36 38 |');
    expectCheck(drums + '(36).4 (38).4 (36).4 (38).4 |');
  });

  it('a fretted note with its duration', () => {
    const [problem] = checked(drums + '3.3.4 38 36 38 |').errors;
    expect(problem?.message).toBe('A staff for drums has no strings, so a note cannot be written as fret.string here. Write a drum number, such as 36.');
    expect(problem?.see).toEqual(['percussion']);
  });

  it('a staff that a bare number in front made a staff for drums', () => {
    const alphatex = ':4 40 3.3 5.3 7.3 |';
    expect(alphaTabSays(alphatex)).toEqual([theirs, theirs, theirs]);
    const [problem] = checked(alphatex).errors;
    expect(problem?.message).toBe('An earlier note of this staff is a number without a string, which makes it a staff for drums. Write every fretted note as fret.string, such as 3.3.');
    expect(problem?.see).toEqual(['basics']);
  });
});

describe('row 7: :4 (3.3 4.4 5.3 | 3.3 4.3 |', () => {
  it('alphaTab points at the bar line where it stopped, the report at the bracket', () => {
    const alphatex = ':4 (3.3 4.4 5.3 | 3.3 4.3 |';
    const stopped = parse(alphatex).diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message, diagnostic.start?.offset]);
    expect(stopped).toEqual([
      [202, "Unexpected 'Pipe' token. Expected one of following: Number,String,Ident", 16],
      [206, 'Unexpected end of file. Group not closed.', 16],
    ]);
    const report = expectCheck(alphatex, { atErrors: ['AT202', 'AT206'], stage: 'syntax-error' });
    const group = only(report, 'AT206');
    expect(group.message).toBe('This "(" is never closed. Add the matching ")" where the group ends.');
    expect(group.original).toBe('Unexpected end of file. Group not closed.');
    expect(group.position).toEqual({ start: { line: 1, col: 4, offset: 3 }, end: { line: 1, col: 5, offset: 4 } });
    expect(group.excerpt).toBe('  1 | ' + alphatex + '\n    |    ^');
    // The bracket stands before the bar line, so the problem now comes first.
    expect(report.errors.map((problem) => problem.id)).toEqual(['AT206', 'AT202']);
    expect(only(report, 'AT202').message).toBe('"|" is not expected here. Expected: a number, a string or a name.');
    // The first syntax error is still the place where alphaTab stopped.
    expect(report).toMatchObject({ firstSyntaxError: { line: 1, col: 17, offset: 16 } });
    expectCheck(':4 (3.3 4.4 5.3) | 3.3 4.3 |', { errors: ['bar-too-short', 'bar-too-short'] });
  });

  it('a group that the text does close: alphaTab gave up inside it', () => {
    const alphatex = '(3.3.4 4.4.4) |';
    const report = expectCheck(alphatex, { atErrors: ['AT202', 'AT206'], stage: 'syntax-error' });
    const group = only(report, 'AT206');
    expect(group.message).toBe(
      'alphaTab stopped reading inside the group that opens with this "(", before it reached the closing ")". Something inside the group cannot be read: fix the other errors there first.',
    );
    expect(textAt(alphatex, group)).toBe('(');
    expect(only(report, 'AT202').message).toBe('"." is not expected here. Expected: a number, a string or a name.');
  });

  it('two groups open at the place where alphaTab stopped: each error gets its own bracket', () => {
    const alphatex = '\\track "T" {instrument (25 | 3.3 |';
    const groups = all(checked(alphatex)).filter((problem) => problem.id === 'AT206');
    expect(groups.map((problem) => [textAt(alphatex, problem), problem.message.slice(0, 26)])).toEqual([
      ['{', 'This "{" is never closed. '],
      ['(', 'This "(" is never closed. '],
    ]);
  });
});

describe('row 8: \\ts 4 and \\tempo "fast"', () => {
  it('alphaTab lists signatures without names, the report the real ones of \\ts', () => {
    const alphatex = '\\ts 4\n:4 3.3 4.3 5.3 6.3 |';
    const theirs = 'Error parsing arguments: no overload matched arguments (Number). Signatures:\n(common)\n(Number, Number)';
    expect(alphaTabSays(alphatex)).toEqual([theirs]);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT219'], stage: 'syntax-error' }), 'AT219');
    expect(problem.message).toBe('The arguments do not fit \\ts. It is written \\ts (common) or \\ts (numerator:number denominator:number).');
    expect(problem.original).toBe(theirs);
    expect(problem.see).toEqual(['\\ts']);
  });

  it('alphaTab drops the optional marks and the bad argument, the report marks what is optional in \\tempo', () => {
    const alphatex = '\\tempo "fast"\n:4 3.3 4.3 5.3 6.3 |';
    const theirs = 'Error parsing arguments: no overload matched arguments (). Signatures:\n(Number, String)\n(Number, String, Number, hide)';
    expect(alphaTabSays(alphatex)).toEqual([theirs]);
    const problem = only(expectCheck(alphatex, { atErrors: ['AT219'], stage: 'syntax-error' }), 'AT219');
    expect(problem.message).toBe(
      'The arguments do not fit \\tempo. It is written \\tempo (tempo:number label?:string) or \\tempo (tempo:number label:string position?:number hide?). A parameter with "?" may be left out.',
    );
    expect(problem.see).toEqual(['\\tempo']);
  });

  it('every form it names is valid when it is written out', () => {
    const notes = '\n:4 3.3 4.3 5.3 6.3 |';
    for (const tag of ['\\ts (common)', '\\ts (4 4)', '\\tempo (120)', '\\tempo (120 "fast")', '\\tempo (120 "fast" 0)', '\\tempo (120 "fast" 0 hide)']) expectCheck(tag + notes);
    expectCheck(':4 3.3{tu (3)} 3.3{tu (3)} 3.3{tu (3)} 4.3 5.3 |');
    expectCheck(':4 3.3{tu (3 2)} 3.3{tu (3 2)} 3.3{tu (3 2)} 4.3 5.3 |');
  });

  it('a property: too many arguments for tu', () => {
    const alphatex = '3.3.4{tu 3 2 9} 3.3.4*3 |';
    const [theirs = ''] = alphaTabSays(alphatex);
    expect(theirs).toBe('Error parsing arguments: unexpected additional arguments. Signatures:\n(Number)\n(Number, Number)');
    const problem = only(checked(alphatex), 'AT220');
    expect(problem.message).toBe('Too many arguments for tu. It is written tu (simple:3|5|6|7|9|10|12) or tu (numerator:number denominator:number).');
    expect(problem.see).toEqual(['tu']);
  });

  it('a property of a tag: the instrument of a track', () => {
    const alphatex = '\\track "T" {instrument}\n3.3.4*4 |';
    expect(alphaTabSays(alphatex)).toEqual(['Error parsing arguments: no overload matched arguments (). Signatures:\n(Number)\n(String|Ident)\n(percussion)']);
    const problem = only(checked(alphatex), 'AT219');
    expect(problem.message).toBe('The arguments do not fit instrument. It is written instrument (program:number) or instrument (programName:string) or instrument (percussion).');
  });

  it('every AT219 and AT220 of these texts finds its owner', () => {
    const owners: Readonly<Record<string, string>> = {
      '\\rc\n:4 3.3*4 |': '\\rc',
      '\\capo |': '\\capo',
      '\\ks H\n3.3.4*4 |': '\\ks',
      '\\ks (H)\n3.3.4*4 |': '\\ks',
      '\\ts (4)\n3.3.4*4 |': '\\ts',
      '\\chord\n3.3.4*4 |': '\\chord',
      '\\lyrics\n3.3.4*4 |': '\\lyrics',
      '\\section\n3.3.4*4 |': '\\section',
      '\\title\n3.3.4*4 |': '\\title',
      '\\track "T" {color}\n3.3.4*4 |': 'color',
      '\\staff {score "x"}\n3.3.4*4 |': 'score',
      '3.3.4{dy} 3.3.4*3 |': 'dy',
      '3.3.4{ch} 3.3.4*3 |': 'ch',
      '3.3.4{tempo} 3.3.4*3 |': 'tempo',
      '3.3.4{tu "a"} 3.3.4*3 |': 'tu',
      ':4{tu} 3.3*4 |': 'tu',
      '3.3.4{TU} 3.3.4*3 |': 'tu',
      '3.3{v 4.3': 'v',
    };
    for (const [alphatex, owner] of Object.entries(owners)) {
      const problems: Problem[] = all(checked(alphatex)).filter((problem) => problem.id === 'AT219' || problem.id === 'AT220');
      expect(problems.map((problem) => problem.see), alphatex).toEqual([[owner]]);
      expect(problems[0]?.original, alphatex).toContain('Signatures:\n');
    }
  });
});

describe('row 9: \\instrument "Kazoo" followed by :4 3.3 |', () => {
  const ours =
    'This staff has no strings, so a note cannot be written as fret.string here. A piano has no strings, and an instrument name that alphaTab does not know becomes a piano (an instrument-unknown warning says so). Write the notes as pitches, such as C4, or choose an instrument with strings.';

  it('alphaTab gives the range 1-0, the report says that the staff has no strings', () => {
    const alphatex = '\\instrument "Kazoo"\n:4 3.3 |';
    expect(alphaTabSays(alphatex)).toEqual(['Note string is out of range. Available range: 1-0']);
    const report = expectCheck(alphatex, { atErrors: ['AT208'], warnings: ['instrument-unknown'], stage: 'semantic-error' });
    const problem = only(report, 'AT208');
    expect(problem.message).toBe(ours);
    expect(problem.original).toBe('Note string is out of range. Available range: 1-0');
    expect(problem.see).toEqual(['instruments']);
  });

  it('the same for a piano under its real name, where no warning stands beside it', () => {
    const report = expectCheck('\\instrument "Acoustic Grand Piano"\n:4 3.3 |', { atErrors: ['AT208'], stage: 'semantic-error' });
    expect(only(report, 'AT208').message).toBe(ours);
  });

  it('what it says to write is valid', () => {
    expectCheck('\\instrument "Acoustic Grand Piano"\n:4 C4 C4 C4 C4 |');
    expectCheck('\\instrument "Acoustic Guitar Steel"\n:4 3.3 3.3 3.3 3.3 |');
  });

  it('a string number outside the real range of a guitar keeps alphaTab’s message', () => {
    const problem = only(expectCheck('3.9 |', { atErrors: ['AT208'], stage: 'semantic-error' }), 'AT208');
    expect(problem.message).toBe('Note string is out of range. Available range: 1-6');
    expect(problem).not.toHaveProperty('original');
    expect(problem.see).toEqual(['basics']);
  });
});

describe('alphaTab’s warnings and hints', () => {
  it('keep their text; a warning points to the basics and a hint to nothing', () => {
    const report = expectCheck('\\ts 4 4\n3.3.4*4 |');
    expect(report.warnings.map((problem) => [problem.id, problem.message, problem.original, problem.see])).toEqual([
      ['AT301', 'Metadata arguments should be wrapped into parenthesis.', undefined, ['basics']],
    ]);
  });
});
