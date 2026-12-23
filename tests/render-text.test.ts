import { describe, expect, it } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import type { ParsedReport, PngImage, RenderNote, RenderResult, UnparsedReport } from '#dist/shapes.js';
import { notParsedText, renderText } from '#dist/tools/render-text.js';
import { reportText } from '#dist/tools/report-text.js';

type Rendered = Extract<RenderResult, { kind: 'rendered' }>;

function parsedReport(alphatex: string): ParsedReport {
  const report = check(alphatex);
  if (report.stage !== 'parsed') throw new Error('alphaTab did not parse ' + JSON.stringify(alphatex));
  return report;
}

function image(firstBar: number, lastBar: number): PngImage {
  return { base64: 'AAAA', width: 900, height: 500, firstBar, lastBar };
}

const bar = ':4 3.3 4.3 5.3 6.3';
const guitar = (bars: number) => '\\title "Riff"\n\\track "Guitar"\n' + Array.from({ length: bars }, () => bar).join(' |\n');
const band = (names: readonly string[]) => names.map((name) => '\\track "' + name + '"\n' + bar + ' | ' + bar).join('\n');

function rendered(report: ParsedReport, part: Partial<Rendered> = {}): Rendered {
  const totalBars = report.summary.bars;
  return { kind: 'rendered', images: [image(1, totalBars)], tracks: report.summary.tracks.map((_, index) => index + 1), firstBar: 1, lastBar: totalBars, totalBars, continuation: null, notes: [], report, ...part };
}

const lines = (result: Rendered) => renderText(result).split('\n');

describe('the text of a rendered score', () => {
  it('the worked example of the specification: a long score of which the first part is shown', () => {
    const report = parsedReport(guitar(40));
    const result = rendered(report, { images: [image(1, 21)], lastBar: 21, continuation: { startBar: 22, barCount: null } });
    expect(renderText(result)).toBe(
      [
        'Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 21 of 40, track 1 (Guitar), 1 image.',
        'More bars follow. Call alphatex_render again with startBar 22.',
        'VALID: 0 errors, 0 warnings. 1 track (Guitar), 40 bars, 4/4.',
      ].join('\n'),
    );
  });

  it('a whole score: no hint, and of the report only its first line', () => {
    const report = parsedReport(guitar(2));
    expect(renderText(rendered(report))).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 2 of 2, track 1 (Guitar), 1 image.\nVALID: 0 errors, 0 warnings. 1 track (Guitar), 2 bars, 4/4.');
    expect(reportText(report).split('\n')[0]).toBe('VALID: 0 errors, 0 warnings. 1 track (Guitar), 2 bars, 4/4.');
  });

  it('one bar is "bar", and a track without a name is "unnamed"', () => {
    const report = parsedReport(bar);
    expect(lines(rendered(report))[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bar 1 of 1, track 1 (unnamed), 1 image.');
    const later = rendered(parsedReport(guitar(9)), { images: [image(7, 7)], firstBar: 7, lastBar: 7 });
    expect(lines(later)[0]).toContain(': bar 7 of 9, ');
  });

  it('several images: how many, and the bars of each', () => {
    const report = parsedReport(guitar(64));
    const result = rendered(report, { images: [image(1, 21), image(22, 45), image(46, 46)], lastBar: 46, continuation: { startBar: 47, barCount: null } });
    expect(lines(result)[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 46 of 64, track 1 (Guitar), 3 images (bars 1 to 21, 22 to 45, 46).');
  });

  it('all tracks of a score with several: how many, and their names', () => {
    const report = parsedReport(band(['Guitar', 'Bass', 'Drums']));
    expect(lines(rendered(report))[0]).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 2 of 2, all 3 tracks (Guitar, Bass, Drums), 1 image.');
  });

  it('a selection of tracks: their numbers, how many the score has, and their names', () => {
    const report = parsedReport(band(['Guitar', 'Bass', 'Drums']));
    expect(lines(rendered(report, { tracks: [2] }))[0]).toContain(', track 2 of 3 (Bass), ');
    expect(lines(rendered(report, { tracks: [1, 3] }))[0]).toContain(', tracks 1 and 3 of 3 (Guitar, Drums), ');
  });

  it('names five tracks at most and counts the rest, so that the line does not grow with the score', () => {
    const report = parsedReport(band(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']));
    expect(lines(rendered(report))[0]).toContain(', all 8 tracks (A, B, C, D, E and 3 more), ');
    expect(lines(rendered(report, { tracks: [1, 2, 3, 4, 5, 6, 8] }))[0]).toContain(', tracks 1, 2, 3, 4, 5 and 2 more of 8 (A, B, C, D, E and 2 more), ');
  });

  it('the hint repeats what the caller chose, so that the next call shows the same tracks and stops at the same bar', () => {
    const report = parsedReport(band(['Guitar', 'Bass', 'Drums']));
    const hint = (part: Partial<Rendered>) => lines(rendered(report, part))[1];
    expect(hint({ continuation: { startBar: 22, barCount: 9 } })).toBe('More bars follow. Call alphatex_render again with startBar 22 and barCount 9.');
    expect(hint({ tracks: [1, 3], continuation: { startBar: 22, barCount: null } })).toBe('More bars follow. Call alphatex_render again with startBar 22 and tracks [1, 3].');
    expect(hint({ tracks: [2], continuation: { startBar: 5, barCount: 1 } })).toBe('More bars follow. Call alphatex_render again with startBar 5, barCount 1 and tracks [2].');
  });

  it('a score with an error of ours is shown with its whole report', () => {
    const report = parsedReport('\\track "Guitar"\n:4 3.3 4.3 5.3 |\n' + bar);
    const text = renderText(rendered(report));
    expect(text).toBe('Rendered with alphaTab 1.9.0 (alphatab.net): bars 1 to 2 of 2, track 1 (Guitar), 1 image.\n' + reportText(report));
    expect(text).toContain('INVALID: 1 error, 0 warnings.');
    expect(text).toContain('error bar-too-short at line 2, column 1 (track 1, staff 1, bar 1, voice 1)');
  });
});

describe('the notes of a rendered score', () => {
  const report = parsedReport(guitar(2));
  const noted = (...notes: RenderNote[]) => lines(rendered(report, { notes })).slice(1, -1);

  it('an image that is higher than the limit: which one, how high, and what to do', () => {
    expect(noted({ kind: 'tall-system', image: 2, height: 1900 })).toEqual([
      'Image 2 is 1,900 px high, more than the 1,568 px of a full image, because one system does not fit into that height. A client may scale it down. Select fewer tracks to make the systems lower.',
    ]);
  });

  it('a first system over the budget: both numbers, and what to do', () => {
    expect(noted({ kind: 'over-budget', base64Chars: 150_123, maxBase64Chars: 140_000 })).toEqual([
      'The image has 150,123 base64 characters, more than the 140,000 this client is given. It is returned whole all the same, because the first system is never cut. If it does not arrive, select fewer tracks.',
    ]);
  });

  it('characters without a glyph: each with its code point, what the image shows in their place, and what to do', () => {
    expect(noted({ kind: 'missing-glyphs', characters: ['日', '本'], count: 2 })).toEqual([
      'The fonts of the server cannot draw 2 characters of this score: 日 (U+65E5), 本 (U+672C). Each shows as an empty box. Set ALPHATEX_MCP_FONT_DIR to a folder with a font that has them.',
    ]);
    expect(noted({ kind: 'missing-glyphs', characters: ['🎸'], count: 1 })).toEqual([
      'The fonts of the server cannot draw 1 character of this score: 🎸 (U+1F3B8). Each shows as an empty box. Set ALPHATEX_MCP_FONT_DIR to a folder with a font that has them.',
    ]);
  });

  it('more characters than are named: the rest is counted', () => {
    expect(noted({ kind: 'missing-glyphs', characters: ['日', '本'], count: 7 })[0]).toContain('cannot draw 7 characters of this score: 日 (U+65E5), 本 (U+672C) and 5 more. Each shows');
  });

  it('one more than is named is counted too', () => {
    expect(noted({ kind: 'missing-glyphs', characters: ['日', '本'], count: 3 })[0]).toContain('日 (U+65E5), 本 (U+672C) and 1 more. Each shows');
  });

  it('a code point below U+1000 is written with four digits', () => {
    expect(noted({ kind: 'missing-glyphs', characters: ['԰'], count: 1 })[0]).toContain('԰ (U+0530)');
  });

  it('stand in the order they are given, between the hint and the report', () => {
    const result = rendered(report, {
      continuation: { startBar: 2, barCount: null },
      notes: [
        { kind: 'missing-glyphs', characters: ['日'], count: 1 },
        { kind: 'tall-system', image: 1, height: 1700 },
      ],
    });
    expect(lines(result).map((line) => line.split(' ').slice(0, 2).join(' '))).toEqual(['Rendered with', 'More bars', 'The fonts', 'Image 1', 'VALID: 0']);
  });
});

describe('the text for a score that alphaTab cannot parse', () => {
  it('says that there is no image and why, and then gives the whole report', () => {
    const report = check(':4 3.3, 4.3 5.3 6.3 |') as UnparsedReport;
    expect(report.stage).toBe('syntax-error');
    expect(notParsedText(report)).toBe('not-parsed: alphaTab could not parse the score, so there is no image. The validation report follows.\n\n' + reportText(report));
  });
});
