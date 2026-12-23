import * as alphaTab from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import type { Finding } from '#dist/engine/check/problem.js';
import { onOpeningBrackets, reworded } from '#dist/engine/check/rewrite.js';
import { positionAt, sourceOf } from '#dist/engine/check/source.js';
import type { ProblemId } from '#dist/shapes.js';

/** A finding as alphaTab's diagnostic gives it: its own message, a range, no topics. */
function found(text: string, id: ProblemId, message: string, start: number, end = start + 1): Finding {
  const source = sourceOf(text);
  return { id, severity: 'error', message, position: { start: positionAt(source, start), end: positionAt(source, end) }, see: [] };
}

/** The finding as the report words it. */
function said(text: string, id: ProblemId, message: string, start: number, end = start + 1): Finding {
  return reworded(found(text, id, message, start, end), sourceOf(text));
}

// Messages of alphaTab 1.9.0, recorded from runs. tests/check/messages.test.ts checks that alphaTab still says them.
const drumNames = 'hand (hit),handhit,cymbal (hit),cymbalhit,snare (side stick) 3,snaresidestick3,snare (hit) 2,snarehit2,agogo tow (hit),agogotowhit,triangle (rnute),trianglernute';
const percussion = (value: string, names = drumNames) => "Unexpected percussion articulation value '" + value + "', expected: oneOf(" + names + ').';
const token = (name: string, expected: string) => "Unexpected '" + name + "' token. Expected one of following: " + expected;
const groupNotClosed = 'Unexpected end of file. Group not closed.';
const noOverload = (given: string, signatures: string) => 'Error parsing arguments: no overload matched arguments (' + given + '). Signatures:\n' + signatures;
const additional = (signatures: string) => 'Error parsing arguments: unexpected additional arguments. Signatures:\n' + signatures;
const tuning =
  "Unexpected tuning value 'H9', expected: <note><accidental><octave> where <note>=oneOf(67,68,69,70,71,65,66,99,100,101,102,103,97,98,35) <accidental>=oneOf(default,d,,forcenone,-,forcenatural,n,forcesharp,#,forcedoublesharp,##,x,forceflat,b,forcedoubleflat,bb), <octave>=number";

const fenceText = 'This is a markdown fence (```), not alphaTex. Remove the fence lines and send only the alphaTex text.';
const hashText = 'alphaTex has no # comments. Write a comment as // up to the end of the line, or as /* ... */.';
const commaText = 'alphaTex separates notes and values with spaces, not with commas. Write a space in place of every comma.';
const noteText = (written: string) => 'Unknown note text "' + written + '". A note is fret.string (3.3), a pitch (C4) or r for a rest.';

describe('row 1: an error on a markdown fence', () => {
  const text = '```alphatex\n3.3.4 |\n```';

  it('says to remove the fence, and keeps what alphaTab said', () => {
    expect(said(text, 'AT209', percussion('```alphatex'), 0, 11)).toEqual({
      ...found(text, 'AT209', fenceText, 0, 11),
      original: percussion('```alphatex'),
      see: ['basics'],
    });
    expect(said(text, 'AT209', percussion('```'), 20, 23).message).toBe(fenceText);
  });

  it('whatever the code of the error, and wherever in the fence the range starts', () => {
    expect(said(text, 'AT202', token('Ident', 'Number'), 0).message).toBe(fenceText);
    expect(said(text, 'AT001', 'Unexpected character', 1).message).toBe(fenceText);
    expect(said(text, 'AT001', 'Unexpected character', 2).message).toBe(fenceText);
    expect(said(text, 'AT001', 'Unexpected character', 22).message).toBe(fenceText);
  });

  it('not on two backticks, and not next to a fence', () => {
    expect(said('``a 3.3.4 |', 'AT209', percussion('``a'), 0, 3).message).toBe(noteText('``a'));
    expect(said(text, 'AT209', percussion('alphatex'), 3, 11).message).toBe(noteText('alphatex'));
    expect(said('x``` |', 'AT209', percussion('x'), 0, 1).message).toBe(noteText('x'));
  });

  it('not for a warning: a hint about a habit hangs only on an error', () => {
    const warning: Finding = { ...found(text, 'AT301', 'Metadata arguments should be wrapped into parenthesis.', 0), severity: 'warning' };
    expect(reworded(warning, sourceOf(text)).message).toBe('Metadata arguments should be wrapped into parenthesis.');
  });
});

describe('row 2: an error on #', () => {
  it('says that alphaTex has no # comments and how a comment is written', () => {
    const text = '# riff\n3.3.4 |';
    expect(said(text, 'AT209', percussion('#'), 0, 1)).toEqual({ ...found(text, 'AT209', hashText, 0, 1), original: percussion('#'), see: ['basics'] });
  });

  it('inside braces a # that starts a value is told to be quoted', () => {
    const quotes = (value: string) => 'A value that starts with # needs quotes: write "' + value + '" instead of ' + value + '.';
    const text = '\\track "G" { color #FF0000 } 3.3.1 |';
    expect(said(text, 'AT205', "Unrecognized property '#FF0000'.", 19, 26)).toMatchObject({ message: quotes('#FF0000'), see: ['basics'] });
    expect(said('\\track "G" { color #F00} 3.3.1 |', 'AT219', 'x', 19).message).toBe(quotes('#F00'));
    expect(said('\\track "G" { color (#F00) } 3.3.1 |', 'AT219', 'x', 20).message).toBe(quotes('#F00'));
    expect(said('3.3.1 { txt #' + 'x'.repeat(100) + ' }', 'AT205', 'x', 12).message.length).toBeLessThan(170);
    // A # with a space after it is a comment there as well, and outside braces it always is one.
    expect(said('\\track "G" { mute # silent\n } 3.3.1 |', 'AT205', 'x', 18).message).toBe(hashText);
    expect(said('#riff\n3.3.4 |', 'AT209', percussion('#riff'), 0).message).toBe(hashText);
  });

  it('only when the range starts on the #: the word after it is unknown note text, and so is C#4', () => {
    expect(said('# riff\n3.3.4 |', 'AT209', percussion('riff'), 2, 6).message).toBe(noteText('riff'));
    expect(said(':4 X#4 |', 'AT209', percussion('x#4'), 3, 6).message).toBe(noteText('X#4'));
  });
});

describe('row 3: a comma between notes', () => {
  it('AT202 whose range holds a comma: notes are separated by spaces', () => {
    const text = ':4 3.3, 4.3 |';
    expect(said(text, 'AT202', token('Ident', 'Number'), 5, 7)).toEqual({ ...found(text, 'AT202', commaText, 5, 7), original: token('Ident', 'Number'), see: ['basics'] });
  });

  it('a comma that stands alone comes as AT209, and gets the same message', () => {
    expect(said(':4 3.3 , 4.3 |', 'AT209', percussion(',', ''), 7, 8).message).toBe(commaText);
  });

  it('not without a comma in the range, not for a comma next to the range, and not for one in a string', () => {
    expect(said(':4 3.3 } 4.3, |', 'AT202', token('RBrace', 'Number'), 7, 8).message).not.toBe(commaText);
    expect(said(':4 3.3, 4.3 |', 'AT202', token('Ident', 'Number'), 3, 6).message).not.toBe(commaText);
    expect(said('\\clef "a,b" 3.3.4 |', 'AT209', "Unexpected clef value 'a,b', expected: neutral,c3", 6, 11).message).not.toBe(commaText);
    expect(said("\\clef 'a,b' 3.3.4 |", 'AT209', "Unexpected clef value 'a,b', expected: neutral,c3", 6, 11).message).not.toBe(commaText);
  });

  it('not for another code', () => {
    expect(said(':4 3.3, 4.3 |', 'AT218', "Wrong note kind 'Pitched'", 5, 7).message).toBe("Wrong note kind 'Pitched'");
  });
});

describe('row 4: note text that alphaTab takes for a drum name', () => {
  it('on a staff that is not percussion: unknown note text, written as in the score, without the drum names', () => {
    const text = ':4 H4 C4 |';
    expect(said(text, 'AT209', percussion('h4'), 3, 5)).toEqual({ ...found(text, 'AT209', noteText('H4'), 3, 5), original: percussion('h4'), see: ['basics'] });
  });

  it('on a percussion staff the message stays, and points to the percussion topic', () => {
    const inTrack = '\\track "D" {instrument percussion}\n:4 Snare Foo |';
    expect(said(inTrack, 'AT209', percussion('foo', 'boom'), 44, 47)).toEqual({ ...found(inTrack, 'AT209', percussion('foo', 'boom'), 44, 47), see: ['percussion'] });
    const asTag = '\\instrument Percussion\n:4 Foo |';
    expect(said(asTag, 'AT209', percussion('foo', 'boom'), 26, 29).message).toBe(percussion('foo', 'boom'));
    const named = '\\articulation ("Kick" 36)\n:4 Foo |';
    expect(said(named, 'AT209', percussion('foo', 'kick'), 29, 32).message).toBe(percussion('foo', 'kick'));
  });

  it('what an earlier track is does not count: only the text since the last \\track tag', () => {
    const text = '\\track "D" {instrument percussion}\n:4 Snare |\n\\track "G"\n:4 H4 |';
    expect(said(text, 'AT209', percussion('h4'), 60, 62).message).toBe(noteText('H4'));
    const upper = '\\track "D" {instrument percussion}\n:4 Snare |\n\\TRACK "G"\n:4 H4 |';
    expect(said(upper, 'AT209', percussion('h4'), 60, 62).message).toBe(noteText('H4'));
  });

  it('the word in a string, in a comment or after the place does not make a percussion staff', () => {
    expect(said('\\title "percussion"\n:4 H4 |', 'AT209', percussion('h4'), 23, 25).message).toBe(noteText('H4'));
    expect(said('// percussion\n:4 H4 |', 'AT209', percussion('h4'), 17, 19).message).toBe(noteText('H4'));
    expect(said(':4 H4 | \\instrument percussion', 'AT209', percussion('h4'), 3, 5).message).toBe(noteText('H4'));
  });

  it('quotes long note text only up to 40 characters', () => {
    const text = ':4 ' + 'H'.repeat(5_000) + ' |';
    expect(said(text, 'AT209', percussion('h'.repeat(5_000)), 3, 5_003).message).toBe(noteText('H'.repeat(40) + '...(cut)'));
  });

  it('not for another AT209', () => {
    const duration = "Unexpected duration value '3', expected: -4, -2, 1, 2, 4, 8, 16, 32, 64, 128 or 256";
    expect(said(':3 3.3 |', 'AT209', duration, 1, 2)).toEqual({ ...found(':3 3.3 |', 'AT209', duration, 1, 2), see: ['durations'] });
    expect(said(':3 3.3 |', 'AT208', percussion('3'), 1, 2).message).not.toBe(noteText('3'));
  });
});

describe('row 5: names of tokens, character codes and long lists', () => {
  it('a token name becomes the character itself', () => {
    const text = ':4 3.3 } 4.3 | 5.9 |';
    expect(said(text, 'AT202', token('RBrace', 'Number,String,Ident'), 7, 8)).toEqual({
      ...found(text, 'AT202', '"}" is not expected here. Expected: a number, a string or a name.', 7, 8),
      original: token('RBrace', 'Number,String,Ident'),
      see: ['basics'],
    });
    expect(said(text, 'AT202', token('Pipe', 'Number,String'), 13).message).toBe('"|" is not expected here. Expected: a number or a string.');
    expect(said(text, 'AT202', token('Ident', 'Number'), 3, 6).message).toBe('A name is not expected here. Expected: a number.');
    expect(said(text, 'AT202', token('LParen', 'LBrace,RParen,Dot,Colon'), 3).message).toBe('"(" is not expected here. Expected: "{", ")", "." or ":".');
  });

  it('has words for every token alphaTab can name, and leaves a name it does not know as it is', () => {
    const { AlphaTexNodeType } = alphaTab.importer.alphaTex;
    const names = Object.keys(AlphaTexNodeType).filter((key) => Number.isNaN(Number(key)) && Number(AlphaTexNodeType[key as keyof typeof AlphaTexNodeType]) < 200);
    expect(names.length).toBe(19);
    for (const name of names) {
      const { message } = said('3.3.4 |', 'AT202', token(name, name), 0);
      expect(message, name).not.toContain(name);
      expect(message, name).toMatch(/ not expected here\. Expected: .+\.$/);
    }
    expect(said('3.3.4 |', 'AT202', token('Sparkle', 'Number,Sparkle'), 0).message).toBe('Sparkle is not expected here. Expected: a number or Sparkle.');
  });

  it('the character codes of a tuning error become plain words about note names', () => {
    const text = '\\tuning (E4 B3 H9 D3 A2 E2)\n3.3.4 |';
    expect(said(text, 'AT209', tuning, 15, 17)).toEqual({
      ...found(
        text,
        'AT209',
        'Unknown tuning value "H9". A string is tuned to a note name (C, D, E, F, G, A or B), then # or b if needed, then the octave number: E4, F#2, Bb3.',
        15,
        17,
      ),
      original: tuning,
      see: ['\\tuning'],
    });
  });

  it('a list of more than ten values is cut to ten, with the topic that holds the rest', () => {
    const names = Array.from({ length: 71 }, (_, index) => 'tag' + (index + 1));
    const unknownTag = "Unrecognized metadata 'foo', expected one of: " + names.join(',');
    expect(said('\\foo (1)', 'AT204', unknownTag, 0, 4)).toEqual({
      ...found('\\foo (1)', 'AT204', "Unrecognized metadata 'foo', expected one of: " + names.slice(0, 10).join(', ') + ' ... and 61 more (see basics).', 0, 4),
      original: unknownTag.slice(0, 300) + '...(cut)',
      see: ['basics'],
    });
    const unknownProperty = "Unrecogized property 'foo', expected one of " + names.slice(0, 11).join(',');
    expect(said('3.3{foo}', 'AT212', unknownProperty, 4, 7).message).toBe("Unrecogized property 'foo', expected one of " + names.slice(0, 10).join(', ') + ' ... and 1 more (see basics).');
  });

  it('also the drum names of a percussion staff, which stand in oneOf(...)', () => {
    const text = '\\track "D" {instrument percussion}\n:4 Foo |';
    expect(said(text, 'AT209', percussion('foo'), 38, 41).message).toBe(
      "Unexpected percussion articulation value 'foo', expected: hand (hit), handhit, cymbal (hit), cymbalhit, snare (side stick) 3, snaresidestick3, snare (hit) 2, snarehit2, agogo tow (hit), agogotowhit ... and 2 more (see percussion).",
    );
  });

  it('a list of ten or fewer stays as alphaTab wrote it', () => {
    const duration = "Unexpected duration value '3', expected: -4, -2, 1, 2, 4, 8, 16, 32, 64, 128 or 256";
    expect(said(':3 3.3 |', 'AT209', duration, 1, 2).message).toBe(duration);
    const clef = "Unexpected clef value 'x', expected: neutral,c3,c4,f4,g2,n,alto,tenor,bass,treble";
    expect(said('\\clef x', 'AT209', clef, 6, 7)).toEqual({ ...found('\\clef x', 'AT209', clef, 6, 7), see: ['\\clef'] });
    expect(said(':4 Foo |', 'AT209', percussion('foo', ''), 3, 6).original).toBe(percussion('foo', ''));
  });

  it('a message that expects something else than a list stays as it is', () => {
    const pitch = "Invalid pitch value 'H5', expected format like 'C5' or 'G4'";
    expect(said('3.3{x H5}', 'AT209', pitch, 6, 8)).toEqual({ ...found('3.3{x H5}', 'AT209', pitch, 6, 8), see: ['basics'] });
  });

  it('a hint has no topic, so its list is cut without one', () => {
    const hint: Finding = { ...found('3.3.4 |', 'AT400', "Unexpected x value 'a', expected: 1,2,3,4,5,6,7,8,9,10,11,12", 0), severity: 'warning' };
    expect(reworded(hint, sourceOf('3.3.4 |'))).toMatchObject({ message: "Unexpected x value 'a', expected: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 ... and 2 more.", see: [] });
  });

  it('a long written value inside alphaTab’s message is cut to 40 characters', () => {
    const name = 'b'.repeat(3_000);
    const message = "Unrecogized property '" + name + "', expected one of f,fo,vs";
    expect(said('3.3{' + name + '}', 'AT212', message, 4, 3_004).message).toBe("Unrecogized property '" + 'b'.repeat(40) + "...(cut)', expected one of f,fo,vs");
    const quoteInside = "Unexpected clef value 'it's', expected: neutral,c3";
    expect(said('\\clef "it\'s"', 'AT209', quoteInside, 6, 12).message).toBe(quoteInside);
  });
});

describe('row 6: a bare number on a fretted staff', () => {
  const wrongKind = "Wrong note kind 'Articulation' for staff with note kind ''Fretted'. Do not mix incompatible staves and notes.";

  it('says that the string number is missing, with the written fret in the example', () => {
    const text = ':4 3.3 4 5.3 12 |';
    expect(said(text, 'AT218', wrongKind, 7, 8)).toEqual({
      ...found(text, 'AT218', 'The string number is missing. A fretted note is written fret.string, such as 4.3.', 7, 8),
      original: wrongKind,
      see: ['basics'],
    });
    expect(said(text, 'AT218', wrongKind, 13, 15).message).toContain('such as 12.3.');
  });

  it('uses the example 4.3 when what is written is not a small number', () => {
    expect(said(':4 3.3 Kick 5.3 |', 'AT218', wrongKind, 7, 11).message).toContain('such as 4.3.');
    expect(said(':4 3.3 1234 5.3 |', 'AT218', wrongKind, 7, 11).message).toContain('such as 4.3.');
  });

  it('not for another mix of note kinds', () => {
    const other = "Wrong note kind 'Fretted' for staff with note kind ''Pitched'. Do not mix incompatible staves and notes.";
    expect(said('C4.4 3.3.4 |', 'AT218', other, 5, 8)).toEqual({ ...found('C4.4 3.3.4 |', 'AT218', other, 5, 8), see: ['basics'] });
    expect(said('C4.4 3.3.4 |', 'AT209', wrongKind, 5, 8).message).toBe(wrongKind);
  });
});

describe('row 10: a drum name that is not known yet', () => {
  it('only for the error about a drum name, whatever else says the same or stands at a drum name', () => {
    const text = '\\track { instrument percussion } KickHit.4 |';
    const at = text.indexOf('KickHit');
    const message = (id: ProblemId, theirs: string) => said(text, id, theirs, at, at + 7).message;
    expect(message('AT209', percussion('KickHit', ''))).toContain('is only known after the tag');
    expect(message('AT208', percussion('KickHit', ''))).not.toContain('is only known after the tag');
    expect(message('AT209', "Unexpected duration value 'KickHit', expected: 1")).not.toContain('is only known after the tag');
  });
});

describe('row 11: a fretted note on a staff for drums', () => {
  const fretted = "Wrong note kind 'Fretted' for staff with note kind ''Articulation'. Do not mix incompatible staves and notes.";
  const drums = '\\track { instrument percussion } ';
  const at = drums.length;
  const message = (written: string, code: ProblemId = 'AT218', theirs = fretted) => said(drums + written, code, theirs, at, at + 2).message;

  it('names the drum and the duration that are written', () => {
    expect(message('36.4 |')).toContain('write :4 36 or (36).4.');
    expect(message('42.16{f} |')).toContain('write :16 42 or (42).16.');
    expect(message('36.4')).toContain('write :4 36 or (36).4.');
  });

  it('a third number, or no number at all, is no duration of a drum', () => {
    for (const written of ['3.3.4 |', '12.3.16 |', '-.3 |', 'x.3 |', '36 |']) expect(message(written), written).toContain('has no strings, so a note cannot be written as fret.string here');
  });

  it('not for another code or another mix of kinds', () => {
    expect(message('36.4 |', 'AT208')).toBe(fretted);
    for (const other of [fretted.replace('Fretted', 'Pitched'), fretted.replace('Articulation', 'Pitched')]) expect(message('36.4 |', 'AT218', other)).toBe(other);
  });
});

describe('row 7: a group that is not closed', () => {
  const neverClosed = (open: string, close: string) => 'This "' + open + '" is never closed. Add the matching "' + close + '" where the group ends.';
  const stoppedInside = (open: string, close: string) =>
    'alphaTab stopped reading inside the group that opens with this "' + open + '", before it reached the closing "' + close + '". Something inside the group cannot be read: fix the other errors there first.';

  it('moves from the place where alphaTab stopped to the bracket that is never closed, and names it', () => {
    const text = ':4 (3.3 4.4 5.3 | 3.3 4.3 |';
    const source = sourceOf(text);
    const [moved] = onOpeningBrackets([found(text, 'AT206', groupNotClosed, 16, 16)], source);
    expect(moved).toEqual(found(text, 'AT206', groupNotClosed, 3, 4));
    expect(reworded(moved as Finding, source)).toEqual({ ...found(text, 'AT206', neverClosed('(', ')'), 3, 4), original: groupNotClosed, see: ['basics'] });
  });

  it('names a brace as a brace', () => {
    const text = '3.3.4 { |';
    const source = sourceOf(text);
    const [moved] = onOpeningBrackets([found(text, 'AT206', groupNotClosed, 8, 8)], source);
    expect(moved?.position?.start.offset).toBe(6);
    expect(reworded(moved as Finding, source).message).toBe(neverClosed('{', '}'));
  });

  it('says something else when the bracket is closed later: alphaTab gave up inside the group', () => {
    const text = '(3.3.4 4.4.4) |';
    const source = sourceOf(text);
    const [moved] = onOpeningBrackets([found(text, 'AT206', groupNotClosed, 4, 4)], source);
    expect(moved).toEqual(found(text, 'AT206', groupNotClosed, 0, 1));
    expect(reworded(moved as Finding, source).message).toBe(stoppedInside('(', ')'));
  });

  it('gives each of several errors at one place its own bracket, from the inside out', () => {
    const text = '\\track "T" {instrument (25 | 3.3 |';
    const source = sourceOf(text);
    const moved = onOpeningBrackets([found(text, 'AT206', groupNotClosed, 34, 34), found(text, 'AT206', groupNotClosed, 34, 34), found(text, 'AT206', groupNotClosed, 34, 34)], source);
    expect(moved.map((finding) => finding.position?.start.offset)).toEqual([23, 11, 34]);
    expect(moved.map((finding) => reworded(finding, source).message)).toEqual([neverClosed('(', ')'), neverClosed('{', '}'), groupNotClosed]);
  });

  it('counts the errors of each place on their own', () => {
    const text = '(3.3 {v 4.3 | (5.3 |';
    const moved = onOpeningBrackets([found(text, 'AT206', groupNotClosed, 12, 12), found(text, 'AT206', groupNotClosed, 20, 20), found(text, 'AT206', groupNotClosed, 12, 12)], sourceOf(text));
    expect(moved.map((finding) => finding.position?.start.offset)).toEqual([5, 14, 0]);
  });

  it('leaves alone an error with no open bracket before it, one without a place, and every other error', () => {
    const text = '3.3.4 | (4.3) |';
    const source = sourceOf(text);
    const nowhere: Finding = { id: 'AT206', severity: 'error', message: groupNotClosed, see: [] };
    const findings = [found(text, 'AT206', groupNotClosed, 4, 4), nowhere, found(text, 'AT202', token('Pipe', 'Number'), 9), found(text, 'bar-too-short', 'short', 9)];
    expect(onOpeningBrackets(findings, source)).toEqual(findings);
    expect(reworded(nowhere, source)).toEqual({ ...nowhere, see: ['basics'] });
    expect(reworded(found(text, 'AT206', groupNotClosed, 4, 4), source).message).toBe(groupNotClosed);
  });

  it('does not take another error on a bracket for an unclosed group', () => {
    expect(said('(3.3 |', 'AT203', 'Unexpected end of file.', 0).message).toBe('Unexpected end of file.');
  });
});

describe('rows 8: arguments that do not fit', () => {
  const optional = ' A parameter with "?" may be left out.';

  it('names the tag and gives its real signatures', () => {
    const text = '\\ts 4\n:4 3.3 4.3 5.3 6.3 |';
    const message = noOverload('Number', '(common)\n(Number, Number)');
    expect(said(text, 'AT219', message, 4, 5)).toEqual({
      ...found(text, 'AT219', 'The arguments do not fit \\ts. It is written \\ts (common) or \\ts (numerator:number denominator:number).', 4, 5),
      original: message,
      see: ['\\ts'],
    });
  });

  it('marks the optional parameters, which alphaTab’s own list does not', () => {
    const text = '\\tempo "fast"\n:4 3.3 4.3 5.3 6.3 |';
    const message = noOverload('', '(Number, String)\n(Number, String, Number, hide)');
    const { message: ours, see } = said(text, 'AT219', message, 7, 7);
    expect(ours).toBe('The arguments do not fit \\tempo. It is written \\tempo (tempo:number label?:string) or \\tempo (tempo:number label:string position?:number hide?).' + optional);
    expect(see).toEqual(['\\tempo']);
  });

  it('a text without its quotes: the word is given with them', () => {
    const quotes = ' A text needs quotes here: write "red" instead of red.';
    const message = noOverload('', '(String)');
    const said219 = (text: string, start: number) => said(text, 'AT219', message, start, start).message;
    expect(said219('\\track ("T") { color red } 3.3.1 |', 21)).toBe('The arguments do not fit color. It is written color (colorCode:string).' + quotes);
    expect(said219('\\track ("T") { color (red) } 3.3.1 |', 21)).toContain(quotes);
    // Nothing written, a number, or a tag whose first argument is no text.
    expect(said219('\\track ("T") { color } 3.3.1 |', 21)).not.toContain('quotes');
    expect(said219('\\track ("T") { color 7 } 3.3.1 |', 21)).not.toContain('quotes');
    expect(said('\\tempo fast 3.3.1 |', 'AT219', noOverload('', '(Number, String)\n(Number, String, Number, hide)'), 7, 7).message).not.toContain('quotes');
    expect(said('\\track ("T") { color "a" b } 3.3.1 |', 'AT220', additional('(String)'), 25, 26).message).toBe('Too many arguments for color. It is written color (colorCode:string).');
  });

  it('a property in braces is found by its name, also behind other properties and in the braces of a tag', () => {
    const beat = '3.3.4{v f tu 3 2 9} |';
    expect(said(beat, 'AT220', additional('(Number)\n(Number, Number)'), 17, 18)).toMatchObject({
      message: 'Too many arguments for tu. It is written tu (simple:3|5|6|7|9|10|12) or tu (numerator:number denominator:number).',
      see: ['tu'],
    });
    const track = '\\track "T" {instrument "a" "b" 3}\n3.3.4 |';
    expect(said(track, 'AT220', additional('(Number)\n(String|Ident)\n(percussion)'), 27, 32)).toMatchObject({
      message: 'Too many arguments for instrument. It is written instrument (program:number) or instrument (programName:string) or instrument (percussion).',
      see: ['instrument'],
    });
    const empty = '3.3.4{TU} |';
    expect(said(empty, 'AT219', noOverload('', '(Number)\n(Number, Number)'), 8, 8).see).toEqual(['tu']);
    const noParameters = '3.3{v 4.3';
    expect(said(noParameters, 'AT220', additional('()'), 6, 9).message).toBe('Too many arguments for v. It is written v.');
  });

  it('the place may lie inside the parentheses of a tag, which no brace surrounds', () => {
    const text = '\\ts (4 4 4)\n3.3.4 |';
    expect(said(text, 'AT220', additional('(common)\n(Number, Number)'), 9, 10).see).toEqual(['\\ts']);
  });

  it('the range may be the whole list in parentheses', () => {
    expect(said('\\ts (4)\n3.3.4 |', 'AT219', noOverload('Number', '(common)\n(Number, Number)'), 4, 7).see).toEqual(['\\ts']);
    expect(said('3.3.4{tu (3 2 1)} |', 'AT220', additional('(Number)\n(Number, Number)'), 9, 16).see).toEqual(['tu']);
  });

  it('a name in a string or a comment is not the owner', () => {
    const one = '(Number)';
    expect(said('\\capo /* \\rc */ x\n3.3.4 |', 'AT219', noOverload('Ident', one), 16, 17).see).toEqual(['\\capo']);
    expect(said('\\capo "\\rc" x\n3.3.4 |', 'AT220', additional(one), 12, 13).see).toEqual(['\\capo']);
  });

  it('keeps alphaTab’s text when no name before the place has signatures of that shape', () => {
    const message = noOverload('Number', '(common)\n(Number, Number)');
    const kept = (text: string, start: number) => expect(said(text, 'AT219', message, start), text).toEqual({ ...found(text, 'AT219', message, start), see: ['basics'] });
    kept('\\capo 4\n3.3.4 |', 6);
    kept('\\nosuchtag 4\n3.3.4 |', 11);
    kept('4 3.3.4 |', 0);
    // Outside braces a bare word is not a tag, and inside braces a tag before the brace is not a property.
    kept('ts 4\n3.3.4 |', 3);
    kept('\\ts {zz 4}', 9);
    // The owner is looked for in the 200 characters before the place.
    kept('\\ts' + ' '.repeat(300) + '4', 303);
    expect(said('\\ts' + ' '.repeat(150) + '4', 'AT219', message, 153).see).toEqual(['\\ts']);
  });

  it('keeps alphaTab’s text when its list of signatures cannot be read, or the error has no place', () => {
    const odd = 'Error parsing arguments: something new.';
    expect(said('\\ts 4', 'AT219', odd, 4).message).toBe(odd);
    const nowhere: Finding = { id: 'AT219', severity: 'error', message: noOverload('Number', '(common)\n(Number, Number)'), see: [] };
    expect(reworded(nowhere, sourceOf('\\ts 4'))).toEqual({ ...nowhere, see: ['basics'] });
  });
});

describe('row 9: a string on a staff that has none', () => {
  it('says why a staff has no strings and what to write instead', () => {
    const text = '\\instrument "Kazoo"\n:4 3.3 |';
    const message = 'Note string is out of range. Available range: 1-0';
    expect(said(text, 'AT208', message, 25, 26)).toEqual({
      ...found(
        text,
        'AT208',
        'This staff has no strings, so a note cannot be written as fret.string here. A piano has no strings, and an instrument name that alphaTab does not know becomes a piano (an instrument-unknown warning says so). Write the notes as pitches, such as C4, or choose an instrument with strings.',
        25,
        26,
      ),
      original: message,
      see: ['instruments'],
    });
  });

  it('a string number outside a real range keeps alphaTab’s message', () => {
    const message = 'Note string is out of range. Available range: 1-6';
    expect(said('3.9 |', 'AT208', message, 2, 3)).toEqual({ ...found('3.9 |', 'AT208', message, 2, 3), see: ['basics'] });
    expect(said('3.9 |', 'AT207', 'Available range: 1-0', 2, 3).message).toBe('Available range: 1-0');
  });
});

describe('the topics of an alphaTab problem that no row rewrites', () => {
  const see = (id: ProblemId, message: string) => said('3.3.4 |', id, message, 0).see;

  it('come from its code', () => {
    expect(see('AT200', 'Missing multiplier')).toEqual(['durations']);
    expect(see('AT201', 'Missing duration')).toEqual(['durations']);
    expect(see('AT202', 'x')).toEqual(['basics']);
    expect(see('AT399', 'x')).toEqual(['basics']);
    expect(see('AT400', 'x')).toEqual([]);
    expect(see('AT999', 'x')).toEqual([]);
  });

  it('and for a wrong value from what kind of value it is', () => {
    expect(see('AT209', "Unexpected duration value '3', expected: 1")).toEqual(['durations']);
    expect(see('AT209', "Unexpected default tuplet value '4', expected: 3, 5, 6, 7, 9, 10, 11 or 12")).toEqual(['tu']);
    expect(see('AT209', "Unexpected tuning value 'x'")).toEqual(['\\tuning']);
    expect(see('AT209', "Unexpected time signature value 'x', expected: common or two numbers")).toEqual(['\\ts']);
    expect(see('AT209', "Unexpected triplet feel value 'x', expected: none")).toEqual(['\\tf']);
    expect(see('AT209', "Unexpected articulation value '999', expected: oneOf(38,42).")).toEqual(['percussion']);
    expect(see('AT209', "Unexpected chord value 'y', expected: 'x'")).toEqual(['basics']);
    expect(see('AT211', "Unexpected duration value '3'")).toEqual(['basics']);
  });
});

describe('what is never changed, and what is always bounded', () => {
  it('a problem of our own rules keeps its message and its topics', () => {
    const own = found('3.3.4 |', 'bar-too-short', "Unexpected 'Pipe' token. Expected one of following: Number", 0);
    expect(reworded({ ...own, see: ['durations'] }, sourceOf('3.3.4 |'))).toEqual({ ...own, see: ['durations'] });
  });

  it('has the original exactly when the message is not alphaTab’s own', () => {
    expect(said('3.9 |', 'AT208', 'Note string is out of range. Available range: 1-6', 2)).not.toHaveProperty('original');
    expect(said('3.9 |', 'AT208', 'Note string is out of range. Available range: 1-0', 2)).toHaveProperty('original');
  });

  it('cuts any message at 1,500 characters and the original at 300', () => {
    const long = 'x'.repeat(5_000);
    const own = reworded(found('3.3.4 |', 'checker-failure', long, 0), sourceOf('3.3.4 |'));
    expect(own.message).toBe('x'.repeat(1_500) + '...(cut)');
    expect(own).not.toHaveProperty('original');
    const theirs = reworded(found('3.3.4 |', 'AT299', long, 0), sourceOf('3.3.4 |'));
    expect(theirs.message).toBe('x'.repeat(1_500) + '...(cut)');
    expect(theirs.original).toBe('x'.repeat(300) + '...(cut)');
  });

  it('a written value that imitates alphaTab’s wording cannot reshape a sentence of ours', () => {
    // A string in the place of a note. It is short enough to be quoted whole.
    const imitation = `"', expected: 1,2,3,4,5,6,7,8,9,10,11"`;
    const text = ':4 ' + imitation + ' |';
    expect(said(text, 'AT209', percussion(imitation.slice(1, -1)), 3, 3 + imitation.length).message).toBe(noteText(imitation));
  });

  it('a message of alphaTab that names no written value in quotes stays as it is', () => {
    const unquoted = "Unexpected value x', expected: 1,2,3,4,5,6,7,8,9,10,11,12";
    expect(said('3.3.4 |', 'AT299', unquoted, 0)).toEqual({ ...found('3.3.4 |', 'AT299', unquoted, 0), see: ['basics'] });
  });

  it('arguments that do not fit, in a message without a list of signatures, keep alphaTab’s words', () => {
    const bare = 'Error parsing arguments: no overload matched arguments (Number).';
    expect(said('\\ts 4\n3.3.4 |', 'AT219', bare, 4)).toEqual({ ...found('\\ts 4\n3.3.4 |', 'AT219', bare, 4), see: ['basics'] });
  });

  it('copes with a range at the very end of the text and with one that is empty', () => {
    expect(said(':4 H4', 'AT209', percussion('h4'), 5, 5).message).toBe(noteText(''));
    expect(said('', 'AT203', 'Unexpected end of file.', 0, 0).message).toBe('Unexpected end of file.');
  });
});
