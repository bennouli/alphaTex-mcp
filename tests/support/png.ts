import { crc32, inflateSync } from 'node:zlib';

/** What a PNG file holds, read without any code of the server. */
export interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly bitDepth: number;
  /** 3 is a palette image, 6 is RGBA. */
  readonly colourType: number;
  /** The chunk types in file order. */
  readonly chunks: readonly string[];
  /** How many colours the palette holds. Null without a palette. */
  readonly paletteSize: number | null;
  /** Four bytes for every pixel, row by row. */
  readonly rgba: Uint8Array;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

interface Chunk {
  readonly type: string;
  readonly data: Buffer;
}

/** The chunks of a PNG file. Fails on a wrong signature, a wrong checksum or bytes after the end. */
function chunksOf(file: Buffer): Chunk[] {
  if (!SIGNATURE.every((byte, index) => file[index] === byte)) throw new Error('This is not a PNG file: the signature is wrong.');
  const chunks: Chunk[] = [];
  let offset = SIGNATURE.length;
  while (offset < file.length) {
    const length = file.readUInt32BE(offset);
    const type = file.toString('latin1', offset + 4, offset + 8);
    const data = file.subarray(offset + 8, offset + 8 + length);
    const stored = file.readUInt32BE(offset + 8 + length);
    const computed = crc32(file.subarray(offset + 4, offset + 8 + length));
    if (stored !== computed) throw new Error('The checksum of the chunk ' + type + ' is wrong.');
    chunks.push({ type, data });
    offset += 12 + length;
  }
  if (offset !== file.length) throw new Error('The file does not end with its last chunk.');
  return chunks;
}

function paeth(left: number, above: number, aboveLeft: number): number {
  const estimate = left + above - aboveLeft;
  const toLeft = Math.abs(estimate - left);
  const toAbove = Math.abs(estimate - above);
  const toAboveLeft = Math.abs(estimate - aboveLeft);
  if (toLeft <= toAbove && toLeft <= toAboveLeft) return left;
  return toAbove <= toAboveLeft ? above : aboveLeft;
}

/** Undoes the row filters. Returns the samples of all rows, without the filter bytes. */
function unfiltered(raw: Buffer, rowBytes: number, height: number, pixelBytes: number): Uint8Array {
  if (raw.length !== height * (rowBytes + 1)) throw new Error('The image data has ' + raw.length + ' bytes, not ' + height * (rowBytes + 1) + '.');
  const out = new Uint8Array(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (rowBytes + 1)] as number;
    for (let x = 0; x < rowBytes; x++) {
      const value = raw[y * (rowBytes + 1) + 1 + x] as number;
      const left = x >= pixelBytes ? (out[y * rowBytes + x - pixelBytes] as number) : 0;
      const above = y > 0 ? (out[(y - 1) * rowBytes + x] as number) : 0;
      const aboveLeft = y > 0 && x >= pixelBytes ? (out[(y - 1) * rowBytes + x - pixelBytes] as number) : 0;
      const predicted = [0, left, above, (left + above) >> 1, paeth(left, above, aboveLeft)][filter];
      if (predicted === undefined) throw new Error('Row ' + y + ' has the unknown filter ' + filter + '.');
      out[y * rowBytes + x] = (value + predicted) & 0xff;
    }
  }
  return out;
}

function fromPalette(samples: Uint8Array, palette: Buffer): Uint8Array {
  const rgba = new Uint8Array(samples.length * 4);
  samples.forEach((index, pixel) => {
    if (index * 3 + 2 >= palette.length) throw new Error('Pixel ' + pixel + ' uses the colour ' + index + ', which the palette does not have.');
    rgba.set([palette[index * 3] as number, palette[index * 3 + 1] as number, palette[index * 3 + 2] as number, 255], pixel * 4);
  });
  return rgba;
}

/** Reads a PNG of 8 bits per sample, with a palette or as RGBA, and checks every checksum on the way. */
export function decodePng(png: Uint8Array): DecodedPng {
  const chunks = chunksOf(Buffer.from(png));
  const header = chunks[0];
  if (header?.type !== 'IHDR' || header.data.length !== 13) throw new Error('The file does not start with a header chunk.');
  const width = header.data.readUInt32BE(0);
  const height = header.data.readUInt32BE(4);
  const [bitDepth, colourType, compression, filterMethod, interlace] = header.data.subarray(8);
  if (bitDepth !== 8 || compression !== 0 || filterMethod !== 0 || interlace !== 0) throw new Error('Only plain images of 8 bits per sample are read here.');
  const palette = chunks.find((chunk) => chunk.type === 'PLTE')?.data;
  const raw = inflateSync(Buffer.concat(chunks.filter((chunk) => chunk.type === 'IDAT').map((chunk) => chunk.data)));
  const types = chunks.map((chunk) => chunk.type);
  if (colourType === 3) {
    if (!palette || palette.length % 3 !== 0) throw new Error('A palette image needs a palette of whole colours.');
    return { width, height, bitDepth, colourType, chunks: types, paletteSize: palette.length / 3, rgba: fromPalette(unfiltered(raw, width, height, 1), palette) };
  }
  if (colourType === 6) return { width, height, bitDepth, colourType, chunks: types, paletteSize: null, rgba: unfiltered(raw, width * 4, height, 4) };
  throw new Error('Colour type ' + colourType + ' is not read here.');
}

/** The pixels of a rectangle of an image, as one array. */
export function region(image: DecodedPng, left: number, top: number, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) out.set(image.rgba.subarray(((top + y) * image.width + left) * 4, ((top + y) * image.width + left + width) * 4), y * width * 4);
  return out;
}

/** How many pixels of an image are not white. */
export function inkOf(image: DecodedPng): number {
  let ink = 0;
  for (let index = 0; index < image.rgba.length; index += 4) if ((image.rgba[index] as number) + (image.rgba[index + 1] as number) + (image.rgba[index + 2] as number) < 3 * 255) ink++;
  return ink;
}

/** The rows of an image that hold a pixel that is not white, as [first, last]. Null for a white image. */
export function inkRows(image: DecodedPng): readonly [number, number] | null {
  let first = -1;
  let last = -1;
  for (let y = 0; y < image.height; y++) {
    const row = image.rgba.subarray(y * image.width * 4, (y + 1) * image.width * 4);
    if (row.every((sample) => sample === 255)) continue;
    if (first === -1) first = y;
    last = y;
  }
  return first === -1 ? null : [first, last];
}
