/** The SVG of one image: the strips of its systems joined, in a form that resvg draws correctly. */
import { IMAGE_MARGIN, IMAGE_WIDTH } from '../../limits.js';
import { codePointName } from '../../texts.js';
import { heightOf, type Page, type Part } from './split.js';

/** How every strip of alphaTab begins. */
const OPENING = '<svg ';

/**
 * alphaTab draws every music symbol as a character of its music font inside an element of the
 * class "at", and expects a style sheet to name that font. The family is the font's own name.
 */
const MUSIC_FONT_RULE = '<style>.at{font-family:Bravura;font-size:34px;font-style:normal;font-weight:normal}</style>';

/** `italic bold 12px "Noto Serif"` as the four properties it stands for. Unchanged when it has no size in pixels. */
function properties(shorthand: string, value: string): string {
  const parts = /^(?<style>.*?)(?<size>[\d.]+px)\s+(?<family>.*)$/.exec(value)?.groups;
  if (!parts) return shorthand;
  const words = (parts['style'] as string).split(/\s+/);
  const style = words.includes('italic') ? 'italic' : 'normal';
  const weight = words.includes('bold') ? 'bold' : 'normal';
  return 'font-style:' + style + ';font-weight:' + weight + ';font-size:' + parts['size'] + ';font-family:' + parts['family'] + ';';
}

/**
 * Rewrites the `font:` shorthand in the style of every text element, because resvg 2.6.2 ignores
 * it: all text would come out in one small size. Only the opening tag is read: alphaTab escapes
 * every "<" of the score's own words, so a tag is never part of them, and the words stay as written.
 */
export function withFontProperties(svg: string): string {
  return svg.replace(/<text\b[^>]*>/g, (tag) => tag.replace(/font:(?<value>[^;']*);/, properties));
}

/** The characters that XML, and so an SVG drawing, cannot hold. alphaTab passes them on from the texts of the score. */
const notInXml = /[\x00-\x08\x0b\x0c\x0e-\x1f\u{fffe}\u{ffff}]/u;

/** The strip at its place in the image. It may draw over its own edge, as it does on alphaTab's page. */
function placed(part: Part, top: number): string {
  const [unfit] = notInXml.exec(part.svg) || [];
  if (unfit !== undefined) throw new Error('A text of the score holds the character ' + codePointName(unfit) + ', which no image can show. Remove it.');
  if (!part.svg.startsWith(OPENING)) throw new Error('alphaTab returned a part that is not an SVG drawing.');
  return OPENING + 'x="' + part.x + '" y="' + (part.y - top) + '" overflow="visible" ' + part.svg.slice(OPENING.length);
}

/** One SVG drawing of all systems of a page, as wide as every image, with a white margin above and below. */
export function pageSvg(page: Page): { svg: string; height: number } {
  const height = heightOf(page);
  const top = page[0].top - IMAGE_MARGIN;
  const body = page.flatMap((system) => system.parts.map((part) => placed(part, top))).join('');
  const size = 'width="' + IMAGE_WIDTH + '" height="' + height + '" viewBox="0 0 ' + IMAGE_WIDTH + ' ' + height + '"';
  return { svg: '<svg xmlns="http://www.w3.org/2000/svg" ' + size + '>' + MUSIC_FONT_RULE + withFontProperties(body) + '</svg>', height };
}
