import { describe, expect, it } from 'vitest';
import { excerpt } from '#dist/engine/check/positions.js';
import { positionAt, sourceOf } from '#dist/engine/check/source.js';

/** The excerpt for the code points from one offset to another. */
const marked = (text: string, from: number, to = from) => {
  const source = sourceOf(text);
  return excerpt({ start: positionAt(source, from), end: positionAt(source, to) }, source);
};

describe('the excerpt of a problem', () => {
  it('is the source line with its number, and under it a line that marks the range', () => {
    const riff = '\\title "Riff"\n\\track "Guitar"\n\\ts (4 4)\n3.3.4 5.3.4 7.3.4 |\n:8 3.3 5.3 7.3 5.3 3.3 5.3 7.3 5.3 |\n';
    expect(marked(riff, 40, 57)).toBe('  4 | 3.3.4 5.3.4 7.3.4 |\n    | ^^^^^^^^^^^^^^^^^');
    expect(marked(riff, 0, 6)).toBe('  1 | \\title "Riff"\n    | ^^^^^^');
    expect(marked(riff, 46, 47)).toBe('  4 | 3.3.4 5.3.4 7.3.4 |\n    |       ^');
  });

  it('gives the line number the room it needs', () => {
    const text = 'r.1 |\n'.repeat(11) + '3.3.4 |';
    expect(marked(text, 66, 71)).toBe('  12 | 3.3.4 |\n     | ^^^^^');
  });

  it('marks an empty range with one sign', () => {
    expect(marked(':4 (3.3 4.4 |', 12)).toBe('  1 | :4 (3.3 4.4 |\n    |             ^');
  });

  it('marks a place after the last character, also on an empty last line', () => {
    expect(marked('3.3.4 {', 7)).toBe('  1 | 3.3.4 {\n    |        ^');
    expect(marked('3.3.4 |\n', 8)).toBe('  2 | \n    | ^');
    expect(marked('', 0)).toBe('  1 | \n    | ^');
  });

  it('marks a range of several lines up to the end of its first line', () => {
    expect(marked('\\title "Song\n:4 3.3 4.3 |', 7, 26)).toBe('  1 | \\title "Song\n    |        ^^^^^');
    expect(marked('ab\ncd', 2, 4)).toBe('  1 | ab\n    |   ^');
  });

  it('counts a character outside the basic plane as one column', () => {
    expect(marked('\\title "🎸🎸" \\foo 3', 12, 16)).toBe('  1 | \\title "🎸🎸" \\foo 3\n    |             ^^^^');
  });

  it('shows a tab or a carriage return as a space, so that the marks stay under their characters', () => {
    expect(marked('\t3.3.4\t|\r\n4.3', 1, 6)).toBe('  1 |  3.3.4 | \n    |  ^^^^^');
  });

  it('shows a line of 100 characters whole', () => {
    const line = '3.3.4 '.repeat(16) + 'r.1|';
    expect(line).toHaveLength(100);
    expect(marked(line, 96, 99)).toBe('  1 | ' + line + '\n    | ' + ' '.repeat(96) + '^^^');
  });

  it('cuts a longer line to 100 characters and marks the cut', () => {
    const line = '0123456789'.repeat(11);
    expect(marked(line, 5, 8)).toBe('  1 | ' + line.slice(0, 100) + '...\n    |      ^^^');
    expect(marked(line, 30, 31)).toBe('  1 | ...' + line.slice(10) + '\n    |    ' + ' '.repeat(20) + '^');
  });

  it('shows the 100 characters around a range that lies further right, with 20 characters before it', () => {
    const line = '0123456789'.repeat(30);
    expect(marked(line, 150, 153)).toBe('  1 | ...' + line.slice(130, 230) + '...\n    |    ' + ' '.repeat(20) + '^^^');
    expect(marked(line, 80, 81)).toBe('  1 | ...' + line.slice(60, 160) + '...\n    |    ' + ' '.repeat(20) + '^');
  });

  it('shows the last 100 characters for a range near the end of a long line', () => {
    const line = '0123456789'.repeat(30);
    expect(marked(line, 295, 298)).toBe('  1 | ...' + line.slice(200) + '\n    |    ' + ' '.repeat(95) + '^^^');
    expect(marked(line, 300)).toBe('  1 | ...' + line.slice(200) + '\n    |    ' + ' '.repeat(100) + '^');
    expect(marked(line + '\nnext', 220, 223)).toBe('  1 | ...' + line.slice(200) + '\n    |    ' + ' '.repeat(20) + '^^^');
  });

  it('never marks more than it shows', () => {
    const line = '0123456789'.repeat(30);
    expect(marked(line, 5, 290)).toBe('  1 | ' + line.slice(0, 100) + '...\n    |      ' + '^'.repeat(95));
    expect(marked(line, 150, 290)).toBe('  1 | ...' + line.slice(130, 230) + '...\n    |    ' + ' '.repeat(20) + '^'.repeat(80));
  });

  it('stays small whatever the line holds', () => {
    const text = 'x'.repeat(100_000);
    for (const offset of [0, 50, 99, 100, 50_000, 99_999, 100_000]) expect(marked(text, offset, 100_000).length).toBeLessThan(230);
  });

  it('takes a place outside the text for its end', () => {
    const source = sourceOf('3.3.4 |');
    const beyond = { line: 9, col: 9, offset: 99 };
    expect(excerpt({ start: beyond, end: beyond }, source)).toBe('  1 | 3.3.4 |\n    |        ^');
  });
});
