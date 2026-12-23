/**
 * The text that comes with the images of alphatex_render: what they show, how to get the rest,
 * what a reader of the images should know, and what the checker says about the score.
 * Pure functions of the result. The first line names alphaTab as the renderer in every result.
 */
import { andList, barRange, counted } from '../engine/check/words.js';
import { ALPHATAB_VERSION, MAX_IMAGE_HEIGHT } from '../limits.js';
import { FONT_DIR_VARIABLE } from '../settings.js';
import type { Continuation, PngImage, RenderNote, RenderResult, UnparsedReport } from '../shapes.js';
import { codePointName, grouped } from '../texts.js';
import { reportText, trackNames, verdictLine } from './report-text.js';

type Rendered = Extract<RenderResult, { kind: 'rendered' }>;

/** "track 2 of 3 (Bass)", "all 3 tracks (Guitar, Bass, Drums)", or "track 1 (Guitar)" for a score of one track. */
function tracksShown(shown: readonly number[], names: readonly string[]): string {
  const named = trackNames(shown.map((track) => names[track - 1] || ''));
  if (shown.length === names.length) return (names.length === 1 ? 'track 1' : 'all ' + names.length + ' tracks') + named;
  return (shown.length === 1 ? 'track ' : 'tracks ') + andList(shown.map(String)) + ' of ' + names.length + named;
}

function barsOfImage({ firstBar, lastBar }: PngImage): string {
  return firstBar === lastBar ? String(firstBar) : firstBar + ' to ' + lastBar;
}

/** "1 image", or "3 images (bars 1 to 21, 22 to 45, 46)" so that a reader finds a bar. */
function imagesShown(images: readonly PngImage[]): string {
  const each = images.length > 1 ? ' (bars ' + images.map(barsOfImage).join(', ') + ')' : '';
  return counted(images.length, 'image') + each;
}

function headLine(result: Rendered): string {
  const bars = barRange(result.firstBar, result.lastBar) + ' of ' + result.totalBars;
  const tracks = tracksShown(result.tracks, result.report.summary.tracks);
  return 'Rendered with alphaTab ' + ALPHATAB_VERSION + ' (alphatab.net): ' + [bars, tracks, imagesShown(result.images)].join(', ') + '.';
}

/** The next call, with what the caller chose, so that it shows the same tracks and stops at the same bar. */
function hint({ startBar, barCount }: Continuation, result: Rendered): string {
  const count = barCount === null ? [] : ['barCount ' + barCount];
  const tracks = result.tracks.length === result.report.summary.tracks.length ? [] : ['tracks [' + result.tracks.join(', ') + ']'];
  return 'More bars follow. Call alphatex_render again with ' + andList(['startBar ' + startBar, ...count, ...tracks]) + '.';
}

/** "日 (U+65E5)". */
function withCodePoint(character: string): string {
  return character + ' (' + codePointName(character) + ')';
}

function noteText(note: RenderNote): string {
  switch (note.kind) {
    case 'tall-system':
      return (
        'Image ' + note.image + ' is ' + grouped(note.height) + ' px high, more than the ' + grouped(MAX_IMAGE_HEIGHT) +
        ' px of a full image, because one system does not fit into that height. A client may scale it down. Select fewer tracks to make the systems lower.'
      );
    case 'over-budget':
      return (
        'The image has ' + grouped(note.base64Chars) + ' base64 characters, more than the ' + grouped(note.maxBase64Chars) +
        ' this client is given. It is returned whole all the same, because the first system is never cut. If it does not arrive, select fewer tracks.'
      );
    case 'missing-glyphs': {
      const rest = note.count - note.characters.length;
      const named = note.characters.map(withCodePoint).join(', ') + (rest > 0 ? ' and ' + rest + ' more' : '');
      return (
        'The fonts of the server cannot draw ' + counted(note.count, 'character') + ' of this score: ' + named +
        '. Each shows as an empty box. Set ' + FONT_DIR_VARIABLE + ' to a folder with a font that has them.'
      );
    }
  }
}

/** A valid score has been through alphatex_validate, so its first line is enough. Problems are listed in full. */
function reportPart(result: Rendered): string {
  return result.report.valid ? verdictLine(result.report) : reportText(result.report);
}

export function renderText(result: Rendered): string {
  const continuation = result.continuation ? [hint(result.continuation, result)] : [];
  return [headLine(result), ...continuation, ...result.notes.map(noteText), reportPart(result)].join('\n');
}

/** The text of the tool error for a score that alphaTab cannot parse: there is nothing to draw, and the report says why. */
export function notParsedText(report: UnparsedReport): string {
  return 'not-parsed: alphaTab could not parse the score, so there is no image. The validation report follows.\n\n' + reportText(report);
}
