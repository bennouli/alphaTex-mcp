import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { palettePng, pngOf } from '#dist/engine/render/png.js';
import { decodePng } from './support/png.js';

/** Pixels from colours: every entry is [red, green, blue] of one pixel, row by row. */
function pixels(colours: readonly (readonly [number, number, number])[], alpha = 255): Uint8Array {
  return Uint8Array.from(colours.flatMap(([red, green, blue]) => [red, green, blue, alpha]));
}

/** A repeatable sequence of numbers below `bound`. */
function sequence(seed: number, bound: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state % bound;
  };
}

/** An image of `colours` different colours in a repeatable order. */
function image(width: number, height: number, colours: number, seed = 7): Uint8Array {
  const next = sequence(seed, colours);
  const all = Array.from({ length: width * height }, (_, index) => {
    // The first pixels use every colour once, the rest pick among them.
    const colour = index < colours ? index : next();
    return [colour & 0xff, (colour >> 8) & 0xff, (colour * 7) & 0xff] as const;
  });
  return pixels(all);
}

const WHITE = [255, 255, 255] as const;
const BLACK = [0, 0, 0] as const;
const RED = [200, 0, 0] as const;

describe('a palette PNG', () => {
  it('decodes to exactly the pixels it was made from', () => {
    const rgba = image(37, 23, 90);
    const png = palettePng(rgba, 37, 23);
    expect(png).not.toBeNull();
    const decoded = decodePng(png as Buffer);
    expect({ width: decoded.width, height: decoded.height }).toEqual({ width: 37, height: 23 });
    expect(Buffer.from(decoded.rgba).equals(Buffer.from(rgba))).toBe(true);
  });

  it('is an image of 8 bits per pixel with a palette of exactly the colours used, in four chunks', () => {
    const png = palettePng(pixels([WHITE, BLACK, RED, WHITE, WHITE, BLACK]), 3, 2) as Buffer;
    const decoded = decodePng(png);
    expect(decoded).toMatchObject({ bitDepth: 8, colourType: 3, paletteSize: 3, chunks: ['IHDR', 'PLTE', 'IDAT', 'IEND'] });
    expect([...decoded.rgba]).toEqual([...pixels([WHITE, BLACK, RED, WHITE, WHITE, BLACK])]);
  });

  it('ends with the empty end chunk that every PNG ends with, byte for byte', () => {
    const png = palettePng(pixels([WHITE, BLACK]), 2, 1) as Buffer;
    expect(png.subarray(-12).toString('hex')).toBe('0000000049454e44ae426082');
  });

  it('keeps every row apart: rows that repeat, rows that differ, and a single column', () => {
    const rows = [WHITE, BLACK, RED, RED, BLACK, WHITE, WHITE, BLACK, RED, BLACK, BLACK, BLACK];
    for (const [width, height] of [[3, 4], [4, 3], [1, 12], [12, 1], [2, 6]] as const) {
      const decoded = decodePng(palettePng(pixels(rows), width, height) as Buffer);
      expect([decoded.width, decoded.height, ...decoded.rgba], width + 'x' + height).toEqual([width, height, ...pixels(rows)]);
    }
  });

  it('holds up to 256 colours, and gives nothing for one more', () => {
    const full = palettePng(image(20, 20, 256), 20, 20);
    expect(decodePng(full as Buffer).paletteSize).toBe(256);
    expect(Buffer.from(decodePng(full as Buffer).rgba).equals(Buffer.from(image(20, 20, 256)))).toBe(true);
    expect(palettePng(image(20, 20, 257), 20, 20)).toBeNull();
  });

  it('tells colours apart that differ in one channel only', () => {
    const near = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0], [255, 255, 254], [255, 254, 255], [254, 255, 255]] as const;
    const decoded = decodePng(palettePng(pixels(near), 7, 1) as Buffer);
    expect(decoded.paletteSize).toBe(7);
    expect([...decoded.rgba]).toEqual([...pixels(near)]);
  });

  it('gives nothing for a pixel that is not opaque, because a palette of three bytes cannot hold it', () => {
    const rgba = pixels([WHITE, BLACK, RED, WHITE]);
    rgba[11] = 254;
    expect(palettePng(rgba, 2, 2)).toBeNull();
    rgba[11] = 255;
    expect(palettePng(rgba, 2, 2)).not.toBeNull();
  });

  it('is the same file for the same pixels', () => {
    const rgba = image(30, 30, 40);
    expect((palettePng(rgba, 30, 30) as Buffer).equals(palettePng(rgba, 30, 30) as Buffer)).toBe(true);
  });

  it('is much smaller than the same pixels as RGBA rows, for a page of mostly white with a few colours', () => {
    const width = 300;
    const height = 200;
    const page = pixels(Array.from({ length: width * height }, (_, index) => (index % width === 40 || Math.floor(index / width) % 50 === 10 ? BLACK : WHITE)));
    const png = palettePng(page, width, height) as Buffer;
    // What the same rows cost without a palette: four bytes a pixel and a filter byte a row, compressed alike.
    const rows = Buffer.concat(Array.from({ length: height }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.from(page.subarray(y * width * 4, (y + 1) * width * 4))])));
    expect(png.length).toBeLessThan(deflateSync(rows, { level: 9 }).length);
    expect(png.length).toBeLessThan(600);
  });
});

describe('the PNG of an image', () => {
  it('is the palette PNG when the colours fit, and the other one is not even asked for', () => {
    const rgba = pixels([WHITE, BLACK, RED, WHITE]);
    const png = pngOf(rgba, 2, 2, () => {
      throw new Error('The other PNG was asked for.');
    });
    expect(png.equals(palettePng(rgba, 2, 2) as Buffer)).toBe(true);
  });

  it('is the other PNG when the image has more than 256 colours', () => {
    const other = Uint8Array.from([1, 2, 3]);
    expect([...pngOf(image(20, 20, 300), 20, 20, () => other)]).toEqual([1, 2, 3]);
  });
});
