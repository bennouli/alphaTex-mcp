/**
 * One render request: check the text, let alphaTab lay out and draw the bars asked for, and
 * return as many whole systems as the budget of the client holds, as PNG images.
 *
 * alphaTab draws its credit on the first system of every render. So every result starts with the
 * header and the first system of its own render, in one image, and nothing here crops, hides or
 * covers any part of what alphaTab drew: images are cut only between systems.
 */
import type * as alphaTab from '@coderline/alphatab';
import { MAX_BARS_PER_IMAGE, MAX_DRAWN_HEIGHT, MAX_IMAGE_HEIGHT, MAX_NAMED_CHARACTERS } from '../../limits.js';
import type { Continuation, ImageBudget, PngImage, RenderNote } from '../../shapes.js';
import { grouped } from '../../texts.js';
import { checkScore } from '../check/check.js';
import { writtenTexts } from '../check/tree.js';
import { andList, counted } from '../check/words.js';
import type { EngineRefusal, RenderAnswer, RenderRequest } from '../protocol.js';
import { loadFonts, missingCharacters, type Fonts } from './fonts.js';
import { layoutParts, type LayoutRange } from './layout.js';
import { pngOf } from './png.js';
import { rasteriser, type Draw } from './raster.js';
import { barsOf, fitted, heightOf, pagesOf, systemsOf, type Page, type Part } from './split.js';
import { pageSvg } from './svg.js';

type Score = alphaTab.model.Score;

/** What of the score is drawn. */
export interface Selection extends LayoutRange {
  /** The last bar that was asked for. alphaTab may be given fewer bars to lay out. */
  readonly endBar: number;
}

type Choice = Pick<RenderRequest, 'tracks' | 'startBar' | 'barCount' | 'budget'>;

/** The tracks asked for as indexes from 0 in the order of the score, or the numbers that the score does not have. */
function tracksOf(asked: Choice['tracks'], trackCount: number): { indexes: number[]; unknown: number[] } {
  const numbers = asked === 'all' ? Array.from({ length: trackCount }, (_, index) => index + 1) : [...asked].sort((a, b) => a - b);
  return { indexes: numbers.map((number) => number - 1), unknown: numbers.filter((number) => number > trackCount) };
}

/**
 * What to lay out, or why the request cannot be served. alphaTab itself would quietly show the
 * first track for a track it does not have and the last bar for a bar past the end.
 * @param score How many tracks and bars the score has.
 */
export function selectionOf(asked: Choice, score: { readonly tracks: number; readonly bars: number }): { ok: true; selection: Selection } | { ok: false; message: string } {
  const tracks = tracksOf(asked.tracks, score.tracks);
  if (tracks.unknown.length > 0) {
    const which = (tracks.unknown.length === 1 ? 'track ' : 'tracks ') + andList(tracks.unknown.map(String)) + (tracks.unknown.length === 1 ? ' was' : ' were');
    return { ok: false, message: 'The score has ' + counted(score.tracks, 'track') + ', but ' + which + ' asked for. Tracks count from 1.' };
  }
  if (asked.startBar > score.bars) return { ok: false, message: 'The score has ' + counted(score.bars, 'bar') + ', but startBar is ' + asked.startBar + '. Bars count from 1.' };
  const toEnd = score.bars - asked.startBar + 1;
  const wanted = asked.barCount === 'to-end' ? toEnd : Math.min(asked.barCount, toEnd);
  // More bars than an image can hold need not be laid out: they could not be shown in this result.
  const barCount = Math.min(wanted, asked.budget.maxImages * MAX_BARS_PER_IMAGE);
  return { ok: true, selection: { trackIndexes: tracks.indexes, startBar: asked.startBar, endBar: asked.startBar + wanted - 1, barCount } };
}

/** What a test can replace, to see what happens when a step fails. */
export interface Tools {
  readonly layout: (score: Score, range: LayoutRange) => Part[];
  readonly fonts: (fontDir: string | null) => Fonts;
}

const realTools: Tools = { layout: layoutParts, fonts: loadFonts };

/** The pages that can be drawn: those up to the first that is higher than any image may be. */
function drawable(pages: readonly [Page, ...Page[]], trackCount: number): [Page, ...Page[]] {
  const [first, ...later] = pages;
  if (heightOf(first) > MAX_DRAWN_HEIGHT) {
    throw new Error(
      'The first system of these ' + counted(trackCount, 'track') + ' is ' + grouped(heightOf(first)) + ' px high, and no image higher than ' + grouped(MAX_DRAWN_HEIGHT) + ' px is drawn. Select fewer tracks.',
    );
  }
  const tooHigh = later.findIndex((page) => heightOf(page) > MAX_DRAWN_HEIGHT);
  return [first, ...(tooHigh === -1 ? later : later.slice(0, tooHigh))];
}

/** The systems of the range as pages. Fails when alphaTab drew no system at all. */
function pagesFrom(parts: readonly Part[], trackCount: number): [Page, ...Page[]] {
  const [first, ...rest] = systemsOf(parts);
  if (!first) throw new Error('alphaTab drew no bar of it.');
  return drawable(pagesOf([first, ...rest], MAX_IMAGE_HEIGHT), trackCount);
}

function imageOf(page: Page, draw: Draw, fonts: Fonts): PngImage {
  const bars = barsOf(page);
  return draw(pageSvg(page).svg, fonts.buffers, (pixels, width, height, ownPng) => ({
    base64: pngOf(pixels, width, height, ownPng).toString('base64'),
    width,
    height,
    firstBar: bars.first,
    lastBar: bars.last,
  }));
}

function sizeNotes(images: readonly PngImage[], budget: ImageBudget): RenderNote[] {
  const tall = images.flatMap((image, index): RenderNote[] => (image.height > MAX_IMAGE_HEIGHT ? [{ kind: 'tall-system', image: index + 1, height: image.height }] : []));
  const base64Chars = images.reduce((sum, image) => sum + image.base64.length, 0);
  const over: RenderNote[] = base64Chars > budget.maxBase64Chars ? [{ kind: 'over-budget', base64Chars, maxBase64Chars: budget.maxBase64Chars }] : [];
  return [...tall, ...over];
}

/** With extra fonts loaded nothing is said: what those can draw is not known here. */
function fontNotes(tree: unknown, fonts: Fonts): RenderNote[] {
  const missing = fonts.extra > 0 ? [] : missingCharacters(writtenTexts(tree));
  return missing.length > 0 ? [{ kind: 'missing-glyphs', characters: missing.slice(0, MAX_NAMED_CHARACTERS), count: missing.length }] : [];
}

/** How to ask for the bars that were asked for and are not shown. */
function continuationOf(lastBar: number, endBar: number, barCount: RenderRequest['barCount']): Continuation | null {
  if (lastBar >= endBar) return null;
  return { startBar: lastBar + 1, barCount: barCount === 'to-end' ? null : endBar - lastBar };
}

function said(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function refused(code: EngineRefusal['failure']['code'], message: string): EngineRefusal {
  return { ok: false, failure: { code, message } };
}

/**
 * @param tools Tests replace steps of it.
 */
export async function render(request: RenderRequest, tools: Partial<Tools> = {}): Promise<RenderAnswer | EngineRefusal> {
  const { layout, fonts: fontsOf } = { ...realTools, ...tools };
  const checked = checkScore(request.alphatex);
  // Without a score there is nothing to draw. A score with errors of our own is drawn: seeing the wrong bar helps.
  if (!checked.score) return { ok: true, kind: 'render', result: { kind: 'not-parsed', report: checked.report } };
  const { score, report, tree } = checked;
  const chosen = selectionOf(request, { tracks: score.tracks.length, bars: score.masterBars.length });
  if (!chosen.ok) return refused('invalid-arguments', chosen.message);
  const { selection } = chosen;
  try {
    const pages = pagesFrom(layout(score, selection), selection.trackIndexes.length);
    const fonts = fontsOf(request.fontDir);
    const draw = await rasteriser();
    const images = fitted(pages, request.budget, (page) => imageOf(page, draw, fonts));
    const lastBar = Math.max(...images.map((image) => image.lastBar));
    return {
      ok: true,
      kind: 'render',
      result: {
        kind: 'rendered',
        images,
        tracks: selection.trackIndexes.map((index) => index + 1),
        firstBar: images[0].firstBar,
        lastBar,
        totalBars: score.masterBars.length,
        continuation: continuationOf(lastBar, selection.endBar, request.barCount),
        notes: [...sizeNotes(images, request.budget), ...fontNotes(tree, fonts)],
        report,
      },
    };
  } catch (error) {
    return refused('render-failed', 'The score could not be drawn. ' + said(error));
  }
}
