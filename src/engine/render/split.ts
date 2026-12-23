/**
 * From alphaTab's partial results to images. alphaTab lays a score out as one tall page and
 * hands it over in horizontal strips: some for the header, then one for every system. An image is
 * cut only between systems, so nothing is ever cropped.
 */
import { IMAGE_MARGIN } from '../../limits.js';
import type { ImageBudget } from '../../shapes.js';

/** Bars counted from 1. */
export interface BarSpan {
  readonly first: number;
  readonly last: number;
}

/** One partial result of alphaTab: a strip of the page as an SVG drawing of its own. */
export interface Part {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** The bars of a system. A strip of the header or the footer has none. */
  readonly bars: BarSpan | null;
  readonly svg: string;
}

/**
 * A system with every strip that must stay with it: the header before the first system, which
 * carries alphaTab's credit, and the footer after the last.
 */
export interface System {
  readonly parts: readonly Part[];
  readonly top: number;
  readonly bottom: number;
  readonly bars: BarSpan;
}

/** The systems of one image. */
export type Page = readonly [System, ...System[]];

function systemOf(parts: readonly Part[], bars: BarSpan): System {
  return { parts, bars, top: Math.min(...parts.map((part) => part.y)), bottom: Math.max(...parts.map((part) => part.y + part.height)) };
}

/** The parts of a render as systems. A strip without bars goes to the system above it, or to the first system when none is above. */
export function systemsOf(parts: readonly Part[]): System[] {
  const systems: { parts: Part[]; bars: BarSpan }[] = [];
  let header: Part[] = [];
  for (const part of parts) {
    if (part.bars) {
      systems.push({ parts: [...header, part], bars: part.bars });
      header = [];
    } else (systems.at(-1)?.parts || header).push(part);
  }
  return systems.map((system) => systemOf(system.parts, system.bars));
}

/** The height of the image of these systems in pixels: the systems, and a margin above and below. */
export function heightOf(page: Page): number {
  const bottom = Math.max(...page.map((system) => system.bottom));
  return Math.ceil(bottom - page[0].top) + 2 * IMAGE_MARGIN;
}

/** The bars that the image of these systems shows. */
export function barsOf(page: Page): BarSpan {
  return { first: page[0].bars.first, last: Math.max(...page.map((system) => system.bars.last)) };
}

/**
 * Splits the systems into images of at most `maxHeight` pixels. A system that alone is higher
 * becomes an image of its own, whole.
 */
export function pagesOf(systems: readonly [System, ...System[]], maxHeight: number): [Page, ...Page[]] {
  const [first, ...rest] = systems;
  let page: [System, ...System[]] = [first];
  const pages: [Page, ...Page[]] = [page];
  for (const system of rest) {
    if (heightOf([...page, system]) <= maxHeight) page.push(system);
    else {
      page = [system];
      pages.push(page);
    }
  }
  return pages;
}

/** What the budget counts of an image. */
interface Sized {
  readonly base64: string;
}

/** The most of a page that fits into the room: the page, or its first systems. */
interface Fit<Image> {
  readonly image: Image;
  /** False when not even the first system fits. The image is then that of the first system alone. */
  readonly fits: boolean;
  /** Whether the image shows every system of the page. */
  readonly whole: boolean;
}

function largestFit<Image extends Sized>(page: Page, room: number, encode: (page: Page) => Image): Fit<Image> {
  let shown = page;
  for (;;) {
    const image = encode(shown);
    const fits = image.base64.length <= room;
    const [first, ...rest] = shown;
    if (fits || rest.length === 0) return { image, fits, whole: fits && shown.length === page.length };
    shown = [first, ...rest.slice(0, -1)];
  }
}

/**
 * The images of a result: at most `maxImages`, with at most `maxBase64Chars` together. An image that
 * does not fit loses systems from its end, and nothing follows an image that lost one. The first
 * system of the first page is returned whatever its size, because it carries alphaTab's credit.
 * @param encode Draws a page. It is called once for every page that fits, and again for each system a page loses.
 */
export function fitted<Image extends Sized>(pages: readonly [Page, ...Page[]], budget: ImageBudget, encode: (page: Page) => Image): [Image, ...Image[]] {
  const [firstPage, ...laterPages] = pages;
  const first = largestFit(firstPage, budget.maxBase64Chars, encode);
  const images: [Image, ...Image[]] = [first.image];
  let room = budget.maxBase64Chars - first.image.base64.length;
  let whole = first.whole;
  for (const page of laterPages.slice(0, budget.maxImages - 1)) {
    if (!whole) break;
    const next = largestFit(page, room, encode);
    if (!next.fits) break;
    images.push(next.image);
    room -= next.image.base64.length;
    whole = next.whole;
  }
  return images;
}
