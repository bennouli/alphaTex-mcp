import { describe, expect, it } from 'vitest';
import { fitted, heightOf, pagesOf, systemsOf, type Page, type Part, type System } from '#dist/engine/render/split.js';
import { IMAGE_MARGIN } from '#dist/limits.js';

/** A part without bars: of the header or the footer. */
function strip(y: number, height: number): Part {
  return { x: 0, y, width: 900, height, bars: null, svg: '<svg strip/>' };
}

function systemPart(y: number, height: number, first: number, last: number): Part {
  return { x: 0, y, width: 900, height, bars: { first, last }, svg: '<svg system/>' };
}

/** Systems of the given heights, one below the other from y = 100, three bars each. */
function systems(...heights: number[]): [System, ...System[]] {
  let y = 100;
  const parts = heights.map((height, index) => {
    const part = systemPart(y, height, index * 3 + 1, index * 3 + 3);
    y += height;
    return part;
  });
  return systemsOf(parts) as [System, ...System[]];
}

const bars = (page: Page) => page.map((system) => system.bars.first + '-' + system.bars.last).join(' ');

describe('the systems of a render', () => {
  it('the parts before the first system belong to it, and those after the last system to the last', () => {
    const title = strip(35, 49);
    const tuning = strip(84, 14);
    const first = systemPart(98, 181, 1, 3);
    const second = systemPart(279, 191, 4, 6);
    const footer = strip(470, 22);
    const found = systemsOf([title, tuning, first, second, footer]);
    expect(found).toEqual([
      { parts: [title, tuning, first], top: 35, bottom: 279, bars: { first: 1, last: 3 } },
      { parts: [second, footer], top: 279, bottom: 492, bars: { first: 4, last: 6 } },
    ]);
  });

  it('a single system takes the header and the footer both', () => {
    const parts = [strip(35, 14), systemPart(49, 169, 12, 12), strip(218, 22)];
    expect(systemsOf(parts)).toEqual([{ parts, top: 35, bottom: 240, bars: { first: 12, last: 12 } }]);
  });

  it('a part without bars between two systems stays with the one above it', () => {
    const [first, second] = systemsOf([systemPart(0, 100, 1, 2), strip(100, 10), systemPart(110, 100, 3, 4)]);
    expect([first?.bottom, second?.top, first?.parts.length, second?.parts.length]).toEqual([110, 110, 2, 1]);
  });

  it('without a system there is nothing to show, whatever the header holds', () => {
    expect(systemsOf([strip(35, 49), strip(84, 14)])).toEqual([]);
    expect(systemsOf([])).toEqual([]);
  });
});

describe('the height of an image', () => {
  it('is the height of its systems with a margin above and below, in whole pixels', () => {
    expect(heightOf(systems(200))).toBe(200 + 2 * IMAGE_MARGIN);
    expect(heightOf(systems(200, 150.25))).toBe(351 + 2 * IMAGE_MARGIN);
    expect(IMAGE_MARGIN).toBeGreaterThan(0);
  });
});

describe('splitting into images', () => {
  const room = (height: number) => height + 2 * IMAGE_MARGIN;

  it('fills an image with systems up to the height limit and cuts only between systems', () => {
    const pages = pagesOf(systems(200, 200, 200, 200, 200), room(450));
    expect(pages.map(bars)).toEqual(['1-3 4-6', '7-9 10-12', '13-15']);
  });

  it('a system that ends exactly at the limit still fits, one pixel more starts the next image', () => {
    expect(pagesOf(systems(200, 200), room(400)).map(bars)).toEqual(['1-3 4-6']);
    expect(pagesOf(systems(200, 201), room(400)).map(bars)).toEqual(['1-3', '4-6']);
  });

  it('a system that alone is higher than the limit becomes an image of its own, whole', () => {
    const pages = pagesOf(systems(100, 900, 100, 100), room(300));
    expect(pages.map(bars)).toEqual(['1-3', '4-6', '7-9 10-12']);
    expect(pages.map(heightOf)).toEqual([room(100), room(900), room(200)]);
  });

  it('the header and the first system stay in one image, even when they alone exceed the limit', () => {
    const header = strip(35, 136);
    const first = systemPart(171, 1570, 1, 3);
    const second = systemPart(1741, 1570, 4, 4);
    const pages = pagesOf(systemsOf([header, first, second]) as [System, ...System[]], 1568);
    expect(pages.map((page) => page.flatMap((system) => system.parts))).toEqual([[header, first], [second]]);
    expect(heightOf(pages[0])).toBe(1706 + 2 * IMAGE_MARGIN);
  });

  it('one system gives one image', () => {
    expect(pagesOf(systems(150), 1568).map(bars)).toEqual(['1-3']);
  });
});

/** Stands in for the encoder: an image costs 100 characters for every system. */
function encoder(costOfSystem = 100) {
  const calls: string[] = [];
  const encode = (page: Page) => {
    calls.push(bars(page));
    return { base64: 'x'.repeat(page.length * costOfSystem), shows: bars(page) };
  };
  return { calls, encode };
}

describe('fitting the budget', () => {
  const three = pagesOf(systems(200, 200, 200, 200, 200, 200), 400 + 2 * IMAGE_MARGIN);

  it('everything that fits is returned, each image encoded once', () => {
    const { calls, encode } = encoder();
    const images = fitted(three, { maxImages: 8, maxBase64Chars: 600 }, encode);
    expect(images.map((image) => image.shows)).toEqual(['1-3 4-6', '7-9 10-12', '13-15 16-18']);
    expect(calls).toEqual(['1-3 4-6', '7-9 10-12', '13-15 16-18']);
  });

  it('keeps at most the allowed number of images, and does not encode the others', () => {
    const { calls, encode } = encoder();
    expect(fitted(three, { maxImages: 2, maxBase64Chars: 10_000 }, encode).map((image) => image.shows)).toEqual(['1-3 4-6', '7-9 10-12']);
    expect(fitted(three, { maxImages: 1, maxBase64Chars: 10_000 }, encode).map((image) => image.shows)).toEqual(['1-3 4-6']);
    expect(calls).toEqual(['1-3 4-6', '7-9 10-12', '1-3 4-6']);
  });

  it('over the characters: the last image loses systems from its end until the result fits', () => {
    const { calls, encode } = encoder();
    const images = fitted(three, { maxImages: 8, maxBase64Chars: 599 }, encode);
    expect(images.map((image) => image.shows)).toEqual(['1-3 4-6', '7-9 10-12', '13-15']);
    expect(calls).toEqual(['1-3 4-6', '7-9 10-12', '13-15 16-18', '13-15']);
  });

  it('an image loses one system at a time, always the last, so that the bars it shows have no gap', () => {
    const { calls, encode } = encoder();
    const page = pagesOf(systems(100, 100, 100, 100), 1_000);
    expect(fitted(page, { maxImages: 1, maxBase64Chars: 250 }, encode).map((image) => image.shows)).toEqual(['1-3 4-6']);
    expect(calls).toEqual(['1-3 4-6 7-9 10-12', '1-3 4-6 7-9', '1-3 4-6']);
  });

  it('an image of which not even the first system fits is left out, and nothing after it is tried', () => {
    const { calls, encode } = encoder();
    const images = fitted(three, { maxImages: 8, maxBase64Chars: 250 }, encode);
    expect(images.map((image) => image.shows)).toEqual(['1-3 4-6']);
    expect(calls).toEqual(['1-3 4-6', '7-9 10-12', '7-9']);
  });

  it('nothing follows an image that lost a system, even if a later image would fit', () => {
    const uneven = [...pagesOf(systems(200, 200, 200), 400 + 2 * IMAGE_MARGIN)] as [Page, ...Page[]];
    // The first image fits only without its second system. The small last image would fit the rest of the budget.
    const encode = (page: Page) => ({ base64: 'x'.repeat(bars(page) === '7-9' ? 10 : page.length * 100), shows: bars(page) });
    const images = fitted(uneven, { maxImages: 8, maxBase64Chars: 199 }, encode);
    expect(images.map((image) => image.shows)).toEqual(['1-3']);
  });

  it('a result that fits to the last character is kept whole', () => {
    const { encode } = encoder();
    expect(fitted(three, { maxImages: 2, maxBase64Chars: 400 }, encode).map((image) => image.shows)).toEqual(['1-3 4-6', '7-9 10-12']);
    expect(fitted(three, { maxImages: 2, maxBase64Chars: 399 }, encode).map((image) => image.shows)).toEqual(['1-3 4-6', '7-9']);
  });

  it('the first system is returned even when it alone is over the budget', () => {
    const { calls, encode } = encoder();
    const images = fitted(three, { maxImages: 8, maxBase64Chars: 50 }, encode);
    expect(images.map((image) => image.shows)).toEqual(['1-3']);
    expect(images[0].base64.length).toBe(100);
    expect(calls).toEqual(['1-3 4-6', '1-3']);
  });
});
