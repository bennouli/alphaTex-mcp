/**
 * What of an alphaTex text is code, read the way alphaTab's lexer reads it: whitespace and
 * comments are skipped, and a string counts as its opening quote alone.
 */

/** What alphaTab's lexer skips between two tokens, besides comments. */
const whitespace = new Set([' ', '\n', '\r', '\t', '\v']);

// The index after the block comment that starts at `start`. For alphaTab the star that opens a
// block comment can also close it, so slash, star, slash is a whole comment.
function blockCommentEnd(text: string, start: number): number {
  const close = text.indexOf('*/', start);
  return close === -1 ? text.length : close + 2;
}

function lineCommentEnd(text: string, start: number): number {
  const lineBreak = text.indexOf('\n', start);
  return lineBreak === -1 ? text.length : lineBreak;
}

/** The index after the whitespace or comment that starts at `index`, or `index` itself when neither starts there. */
function afterTrivia(text: string, index: number): number {
  if (whitespace.has(text.charAt(index))) return index + 1;
  if (text.startsWith('//', index)) return lineCommentEnd(text, index);
  if (text.startsWith('/*', index)) return blockCommentEnd(text, index);
  return index;
}

/** The index after the string that opens at `start`. A backslash takes the next character with it, and `\u` four more. */
function stringEnd(text: string, start: number): number {
  const quote = text.charAt(start);
  let index = start + 1;
  while (index < text.length && text.charAt(index) !== quote) {
    if (text.charAt(index) === '\\') index += text.charAt(index + 1) === 'u' ? 5 : 1;
    index++;
  }
  return index + 1;
}

/** One character of code and its index in the text. */
export type CodeCharacter = readonly [index: number, character: string];

/** Every character of the text that is code, in order. Of a string only the opening quote is given. */
export function codeCharacters(text: string): CodeCharacter[] {
  const found: CodeCharacter[] = [];
  let index = 0;
  while (index < text.length) {
    const next = afterTrivia(text, index);
    if (next > index) {
      index = next;
      continue;
    }
    const character = text.charAt(index);
    found.push([index, character]);
    index = character === '"' || character === "'" ? stringEnd(text, index) : index + 1;
  }
  return found;
}

/** The code of a text without the rest: a string is its opening quote, and what alphaTab skips between two tokens is one space. */
export function codeText(text: string): string {
  let code = '';
  let next = 0;
  for (const [index, character] of codeCharacters(text)) {
    code += index > next ? ' ' + character : character;
    next = index + 1;
  }
  return code;
}
