import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { RenderRequest } from '#dist/engine/protocol.js';
import { loadFonts } from '#dist/engine/render/fonts.js';
import { layoutParts } from '#dist/engine/render/layout.js';
import { palettePng } from '#dist/engine/render/png.js';
import { rasteriser } from '#dist/engine/render/raster.js';
import { render, selectionOf } from '#dist/engine/render/render.js';
import { IMAGE_MARGIN, MAX_BARS_PER_IMAGE, MAX_DRAWN_HEIGHT, MAX_IMAGE_HEIGHT } from '#dist/limits.js';
import { parse } from '#dist/engine/parse.js';
import { guideTopics, type ImageBudget, type PngImage, type RenderResult } from '#dist/shapes.js';
import { decodePng, inkOf, inkRows, type DecodedPng } from './support/png.js';
import { band, guitar } from './support/scores.js';
import { examplesOf, guideText } from './support/content.js';

type Rendered = Extract<RenderResult, { kind: 'rendered' }>;

const one: ImageBudget = { maxImages: 1, maxBase64Chars: 140_000 };
const eight: ImageBudget = { maxImages: 8, maxBase64Chars: 900_000 };

function request(alphatex: string, part: Partial<RenderRequest> = {}): RenderRequest {
  return { kind: 'render', alphatex, tracks: 'all', startBar: 1, barCount: 'to-end', budget: one, fontDir: null, ...part };
}

/** Draws a score that must come out as images. */
async function drawn(alphatex: string, part: Partial<RenderRequest> = {}): Promise<Rendered> {
  const reply = await render(request(alphatex, part));
  if (!reply.ok) throw new Error('The engine refused: ' + reply.failure.code + ': ' + reply.failure.message);
  if (reply.result.kind !== 'rendered') throw new Error('alphaTab did not parse the score.');
  return reply.result;
}

/** What the engine refuses a request with. */
async function refusal(alphatex: string, part: Partial<RenderRequest> = {}): Promise<{ code: string; message: string }> {
  const reply = await render(request(alphatex, part));
  if (reply.ok) throw new Error('The engine answered instead of refusing.');
  return reply.failure;
}

function decoded(image: PngImage): DecodedPng {
  const png = decodePng(Buffer.from(image.base64, 'base64'));
  // The picture is what the result says about it.
  expect({ width: png.width, height: png.height }).toEqual({ width: image.width, height: image.height });
  return png;
}

/** The pixels that differ between two pictures of one size, as the box around them and their number. */
function difference(a: DecodedPng, b: DecodedPng): { left: number; right: number; top: number; bottom: number; count: number } | null {
  expect({ width: a.width, height: a.height }).toEqual({ width: b.width, height: b.height });
  const box = { left: Infinity, right: -1, top: Infinity, bottom: -1, count: 0 };
  for (let pixel = 0; pixel < a.width * a.height; pixel++) {
    if ([0, 1, 2].every((channel) => a.rgba[pixel * 4 + channel] === b.rgba[pixel * 4 + channel])) continue;
    const x = pixel % a.width;
    const y = Math.floor(pixel / a.width);
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
    box.count++;
  }
  return box.count === 0 ? null : box;
}

/** How many pixels of a rectangle are not white. */
function inkIn(image: DecodedPng, box: { left: number; right: number; top: number; bottom: number }): number {
  let ink = 0;
  for (let y = box.top; y <= box.bottom; y++) for (let x = box.left; x <= box.right; x++) if ((image.rgba[(y * image.width + x) * 4] as number) < 255) ink++;
  return ink;
}

const temporary: string[] = [];
function folder(): string {
  const path = mkdtempSync(join(tmpdir(), 'alphatex-render-'));
  temporary.push(path);
  return path;
}
afterAll(() => {
  for (const path of temporary) rmSync(path, { recursive: true, force: true });
});

describe('a short score', () => {
  it('comes out as one palette PNG, 900 pixels wide, that shows all its bars', async () => {
    const result = await drawn(guitar(4));
    expect(result).toMatchObject({ kind: 'rendered', tracks: [1], firstBar: 1, lastBar: 4, totalBars: 4, continuation: null, notes: [] });
    expect(result.report).toMatchObject({ stage: 'parsed', valid: true, summary: { tracks: ['Guitar'], bars: 4 } });
    expect(result.images).toHaveLength(1);
    const [image] = result.images;
    expect(image).toMatchObject({ width: 900, firstBar: 1, lastBar: 4 });
    const png = decoded(image);
    expect(png).toMatchObject({ colourType: 3, bitDepth: 8 });
    expect(image.height).toBeGreaterThan(300);
    expect(image.height).toBeLessThan(600);
    expect(image.base64.length).toBeLessThan(60_000);
  });

  it('has white margins: nothing is drawn in the first and last rows, and the drawing ends just above the lower margin', async () => {
    const [image] = (await drawn(guitar(4))).images;
    const png = decoded(image);
    const rows = inkRows(png) as readonly [number, number];
    expect(rows[0]).toBeGreaterThanOrEqual(IMAGE_MARGIN);
    expect(rows[1]).toBeLessThan(png.height - IMAGE_MARGIN);
    expect(rows[1]).toBeGreaterThan(png.height - IMAGE_MARGIN - 40);
  });

  it('is drawn the same way every time, while it has no credit', async () => {
    const [first] = (await drawn(guitar(4))).images;
    const [second] = (await drawn(guitar(4))).images;
    expect(second.base64).toBe(first.base64);
  });

  it('loses its title, its fret numbers and all other text when the text fonts are taken away', async () => {
    const [whole] = (await drawn(guitar(4))).images;
    const musicFontOnly = { buffers: loadFonts(null).buffers.slice(0, 1), extra: 0 };
    const reply = await render(request(guitar(4)), { fonts: () => musicFontOnly });
    if (!reply.ok || reply.result.kind !== 'rendered') throw new Error('not drawn');
    const [bare] = reply.result.images;
    expect(bare).toMatchObject({ width: 900, height: whole.height });
    const lost = inkOf(decoded(whole)) - inkOf(decoded(bare));
    // The title alone is some 1,000 dark pixels, and the 32 fret numbers of the four bars about as many.
    expect(lost).toBeGreaterThan(1_500);
  });
});

describe('the picture', () => {
  it('holds exactly the pixels that resvg drew: its own PNG decodes to the same', async () => {
    const [image] = (await drawn(guitar(2))).images;
    const draw = await rasteriser();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect x="5" y="5" width="20" height="10" fill="#C80000"/><circle cx="20" cy="15" r="9" fill="#222211"/></svg>';
    const seen = draw(svg, loadFonts(null).buffers, (pixels, width, height, own) => ({ pixels: Uint8Array.from(pixels), width, height, own: Uint8Array.from(own()) }));
    expect({ width: seen.width, height: seen.height }).toEqual({ width: 40, height: 30 });
    const fromResvg = decodePng(seen.own);
    expect(fromResvg.colourType).toBe(6);
    expect(Buffer.from(fromResvg.rgba).equals(Buffer.from(seen.pixels))).toBe(true);
    const fromPalette = decodePng(palettePng(seen.pixels, seen.width, seen.height) as Buffer);
    expect(Buffer.from(fromPalette.rgba).equals(Buffer.from(seen.pixels))).toBe(true);
    // And the drawn score is such a palette picture.
    expect(decoded(image).paletteSize).toBeLessThanOrEqual(256);
  });

  it('is white where nothing is drawn, without system fonts and without transparency', async () => {
    const draw = await rasteriser();
    const pixels = draw('<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2"/>', [], (rgba) => [...rgba]);
    expect(pixels).toEqual(Array.from({ length: 24 }, () => 255));
  });

  it('a drawing that resvg cannot read is an error, and the next drawing works', async () => {
    const draw = await rasteriser();
    expect(() => draw('<svg', [], () => 0)).toThrow();
    expect(draw('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"/>', [], (_pixels, width, height) => [width, height])).toEqual([2, 1]);
  });

  it('is made by one rasteriser for the whole process', async () => {
    expect(await rasteriser()).toBe(await rasteriser());
  });
});

describe('the credit of alphaTab', () => {
  /** The first system alone: bars 1 to 3 of a score with this many bars. */
  const firstSystem = async (bars: number, part: Partial<RenderRequest> = {}) => decoded((await drawn(guitar(bars), { barCount: 3, ...part })).images[0]);

  it('is drawn at the right end of the first system of a score of more than 10 bars, whole and away from every edge', async () => {
    const without = await firstSystem(10);
    const withCredit = await firstSystem(11);
    const credit = difference(without, withCredit);
    // The two scores differ in nothing else that these three bars show.
    expect(credit).not.toBeNull();
    if (!credit) return;
    expect(credit.right - credit.left).toBeLessThan(90);
    expect(credit.right - credit.left).toBeGreaterThan(50);
    expect(credit.bottom - credit.top).toBeLessThan(20);
    expect(credit.left).toBeGreaterThan(700);
    expect(credit.right).toBeLessThan(900 - 20);
    expect(credit.top).toBeGreaterThan(IMAGE_MARGIN);
    expect(credit.count).toBeGreaterThan(150);
    expect(inkIn(without, credit)).toBe(0);
  });

  it('is drawn again by a render that starts at a later bar: a continuation is a render of its own', async () => {
    const credit = difference(await firstSystem(10), await firstSystem(11));
    if (!credit) throw new Error('no credit found');
    const continued = await firstSystem(40, { startBar: 22 });
    expect(inkIn(continued, credit)).toBeGreaterThan(150);
    // The same place of a score that needs no credit is empty, also from a later bar.
    expect(inkIn(await firstSystem(10, { startBar: 5 }), credit)).toBe(0);
  });

  it('makes two renders of one score differ, so no test may compare such images by their bytes', async () => {
    const [first] = (await drawn(guitar(12))).images;
    const [second] = (await drawn(guitar(12))).images;
    expect({ width: second.width, height: second.height }).toEqual({ width: first.width, height: first.height });
    // The pixels are the same all the same: only the order in which the path is written changes.
    expect(difference(decoded(first), decoded(second))?.count ?? 0).toBeLessThan(200);
  });
});

describe('a long score', () => {
  const long = guitar(64);

  it('with the budget of an unknown client: one image of whole systems within the height limit, and where to go on', async () => {
    const result = await drawn(long);
    expect(result.images).toHaveLength(1);
    const [image] = result.images;
    expect(image.height).toBeLessThanOrEqual(MAX_IMAGE_HEIGHT);
    expect(image.height).toBeGreaterThan(MAX_IMAGE_HEIGHT - 250);
    expect(image.base64.length).toBeLessThanOrEqual(140_000);
    expect(result).toMatchObject({ firstBar: 1, totalBars: 64 });
    expect(result.lastBar).toBe(image.lastBar);
    expect(result.lastBar).toBeGreaterThan(15);
    expect(result.lastBar).toBeLessThan(30);
    expect(result.continuation).toEqual({ startBar: result.lastBar + 1, barCount: null });
    decoded(image);
  });

  it('with the budget of Claude Code: all bars, in images that follow each other without a gap', async () => {
    const result = await drawn(long, { budget: eight });
    expect(result.images.length).toBeGreaterThan(2);
    expect(result.images.length).toBeLessThanOrEqual(4);
    expect(result).toMatchObject({ firstBar: 1, lastBar: 64, continuation: null, notes: [] });
    let next = 1;
    for (const image of result.images) {
      expect(image.firstBar).toBe(next);
      expect(image.height).toBeLessThanOrEqual(MAX_IMAGE_HEIGHT);
      expect(image.width).toBe(900);
      decoded(image);
      next = image.lastBar + 1;
    }
    expect(next).toBe(65);
    expect(result.images.reduce((sum, image) => sum + image.base64.length, 0)).toBeLessThanOrEqual(900_000);
  });

  it('the continuation starts at the bar the hint names, with a header of its own, and reaches further', async () => {
    const first = await drawn(long);
    const startBar = first.continuation?.startBar as number;
    const second = await drawn(long, { startBar });
    expect(second.firstBar).toBe(startBar);
    expect(second.images[0].firstBar).toBe(startBar);
    expect(second.lastBar).toBeGreaterThan(startBar + 15);
    // The title is drawn again: a later image of one long render starts with its system instead.
    const all = await drawn(long, { budget: eight });
    const titleRows = (image: PngImage) => inkIn(decoded(image), { left: 300, right: 600, top: IMAGE_MARGIN, bottom: IMAGE_MARGIN + 35 });
    expect(titleRows(second.images[0])).toBeGreaterThan(500);
    expect(titleRows(first.images[0])).toBeGreaterThan(500);
    expect(titleRows(all.images[1] as PngImage)).toBeLessThan(titleRows(second.images[0]) / 2);
  });

  it('an image limit of two gives two images and the hint', async () => {
    const result = await drawn(long, { budget: { maxImages: 2, maxBase64Chars: 900_000 } });
    expect(result.images).toHaveLength(2);
    expect(result.continuation).toEqual({ startBar: result.lastBar + 1, barCount: null });
    expect(result.lastBar).toBe(result.images[1]?.lastBar);
  });

  it('a budget of characters that the second image does not fit: that image loses systems, and the hint follows the last bar shown', async () => {
    const full = await drawn(long, { budget: eight });
    const firstChars = full.images[0].base64.length;
    const secondChars = (full.images[1] as PngImage).base64.length;
    const result = await drawn(long, { budget: { maxImages: 8, maxBase64Chars: firstChars + Math.floor(secondChars / 2) } });
    expect(result.images).toHaveLength(2);
    const [first, second] = result.images as unknown as [PngImage, PngImage];
    expect(first.lastBar).toBe(full.images[0].lastBar);
    expect(second.firstBar).toBe(first.lastBar + 1);
    expect(second.lastBar).toBeLessThan((full.images[1] as PngImage).lastBar);
    expect(first.base64.length + second.base64.length).toBeLessThanOrEqual(firstChars + Math.floor(secondChars / 2));
    expect(result.continuation).toEqual({ startBar: second.lastBar + 1, barCount: null });
    expect(result.notes).toEqual([]);
  });

  it('a budget that not even the first system fits: the header and the first system are returned whole, with a note', async () => {
    const result = await drawn(long, { budget: { maxImages: 8, maxBase64Chars: 1_000 } });
    expect(result.images).toHaveLength(1);
    const [image] = result.images;
    expect(image).toMatchObject({ firstBar: 1, lastBar: 3 });
    expect(result.notes).toEqual([{ kind: 'over-budget', base64Chars: image.base64.length, maxBase64Chars: 1_000 }]);
    expect(result.continuation).toEqual({ startBar: 4, barCount: null });
    // Header and first system: the title is there.
    expect(inkIn(decoded(image), { left: 300, right: 600, top: IMAGE_MARGIN, bottom: IMAGE_MARGIN + 35 })).toBeGreaterThan(500);
  });
});

describe('a budget that the first system meets to the last character', () => {
  it('raises no note, and one character less does', async () => {
    // Three bars are one system. Without the credit an image has the same size every time.
    const size = (await drawn(guitar(3))).images[0].base64.length;
    const notes = async (maxBase64Chars: number) => (await drawn(guitar(3), { budget: { maxImages: 1, maxBase64Chars } })).notes;
    expect(await notes(size)).toEqual([]);
    expect(await notes(size - 1)).toEqual([{ kind: 'over-budget', base64Chars: size, maxBase64Chars: size - 1 }]);
  });
});

describe('a range of bars', () => {
  it('shows the bars asked for and nothing else, and has nothing to go on with', async () => {
    const result = await drawn(guitar(12), { startBar: 5, barCount: 4 });
    expect(result).toMatchObject({ firstBar: 5, lastBar: 8, totalBars: 12, continuation: null });
    expect(result.images.map((image) => [image.firstBar, image.lastBar])).toEqual([[5, 8]]);
  });

  it('a count that reaches past the last bar means to the end', async () => {
    const result = await drawn(guitar(12), { startBar: 10, barCount: 99 });
    expect(result).toMatchObject({ firstBar: 10, lastBar: 12, continuation: null });
  });

  it('the last bar alone', async () => {
    expect(await drawn(guitar(12), { startBar: 12 })).toMatchObject({ firstBar: 12, lastBar: 12, continuation: null });
    expect(await drawn(guitar(12), { startBar: 12, barCount: 1 })).toMatchObject({ firstBar: 12, lastBar: 12, continuation: null });
  });

  it('a range that does not fit the budget: the hint says how many of the bars asked for are left', async () => {
    const result = await drawn(guitar(64), { startBar: 3, barCount: 40 });
    expect(result.firstBar).toBe(3);
    expect(result.lastBar).toBeLessThan(42);
    expect(result.continuation).toEqual({ startBar: result.lastBar + 1, barCount: 42 - result.lastBar });
  });

  it('a start bar past the last bar is refused with the real number of bars, because alphaTab would silently show the last bar', async () => {
    expect(await refusal(guitar(12), { startBar: 13 })).toEqual({ code: 'invalid-arguments', message: 'The score has 12 bars, but startBar is 13. Bars count from 1.' });
    expect(await refusal(':4 3.3 4.3 5.3 6.3', { startBar: 2 })).toEqual({ code: 'invalid-arguments', message: 'The score has 1 bar, but startBar is 2. Bars count from 1.' });
  });
});

describe('a selection of tracks', () => {
  const trio = band(['Guitar', 'Bass', 'Keys']);

  it('shows only those tracks: the image is lower than that of all tracks', async () => {
    const all = await drawn(trio);
    const bass = await drawn(trio, { tracks: [2] });
    expect(all.tracks).toEqual([1, 2, 3]);
    expect(bass.tracks).toEqual([2]);
    expect(bass.images[0].height).toBeLessThan(all.images[0].height / 2);
    expect(bass.report.summary.tracks).toEqual(['Guitar', 'Bass', 'Keys']);
  });

  it('is shown in the order of the score, whatever order was asked for', async () => {
    const asked = await drawn(trio, { tracks: [3, 1] });
    const sorted = await drawn(trio, { tracks: [1, 3] });
    expect(asked.tracks).toEqual([1, 3]);
    expect(asked.images[0].base64).toBe(sorted.images[0].base64);
  });

  it('a track that the score does not have is refused with the real number of tracks, because alphaTab would silently show the first', async () => {
    expect(await refusal(trio, { tracks: [4] })).toEqual({ code: 'invalid-arguments', message: 'The score has 3 tracks, but track 4 was asked for. Tracks count from 1.' });
    expect(await refusal(trio, { tracks: [2, 9, 7] })).toEqual({ code: 'invalid-arguments', message: 'The score has 3 tracks, but tracks 7 and 9 were asked for. Tracks count from 1.' });
    expect(await refusal(guitar(2), { tracks: [1, 2] })).toEqual({ code: 'invalid-arguments', message: 'The score has 1 track, but track 2 was asked for. Tracks count from 1.' });
  });

  it('goes together with a range of bars', async () => {
    const result = await drawn(band(['Guitar', 'Bass'], 12), { tracks: [2], startBar: 4, barCount: 3 });
    expect(result).toMatchObject({ tracks: [2], firstBar: 4, lastBar: 6, totalBars: 12, continuation: null });
  });
});

describe('a score with problems', () => {
  it('that only our own rules object to is drawn, and the report lists the problem', async () => {
    const result = await drawn('\\track "Guitar"\n:4 3.3 4.3 5.3 |\n:4 3.3 4.3 5.3 6.3');
    expect(result.images).toHaveLength(1);
    expect(result.report).toMatchObject({ stage: 'parsed', valid: false, errorCount: 1 });
    expect(result.report.errors.map((problem) => problem.id)).toEqual(['bar-too-short']);
    decoded(result.images[0]);
  });

  it('that alphaTab cannot parse gives the report and no image', async () => {
    const reply = await render(request(':4 3.3, 4.3 5.3 6.3 |'));
    expect(reply).toMatchObject({ ok: true, kind: 'render', result: { kind: 'not-parsed', report: { stage: 'syntax-error', valid: false, summary: null } } });
    expect(reply.ok && Object.keys(reply.result).sort()).toEqual(['kind', 'report']);
  });

  it('that was not read at all gives the report too', async () => {
    const reply = await render(request(String.fromCharCode(0xfeff) + guitar(2)));
    expect(reply).toMatchObject({ ok: true, result: { kind: 'not-parsed', report: { stage: 'not-read' } } });
  });

  it('an empty text is a score of one empty bar for alphaTab, and is drawn as that', async () => {
    const result = await drawn('');
    expect(result).toMatchObject({ firstBar: 1, lastBar: 1, totalBars: 1 });
    expect(result.report.errors.map((problem) => problem.id)).toEqual(['no-notes']);
  });
});

describe('systems that are too high', () => {
  it('a system higher than a full image is drawn whole in an image of its own, with a note', async () => {
    const result = await drawn(band(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], 6), { budget: eight });
    expect(result.images.length).toBeGreaterThan(1);
    for (const image of result.images) {
      expect(image.height).toBeGreaterThan(MAX_IMAGE_HEIGHT);
      expect(image.lastBar - image.firstBar).toBeLessThan(6);
      decoded(image);
    }
    expect(result.notes).toEqual(result.images.map((image, index) => ({ kind: 'tall-system', image: index + 1, height: image.height })));
  });

  it('a first system higher than any image that is drawn is refused, with its height and what to do', async () => {
    const names = Array.from({ length: 48 }, (_, index) => 'T' + index);
    const failure = await refusal(band(names, 1));
    expect(failure.code).toBe('render-failed');
    expect(failure.message).toMatch(/^The score could not be drawn\. The first system of these 48 tracks is [0-9,]+ px high, and no image higher than 8,000 px is drawn\. Select fewer tracks\.$/);
    const height = Number(/is (?<height>[0-9,]+) px/.exec(failure.message)?.groups?.['height']?.replace(',', ''));
    expect(height).toBeGreaterThan(MAX_DRAWN_HEIGHT);
    // A few of the same tracks are drawn.
    expect((await drawn(band(names, 1), { tracks: [1, 2] })).tracks).toEqual([1, 2]);
  });
});

describe('a later system that is higher than any image that is drawn', () => {
  const blank = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="10"></svg>';
  /** Systems of two bars each with these heights, one below the other. */
  const heights = (...all: number[]) => () => all.map((height, index) => ({ x: 0, y: all.slice(0, index).reduce((sum, each) => sum + each, 0), width: 900, height, bars: { first: index * 2 + 1, last: index * 2 + 2 }, svg: blank }));
  const limit = MAX_DRAWN_HEIGHT - 2 * IMAGE_MARGIN;
  const shown = async (layout: ReturnType<typeof heights>) => {
    const reply = await render(request(guitar(8), { budget: eight }), { layout });
    if (!reply.ok || reply.result.kind !== 'rendered') throw new Error('not drawn');
    return reply.result;
  };

  it('ends the result before it, and the hint starts at it, although the system after it would fit', async () => {
    const result = await shown(heights(1_000, 1_000, limit + 1, 1_000));
    expect(result.images.map((image) => [image.firstBar, image.lastBar])).toEqual([[1, 2], [3, 4]]);
    expect(result.continuation).toEqual({ startBar: 5, barCount: null });
  });

  it('is drawn when it is exactly as high as an image may be', async () => {
    const result = await shown(heights(1_000, 1_000, limit, 1_000));
    expect(result.images.map((image) => image.height)).toEqual([1_040, 1_040, MAX_DRAWN_HEIGHT, 1_040]);
    expect(result.continuation).toBeNull();
    expect((await shown(heights(limit))).images.map((image) => image.height)).toEqual([MAX_DRAWN_HEIGHT]);
  });
});

describe('text that the bundled fonts cannot draw', () => {
  const japanese = String.fromCodePoint(0x65e5, 0x672c, 0x8a9e);
  const titled = guitar(2, 'Song ' + japanese + ' ' + japanese);

  it('is named in a note, each character once', async () => {
    const result = await drawn(titled);
    expect(result.notes).toEqual([{ kind: 'missing-glyphs', characters: [...japanese], count: 3 }]);
  });

  it('a single one is named too', async () => {
    const [first] = [...japanese];
    expect((await drawn(guitar(2, 'Song ' + first))).notes).toEqual([{ kind: 'missing-glyphs', characters: [first], count: 1 }]);
  });

  it('written without quotes counts too', async () => {
    const result = await drawn(':4 3.3 {txt ' + japanese + '} 4.3 5.3 6.3');
    expect(result.notes).toEqual([{ kind: 'missing-glyphs', characters: [...japanese], count: 3 }]);
  });

  it('names twenty characters at most and counts all of them', async () => {
    const many = Array.from({ length: 30 }, (_, index) => String.fromCodePoint(0x4e00 + index));
    const result = await drawn(guitar(2, many.join('')));
    expect(result.notes).toEqual([{ kind: 'missing-glyphs', characters: many.slice(0, 20), count: 30 }]);
  });

  it('raises no note for Latin, Greek and Cyrillic text', async () => {
    expect((await drawn(guitar(2, 'Größe, Ελληνικά, Привет'))).notes).toEqual([]);
  });

  it('raises no note once a folder of extra fonts is loaded, because what those can draw is not known', async () => {
    const fonts = folder();
    copyFileSync(resolve('fonts/NotoSans-Regular.otf'), join(fonts, 'extra.otf'));
    expect((await drawn(titled, { fontDir: fonts })).notes).toEqual([]);
  });

  it('still raises the note when the folder holds no font', async () => {
    expect((await drawn(titled, { fontDir: folder() })).notes).toHaveLength(1);
  });

  it('a folder that cannot be read is a failure of the render, not a crash', async () => {
    const failure = await refusal(titled, { fontDir: '/nowhere/alphatex-fonts' });
    expect(failure.code).toBe('render-failed');
    expect(failure.message).toContain('The score could not be drawn. ');
    expect(failure.message).toContain(join('/nowhere/alphatex-fonts'));
  });
});

describe('a character that no image can show', () => {
  const titled = (code: number) => guitar(2, 'a' + String.fromCodePoint(code) + 'b');

  it('a control character in a drawn text is refused, and the message says which character to remove', async () => {
    for (const [code, name] of [[0x01, 'U+0001'], [0x0c, 'U+000C'], [0x1f, 'U+001F'], [0xffff, 'U+FFFF']] as const) {
      expect(await refusal(titled(code)), name).toEqual({
        code: 'render-failed',
        message: 'The score could not be drawn. A text of the score holds the character ' + name + ', which no image can show. Remove it.',
      });
    }
  });

  it('a line break or a tab in a drawn text is drawn', async () => {
    for (const code of [0x09, 0x0a, 0x0d]) expect((await drawn(titled(code))).images, String(code)).toHaveLength(1);
  });

  it('a control character in a comment does no harm', async () => {
    expect((await drawn('// a' + String.fromCodePoint(1) + 'b\n' + guitar(2))).images).toHaveLength(1);
  });
});

describe('the examples of our own guides', () => {
  it.each(guideTopics)('every one of %s is drawn whole, in one image and without a note', async (topic) => {
    for (const example of examplesOf(guideText(topic))) {
      const result = await drawn(example);
      expect(result, example).toMatchObject({ firstBar: 1, lastBar: result.totalBars, continuation: null, notes: [], report: { valid: true } });
      expect(result.images, example).toHaveLength(1);
      expect(inkOf(decoded(result.images[0])), example).toBeGreaterThan(1_000);
    }
  });
});

describe('a copyright line', () => {
  it('is drawn under the last system, inside the image', async () => {
    const plain = (await drawn(guitar(2))).images[0];
    const marked = (await drawn('\\copyright "Someone"\n' + guitar(2))).images[0];
    expect(marked.height).toBeGreaterThan(plain.height + 10);
    const rows = inkRows(decoded(marked)) as readonly [number, number];
    // The descenders of its last line reach a pixel or two into the lower margin, and are whole.
    expect(rows[1]).toBeLessThan(marked.height - IMAGE_MARGIN / 2);
    expect(rows[1]).toBeGreaterThan(plain.height - IMAGE_MARGIN);
  });
});

describe('a render that fails', () => {
  it('because alphaTab draws no system: a failure that says so', async () => {
    const reply = await render(request(guitar(2)), { layout: () => [{ x: 0, y: 35, width: 900, height: 49, bars: null, svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' }] });
    expect(reply).toEqual({ ok: false, failure: { code: 'render-failed', message: 'The score could not be drawn. alphaTab drew no bar of it.' } });
  });

  it('because alphaTab fails: its words are passed on', async () => {
    const reply = await render(request(guitar(2)), {
      layout: () => {
        throw new Error('The layout broke.');
      },
    });
    expect(reply).toEqual({ ok: false, failure: { code: 'render-failed', message: 'The score could not be drawn. The layout broke.' } });
  });

  it('because something that is no error object was thrown: that is passed on as it is', async () => {
    const reply = await render(request(guitar(2)), {
      layout: () => {
        throw 'a bare string';
      },
    });
    expect(reply).toEqual({ ok: false, failure: { code: 'render-failed', message: 'The score could not be drawn. a bare string' } });
  });

  it('because a part is no drawing: the next request is still answered', async () => {
    const reply = await render(request(guitar(2)), { layout: () => [{ x: 0, y: 0, width: 900, height: 100, bars: { first: 1, last: 2 }, svg: 'nothing' }] });
    expect(reply).toMatchObject({ ok: false, failure: { code: 'render-failed', message: 'The score could not be drawn. alphaTab returned a part that is not an SVG drawing.' } });
    expect((await drawn(guitar(2))).images).toHaveLength(1);
  });
});

describe('the layout', () => {
  const score = () => {
    const parsed = parse(guitar(30));
    if (!parsed.score) throw new Error('not parsed');
    return parsed.score;
  };

  it('gives the header strips first and then one strip for every system, with the bars each holds, counted from 1', () => {
    const parts = layoutParts(score(), { trackIndexes: [0], startBar: 1, barCount: 30 });
    const systems = parts.filter((part) => part.bars);
    expect(parts.slice(0, 2).map((part) => part.bars)).toEqual([null, null]);
    expect(systems[0]?.bars).toEqual({ first: 1, last: 3 });
    expect(systems.at(-1)?.bars?.last).toBe(30);
    expect(systems.map((part) => part.bars?.first)).toEqual(systems.map((_, index) => index * 3 + 1));
    for (const part of parts) expect(part).toMatchObject({ x: 0, width: 900 });
    expect(parts.every((part) => part.svg.startsWith('<svg '))).toBe(true);
    // Each strip lies under the one before it.
    expect(parts.slice(1).map((part) => part.y)).toEqual(parts.slice(0, -1).map((part) => part.y + part.height));
  });

  it('lays out the range it is given, with the numbers of the bars in the whole score', () => {
    const parts = layoutParts(score(), { trackIndexes: [0], startBar: 11, barCount: 6 });
    expect(parts.flatMap((part) => (part.bars ? [[part.bars.first, part.bars.last]] : []))).toEqual([[11, 13], [14, 16]]);
  });

  it('names the bundled fonts for all text, so that nothing depends on the fonts of the machine', () => {
    const parts = layoutParts(score(), { trackIndexes: [0], startBar: 1, barCount: 3 });
    const families = new Set(parts.flatMap((part) => [...part.svg.matchAll(/font:[^;]*px (?<family>[^;]*);/g)].map((match) => match.groups?.['family'])));
    expect([...families].sort()).toEqual(['"Noto Sans"', '"Noto Serif"']);
  });

  it('passes on what alphaTab says when it cannot draw', () => {
    expect(() => layoutParts({} as never, { trackIndexes: [0], startBar: 1, barCount: 1 })).toThrow();
  });
});

describe('what is laid out', () => {
  const size = { tracks: 3, bars: 40 };
  const asked = (part: Partial<RenderRequest> = {}) => selectionOf({ tracks: 'all', startBar: 1, barCount: 'to-end', budget: one, ...part }, size);

  it('everything by default: all tracks from the first bar to the last', () => {
    expect(asked()).toEqual({ ok: true, selection: { trackIndexes: [0, 1, 2], startBar: 1, endBar: 40, barCount: 40 } });
  });

  it('a range: from the start bar, as many bars as asked for or as there are', () => {
    expect(asked({ startBar: 5, barCount: 10 })).toMatchObject({ selection: { startBar: 5, endBar: 14, barCount: 10 } });
    expect(asked({ startBar: 35, barCount: 10 })).toMatchObject({ selection: { startBar: 35, endBar: 40, barCount: 6 } });
    expect(asked({ startBar: 40 })).toMatchObject({ selection: { startBar: 40, endBar: 40, barCount: 1 } });
    expect(asked({ startBar: 40, barCount: 1 })).toMatchObject({ selection: { startBar: 40, endBar: 40, barCount: 1 } });
    expect(asked({ startBar: 41 })).toMatchObject({ ok: false });
  });

  it('tracks from 1 become indexes from 0, in the order of the score', () => {
    expect(asked({ tracks: [3, 1] })).toMatchObject({ selection: { trackIndexes: [0, 2] } });
    expect(asked({ tracks: [10, 2, 1] }, )).toMatchObject({ ok: false });
    expect(selectionOf({ tracks: [10, 2, 1], startBar: 1, barCount: 'to-end', budget: one }, { tracks: 12, bars: 1 })).toMatchObject({ selection: { trackIndexes: [0, 1, 9] } });
    expect(asked({ tracks: [3] })).toMatchObject({ ok: true });
    expect(asked({ tracks: [4] })).toMatchObject({ ok: false });
  });

  it('no more bars are laid out than the images of the budget could ever show, but all that were asked for count as asked', () => {
    const long = { tracks: 1, bars: 20_000 };
    const selection = (budget: ImageBudget, part: Partial<RenderRequest> = {}) => selectionOf({ tracks: 'all', startBar: 1, barCount: 'to-end', budget, ...part }, long);
    expect(selection(one)).toMatchObject({ selection: { endBar: 20_000, barCount: MAX_BARS_PER_IMAGE } });
    expect(selection(eight)).toMatchObject({ selection: { endBar: 20_000, barCount: 8 * MAX_BARS_PER_IMAGE } });
    expect(selection(one, { startBar: 19_900 })).toMatchObject({ selection: { startBar: 19_900, endBar: 20_000, barCount: 101 } });
    expect(selection(one, { barCount: MAX_BARS_PER_IMAGE + 1 })).toMatchObject({ selection: { endBar: MAX_BARS_PER_IMAGE + 1, barCount: MAX_BARS_PER_IMAGE } });
    expect(selection(one, { barCount: MAX_BARS_PER_IMAGE - 1 })).toMatchObject({ selection: { endBar: MAX_BARS_PER_IMAGE - 1, barCount: MAX_BARS_PER_IMAGE - 1 } });
    expect(MAX_BARS_PER_IMAGE).toBe(250);
  });
});

describe('a score of very many bars', () => {
  it('is drawn from any bar without laying out the rest', async () => {
    const bars = 6_000;
    const text = Array.from({ length: bars }, () => 'r.1').join(' | ');
    const started = performance.now();
    const result = await drawn(text, { startBar: 5_000 });
    expect(result).toMatchObject({ firstBar: 5_000, totalBars: bars });
    expect(result.lastBar).toBeLessThan(5_000 + MAX_BARS_PER_IMAGE);
    expect(result.continuation).toEqual({ startBar: result.lastBar + 1, barCount: null });
    expect(performance.now() - started).toBeLessThan(15_000);
  });
});
