import { expect, it } from 'vitest';
import { codeCharacters, codeText } from '#dist/lexing.js';

it('gives every character of code with its index, and nothing after the last one', () => {
  expect(codeCharacters('')).toEqual([]);
  expect(codeCharacters('a')).toEqual([[0, 'a']]);
  expect(codeCharacters('3.3 |')).toEqual([
    [0, '3'],
    [1, '.'],
    [2, '3'],
    [4, '|'],
  ]);
});

it('skips whitespace and comments, and gives of a string only its opening quote', () => {
  expect(codeCharacters('a "b c" d // e\n/* f */ g')).toEqual([
    [0, 'a'],
    [2, '"'],
    [8, 'd'],
    [23, 'g'],
  ]);
  expect(codeCharacters("'x' y")).toEqual([
    [0, "'"],
    [4, 'y'],
  ]);
});

it('a string or a comment that the text does not close runs to its end', () => {
  expect(codeCharacters('a "bc')).toEqual([
    [0, 'a'],
    [2, '"'],
  ]);
  expect(codeCharacters('a /* bc')).toEqual([[0, 'a']]);
  expect(codeCharacters('a // bc')).toEqual([[0, 'a']]);
});

it('a backslash in a string takes the next character with it, so an escaped quote does not end the string', () => {
  expect(codeCharacters('"a\\"b" c')).toEqual([
    [0, '"'],
    [7, 'c'],
  ]);
});

it('the code as one text: a string is its opening quote, and what is skipped is one space', () => {
  expect(codeText('')).toBe('');
  expect(codeText('3.3|')).toBe('3.3|');
  expect(codeText('  a \n b/* c */d // e')).toBe(' a b d');
  expect(codeText('("x y"4.4 \'z\')')).toBe('(" 4.4 \' )');
});
