/**
 * A picture as an 8-bit palette PNG. A drawn score has well under 256 colours, so this loses
 * nothing and takes about 40% of the bytes of the RGBA file that resvg writes.
 */
import { deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Most colours a palette of 8 bits holds. */
const PALETTE_SIZE = 256;

/** The row filter "Up": every byte is stored as its difference to the byte above. Most rows of a score repeat the row above. */
const FILTER_UP = 2;

function crcOfByte(byte: number): number {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
}

const crcTable = Array.from({ length: 256 }, (_, byte) => crcOfByte(byte));

/** The checksum that every chunk of a PNG ends with. Node has its own only from 22.2 on. */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crcTable[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** The pixels as numbers of a palette. */
interface Indexed {
  /** One byte for every pixel. */
  readonly indexes: Uint8Array;
  /** The colours in the order of their numbers, three bytes each. */
  readonly palette: Uint8Array;
}

/** Null when the picture has more colours than a palette holds, or a pixel that is not opaque. */
function indexed(rgba: Uint8Array): Indexed | null {
  const numbers = new Map<number, number>();
  const indexes = new Uint8Array(rgba.length / 4);
  for (let pixel = 0; pixel < indexes.length; pixel++) {
    const at = pixel * 4;
    if (rgba[at + 3] !== 255) return null;
    const colour = ((rgba[at] as number) << 16) | ((rgba[at + 1] as number) << 8) | (rgba[at + 2] as number);
    let number = numbers.get(colour);
    if (number === undefined) {
      if (numbers.size === PALETTE_SIZE) return null;
      number = numbers.size;
      numbers.set(colour, number);
    }
    indexes[pixel] = number;
  }
  const palette = new Uint8Array(numbers.size * 3);
  for (const [colour, number] of numbers) palette.set([colour >> 16, (colour >> 8) & 0xff, colour & 0xff], number * 3);
  return { indexes, palette };
}

/** The rows as a PNG stores them: a filter byte, then every pixel as its difference to the pixel above. */
function filtered(indexes: Uint8Array, width: number, height: number): Uint8Array {
  const rows = new Uint8Array(height * (width + 1));
  for (let y = 0; y < height; y++) {
    rows[y * (width + 1)] = FILTER_UP;
    for (let x = 0; x < width; x++) {
      const above = y === 0 ? 0 : (indexes[(y - 1) * width + x] as number);
      rows[y * (width + 1) + 1 + x] = ((indexes[y * width + x] as number) - above) & 0xff;
    }
  }
  return rows;
}

function header(width: number, height: number): Buffer {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  // 8 bits per pixel, colour type 3 (palette); compression, filter method and interlace stay 0.
  data[8] = 8;
  data[9] = 3;
  return data;
}

/**
 * @param rgba Four bytes for every pixel, row by row.
 * @returns Null when the pixels do not fit a palette. Nothing is ever rounded to make them fit.
 */
export function palettePng(rgba: Uint8Array, width: number, height: number): Buffer | null {
  const picture = indexed(rgba);
  if (!picture) return null;
  const data = deflateSync(filtered(picture.indexes, width, height), { level: 9 });
  return Buffer.concat([SIGNATURE, chunk('IHDR', header(width, height)), chunk('PLTE', picture.palette), chunk('IDAT', data), chunk('IEND', new Uint8Array(0))]);
}

/**
 * The PNG to send for a picture: the palette PNG when the pixels fit one.
 * @param otherwise Makes another PNG of the same pixels. It is asked only when they do not fit.
 */
export function pngOf(rgba: Uint8Array, width: number, height: number, otherwise: () => Uint8Array): Buffer {
  return palettePng(rgba, width, height) || Buffer.from(otherwise());
}
