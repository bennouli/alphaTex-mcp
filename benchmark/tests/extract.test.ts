import { expect, test } from 'vitest';
import { lastFencedBlock } from '../src/extract.ts';

const fence = '```';

test('takes the last of several blocks and leaves the text around it out', () => {
  const answer = ['First try:', fence, 'C4', fence, 'Better:', fence + 'alphatex', '\\tempo 90', 'D4.4 E4', fence, 'Enjoy!'].join('\n');
  expect(lastFencedBlock(answer)).toBe('\\tempo 90\nD4.4 E4');
});

test('answers null when there is no block', () => {
  expect(lastFencedBlock('Use `C4` for middle C.')).toBeNull();
  expect(lastFencedBlock('')).toBeNull();
});

test('a line that opens and closes backticks is not a fence', () => {
  expect(lastFencedBlock(fence + 'C4' + fence)).toBeNull();
});

test('a longer fence is closed only by one as long, and a tilde fence only by tildes', () => {
  expect(lastFencedBlock(['````', fence, 'C4', fence, '````'].join('\n'))).toBe([fence, 'C4', fence].join('\n'));
  expect(lastFencedBlock(['~~~', 'C4', fence, '~~~~', 'after'].join('\n'))).toBe('C4\n' + fence);
});

test('a block that is never closed runs to the end', () => {
  expect(lastFencedBlock(['Here:', fence, 'C4 |', 'D4 |'].join('\n'))).toBe('C4 |\nD4 |');
});

test('reads a fence in a list and Windows line ends', () => {
  expect(lastFencedBlock(['1. Score', '    ' + fence + 'alphatex', '    C4 |', '    ' + fence].join('\r\n'))).toBe('    C4 |');
});

test('an empty block is a block', () => {
  expect(lastFencedBlock([fence, fence].join('\n'))).toBe('');
});
