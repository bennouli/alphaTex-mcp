import { describe, expect, it } from 'vitest';
import { pageSvg, withFontProperties } from '#dist/engine/render/svg.js';
import { systemsOf, type Part, type System } from '#dist/engine/render/split.js';
import { IMAGE_MARGIN, IMAGE_WIDTH } from '#dist/limits.js';

/** A text element as alphaTab 1.9.0 writes it: the style in single quotes, the family in double quotes. */
function text(font: string, content = 'Riff'): string {
  return `<text x="450" y="0" style='stroke: none; font:${font}; dominant-baseline: hanging' text-anchor="middle">${content}</text>`;
}

describe('the font rewrite', () => {
  it('writes the shorthand of a text element as four properties, because resvg ignores the shorthand', () => {
    expect(withFontProperties(text('32px "Noto Serif"'))).toBe(
      `<text x="450" y="0" style='stroke: none; font-style:normal;font-weight:normal;font-size:32px;font-family:"Noto Serif"; dominant-baseline: hanging' text-anchor="middle">Riff</text>`,
    );
  });

  it('keeps italic and bold, alone and together, and a size with a fraction', () => {
    const properties = (font: string) => /stroke: none; (?<properties>.*); dominant/.exec(withFontProperties(text(font)))?.groups?.['properties'];
    expect(properties('italic 12px "Noto Serif"')).toBe('font-style:italic;font-weight:normal;font-size:12px;font-family:"Noto Serif"');
    expect(properties('bold 14px "Noto Sans"')).toBe('font-style:normal;font-weight:bold;font-size:14px;font-family:"Noto Sans"');
    expect(properties('bold italic 10.5px "Noto Sans"')).toBe('font-style:italic;font-weight:bold;font-size:10.5px;font-family:"Noto Sans"');
    expect(properties('italic bold 9px "Noto Sans"')).toBe('font-style:italic;font-weight:bold;font-size:9px;font-family:"Noto Sans"');
  });

  it('rewrites every text element of a drawing', () => {
    const drawing = '<svg>' + text('11px "Noto Sans"', '1') + '<path d="M1,2"/>' + text('italic 12px "Noto Serif"', 'la') + '</svg>';
    const rewritten = withFontProperties(drawing);
    expect(rewritten).not.toContain('font:');
    expect(rewritten.match(/font-size:/g)).toHaveLength(2);
    expect(rewritten).toContain('<path d="M1,2"/>');
  });

  it('leaves the words of the score alone, also when they look like a shorthand', () => {
    const title = 'font:bold 12px x; and style=&apos;font:italic 9px y;&apos;';
    const rewritten = withFontProperties(text('32px "Noto Serif"', title));
    expect(rewritten).toContain('>' + title + '</text>');
    expect(rewritten).toContain('font-size:32px');
  });

  it('leaves a music symbol alone, which has no shorthand', () => {
    const symbol = '<g class="at" transform="translate(40 60)"><text style="stroke:none" text-anchor="middle">&#57424;</text></g>';
    expect(withFontProperties(symbol)).toBe(symbol);
  });

  it('leaves a shorthand alone that has no size in pixels, instead of failing', () => {
    const odd = text('caption');
    expect(withFontProperties(odd)).toBe(odd);
  });
});

function part(y: number, height: number, bars: Part['bars'], inner: string): Part {
  return { x: 0, y, width: 900, height, bars, svg: `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="900px" height="${height}px" class="at-surface-svg">${inner}</svg>` };
}

describe('the SVG of one image', () => {
  const header = part(35, 49, null, text('32px "Noto Serif"', 'Title'));
  const first = part(84, 181, { first: 1, last: 3 }, '<rect x="1" y="2" width="3" height="4"/>');
  const second = part(265, 190.5, { first: 4, last: 6 }, '<rect x="5" y="6" width="7" height="8"/>');
  const page = systemsOf([header, first, second]) as [System, ...System[]];

  it('is as wide as every image and as high as its systems with the margins', () => {
    const { svg, height } = pageSvg(page);
    expect(height).toBe(Math.ceil(455.5 - 35) + 2 * IMAGE_MARGIN);
    expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_WIDTH}" height="${height}" viewBox="0 0 ${IMAGE_WIDTH} ${height}">`)).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('places every part where alphaTab put it, moved up by the top of the image, and lets it draw over its edge', () => {
    const { svg } = pageSvg(page);
    const placed = [...svg.matchAll(/<svg x="(?<x>[^"]*)" y="(?<y>[^"]*)" overflow="visible" xmlns/g)].map((match) => [match.groups?.['x'], match.groups?.['y']]);
    expect(placed).toEqual([['0', String(IMAGE_MARGIN)], ['0', String(49 + IMAGE_MARGIN)], ['0', String(230 + IMAGE_MARGIN)]]);
    expect(svg).toContain('<rect x="1" y="2" width="3" height="4"/>');
    expect(svg).toContain('<rect x="5" y="6" width="7" height="8"/>');
  });

  it('an image further down the page starts at its own first system', () => {
    const [, later] = [systemsOf([header, first])[0], systemsOf([second])[0]] as [System, System];
    const { svg, height } = pageSvg([later]);
    expect(height).toBe(191 + 2 * IMAGE_MARGIN);
    expect(svg).toContain(`<svg x="0" y="${IMAGE_MARGIN}" overflow="visible" xmlns`);
  });

  it('names the music font for the symbols and has the shorthand of every text rewritten', () => {
    const { svg } = pageSvg(page);
    expect(svg).toContain('<style>.at{font-family:Bravura;font-size:34px;font-style:normal;font-weight:normal}</style>');
    expect(svg).toContain('font-size:32px;font-family:"Noto Serif"');
    expect(svg).not.toContain('font:32px');
  });

  it('keeps the place of a part that does not stand at the left edge', () => {
    const shifted: Part = { ...first, x: 12.5 };
    expect(pageSvg(systemsOf([shifted]) as [System, ...System[]]).svg).toContain(`<svg x="12.5" y="${IMAGE_MARGIN}" overflow="visible" xmlns`);
  });

  it('refuses a part that is no SVG drawing', () => {
    const broken: Part = { ...first, svg: '<div>not a drawing</div>' };
    expect(() => pageSvg(systemsOf([broken]) as [System, ...System[]])).toThrow('alphaTab returned a part that is not an SVG drawing');
  });
});
