import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { coveredRanges, loadFonts, missingCharacters } from '#dist/engine/render/fonts.js';
import { coveredCodePoints, rangesOf } from './support/cmap.js';

const bundled = ['NotoSans-Regular.otf', 'NotoSans-Bold.otf', 'NotoSans-Italic.otf', 'NotoSerif-Regular.otf', 'NotoSerif-Bold.otf', 'NotoSerif-Italic.otf'];
const bravura = createRequire(import.meta.url).resolve('@coderline/alphatab/font/Bravura.otf');
const point = (code: number) => String.fromCodePoint(code);

const temporary: string[] = [];
function folder(): string {
  const path = mkdtempSync(join(tmpdir(), 'alphatex-fonts-'));
  temporary.push(path);
  return path;
}
afterAll(() => {
  for (const path of temporary) rmSync(path, { recursive: true, force: true });
});

describe('the bundled fonts', () => {
  it('are the six Noto files with their licence, in the folder the package ships', () => {
    expect(readdirSync(resolve('fonts')).sort()).toEqual([...bundled, 'OFL.txt'].sort());
    expect(readFileSync(resolve('fonts/OFL.txt'), 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1');
    const shipped: { files: string[] } = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
    expect(shipped.files).toContain('fonts');
  });

  it('are loaded with the music font of alphaTab, and nothing else', () => {
    const fonts = loadFonts(null);
    expect(fonts.extra).toBe(0);
    const sizes = [bravura, ...bundled.map((name) => resolve('fonts', name))].map((path) => readFileSync(path).length);
    expect(fonts.buffers.map((buffer) => buffer.length)).toEqual(sizes);
    expect(Buffer.from(fonts.buffers[0] as Uint8Array).equals(readFileSync(bravura))).toBe(true);
  });

  it('are read once', () => {
    expect(loadFonts(null)).toBe(loadFonts(null));
  });
});

describe('the table of characters the loaded fonts can draw', () => {
  it('is exactly what the font files map: a character that any of the seven files has is drawn, because resvg falls back to the others', () => {
    const covered = new Set<number>();
    for (const path of [bravura, ...bundled.map((name) => resolve('fonts', name))]) for (const code of coveredCodePoints(path)) covered.add(code);
    expect(coveredRanges.map(([first, last]) => [first, last])).toEqual(rangesOf(covered));
  });

  it('holds Latin, Greek and Cyrillic, and the music signs of the music font', () => {
    const has = (code: number) => coveredRanges.some(([first, last]) => code >= first && code <= last);
    expect(['A', 'z', '0', 'ß', 'é', 'Ω', 'я', '€', '♯', '♪'].filter((character) => !has(character.codePointAt(0) as number))).toEqual([]);
    expect(has(0x65e5)).toBe(false);
  });
});

describe('the characters of a score that no bundled font can draw', () => {
  it('none in Latin, Greek and Cyrillic text with accents, signs and music symbols', () => {
    expect(missingCharacters(['Größe & Übung', 'Ελληνικά', 'Привет', 'B♭ – “quoted” … 100 €', 'café ½'])).toEqual([]);
  });

  it('each missing character once, in the order the score writes them', () => {
    expect(missingCharacters([point(0x65e5) + point(0x672c), 'a' + point(0x8a9e) + point(0x65e5) + 'b'])).toEqual([point(0x65e5), point(0x672c), point(0x8a9e)]);
  });

  it('a character outside the basic plane counts as one character', () => {
    const guitar = point(0x1f3b8);
    expect(missingCharacters(['solo ' + guitar + guitar])).toEqual([guitar]);
  });

  it('line breaks, tabs and other control characters are no characters to draw', () => {
    expect(missingCharacters(['one\ntwo\tthree\r' + point(0x1b) + point(0x7f) + point(0x85) + point(0x9f)])).toEqual([]);
    expect(missingCharacters(['', 'a'])).toEqual([]);
  });

  it('a variation selector is never named: it only picks a form of the character before it, and nothing is drawn for it', () => {
    const heart = point(0x2764);
    expect(missingCharacters([heart + point(0xfe0f), 'x' + point(0xfe01)])).toEqual([heart]);
    // The characters beside the selectors are still judged.
    expect(missingCharacters([point(0xfdff) + point(0xfe10)])).toEqual([point(0xfdff), point(0xfe10)]);
  });

  it('the first and the last character of a range are drawn, their neighbours outside are not', () => {
    // Basic Latin runs from the space to the tilde. Before it lie control characters, after it the delete character.
    const [first, last] = coveredRanges.find(([from]) => from === 0x20) as readonly [number, number];
    expect([first, last]).toEqual([0x20, 0x7e]);
    // Cyrillic ends at U+052F, and U+0530 is not assigned.
    expect(missingCharacters([point(0x52f) + point(0x530) + point(0x531)])).toEqual([point(0x530), point(0x531)]);
    // U+0378 and U+0379 lie between two ranges of Greek.
    expect(missingCharacters([point(0x377) + point(0x378) + point(0x379) + point(0x37a)])).toEqual([point(0x378), point(0x379)]);
  });
});

describe('a folder of extra fonts', () => {
  it('adds its font files to the bundled ones: .otf, .ttf and .ttc in any letter case, nothing else, and not from folders inside it', () => {
    const path = folder();
    copyFileSync(resolve('fonts/NotoSans-Regular.otf'), join(path, 'b-copy.OTF'));
    writeFileSync(join(path, 'a-fake.ttf'), 'ttf');
    writeFileSync(join(path, 'c-fake.ttc'), 'collection');
    writeFileSync(join(path, 'readme.txt'), 'no font');
    writeFileSync(join(path, 'otf'), 'no font either');
    mkdirSync(join(path, 'inner.otf'));
    const fonts = loadFonts(path);
    expect(fonts.extra).toBe(3);
    expect(fonts.buffers).toHaveLength(7 + 3);
    expect(fonts.buffers.slice(7).map((buffer) => buffer.length)).toEqual([3, readFileSync(resolve('fonts/NotoSans-Regular.otf')).length, 10]);
  });

  it('without a font file in it changes nothing', () => {
    const path = folder();
    writeFileSync(join(path, 'notes.md'), 'x');
    const fonts = loadFonts(path);
    expect(fonts.extra).toBe(0);
    expect(fonts.buffers).toHaveLength(7);
  });

  it('is read once for each folder', () => {
    const path = folder();
    expect(loadFonts(path)).toBe(loadFonts(path));
    expect(loadFonts(path)).not.toBe(loadFonts(null));
  });

  it('that does not exist is an error that names it', () => {
    expect(() => loadFonts('/nowhere/alphatex-fonts')).toThrow(join('/nowhere/alphatex-fonts'));
  });
});
