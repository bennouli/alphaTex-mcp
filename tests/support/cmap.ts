import { readFileSync } from 'node:fs';

/** One subtable of a font's character map, as read from the file. */
interface Subtable {
  readonly offset: number;
  readonly format: number;
}

function subtables(font: Buffer): Subtable[] {
  const tableCount = font.readUInt16BE(4);
  for (let table = 0; table < tableCount; table++) {
    const record = 12 + table * 16;
    if (font.toString('latin1', record, record + 4) !== 'cmap') continue;
    const cmap = font.readUInt32BE(record + 8);
    return Array.from({ length: font.readUInt16BE(cmap + 2) }, (_, index) => {
      const offset = cmap + font.readUInt32BE(cmap + 4 + index * 8 + 4);
      return { offset, format: font.readUInt16BE(offset) };
    });
  }
  throw new Error('The font has no cmap table.');
}

/** Format 12: groups of code points that follow each other. */
function segmentedCoverage(font: Buffer, offset: number, covered: Set<number>): void {
  const groups = font.readUInt32BE(offset + 12);
  for (let group = 0; group < groups; group++) {
    const record = offset + 16 + group * 12;
    const start = font.readUInt32BE(record);
    const end = font.readUInt32BE(record + 4);
    const glyph = font.readUInt32BE(record + 8);
    for (let point = start; point <= end; point++) if (glyph + (point - start) !== 0) covered.add(point);
  }
}

/** Format 4: the segments of the basic plane. */
function basicPlaneCoverage(font: Buffer, offset: number, covered: Set<number>): void {
  const doubled = font.readUInt16BE(offset + 6);
  const ends = offset + 14;
  const starts = ends + doubled + 2;
  const deltas = starts + doubled;
  const ranges = deltas + doubled;
  for (let segment = 0; segment < doubled; segment += 2) {
    const end = font.readUInt16BE(ends + segment);
    const start = font.readUInt16BE(starts + segment);
    const delta = font.readInt16BE(deltas + segment);
    const range = font.readUInt16BE(ranges + segment);
    for (let point = start; point <= end && point !== 0xffff; point++) {
      const stored = range === 0 ? point : font.readUInt16BE(ranges + segment + range + (point - start) * 2);
      const glyph = range !== 0 && stored === 0 ? 0 : (stored + delta) & 0xffff;
      if (glyph !== 0) covered.add(point);
    }
  }
}

/**
 * The code points that a font file maps to a glyph, read from its cmap table. A test's own reader:
 * the server has no font parser, only a table that this reader holds it to.
 */
export function coveredCodePoints(path: string): Set<number> {
  const font = readFileSync(path);
  const covered = new Set<number>();
  for (const { offset, format } of subtables(font)) {
    if (format === 12) segmentedCoverage(font, offset, covered);
    if (format === 4) basicPlaneCoverage(font, offset, covered);
  }
  if (covered.size === 0) throw new Error(path + ' maps no code point in a format this reader knows.');
  return covered;
}

/** A set of code points as ranges, each [first, last]. */
export function rangesOf(points: ReadonlySet<number>): [number, number][] {
  const ranges: [number, number][] = [];
  for (const point of [...points].sort((a, b) => a - b)) {
    const last = ranges[ranges.length - 1];
    if (last && last[1] === point - 1) last[1] = point;
    else ranges.push([point, point]);
  }
  return ranges;
}
