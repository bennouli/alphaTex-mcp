import { describe, expect, it } from 'vitest';
import { check, checkScore } from '#dist/engine/check/check.js';
import { everyNode, writtenTexts } from '#dist/engine/check/tree.js';
import { parse } from '#dist/engine/parse.js';

function treeOf(alphatex: string): unknown {
  return parse(alphatex).tree;
}

describe('the texts that a score writes', () => {
  it('are its quoted strings as alphaTab reads them, and its bare words', () => {
    const texts = writtenTexts(treeOf('\\title "Size \\"A\\""\n\\track "Git" "G."\n:4 3.3 {txt Hallo} 4.3 {lyrics "la la"} r r'));
    expect(texts).toEqual(expect.arrayContaining(['Size "A"', 'Git', 'G.', 'Hallo', 'la la', 'title', 'txt']));
    // Numbers and durations are no text.
    expect(texts).not.toContain('4');
    expect(texts.every((text) => typeof text === 'string')).toBe(true);
  });

  it('include a text in another script, with or without quotes', () => {
    const word = String.fromCodePoint(0x65e5, 0x672c);
    expect(writtenTexts(treeOf('\\title "' + word + '"\n:4 3.3 4.3 5.3 6.3'))).toContain(word);
    expect(writtenTexts(treeOf(':4 3.3 {txt ' + word + '} 4.3 5.3 6.3'))).toContain(word);
  });

  it('are none for something that is no tree', () => {
    expect(writtenTexts(undefined)).toEqual([]);
    expect(writtenTexts(null)).toEqual([]);
    expect(writtenTexts('title')).toEqual([]);
  });
});

describe('every node of a tree', () => {
  it('is visited once, also when the tree points back at itself', () => {
    const leaf = { nodeType: 0 };
    const root: Record<string, unknown> = { a: leaf, b: [leaf, { c: leaf }] };
    root['self'] = root;
    const nodes = everyNode(root);
    // The root, the leaf, the list and the object in the list.
    expect(nodes).toHaveLength(4);
    expect(nodes.filter((node) => node === leaf)).toHaveLength(1);
    expect(nodes[0]).toBe(root);
  });

  it('leaves out the places and the comments of a node, which hold no node', () => {
    const inside = { text: 'x' };
    const nodes = everyNode({ start: { line: 1 }, end: { line: 2 }, leadingComments: [{ text: 'a' }], trailingComments: [{ text: 'b' }], value: inside });
    expect(nodes).toHaveLength(2);
    expect(nodes).toContain(inside);
  });

  it('is nothing for a value that is no object', () => {
    expect(everyNode(7)).toEqual([]);
    expect(everyNode(null)).toEqual([]);
  });
});

describe('a text checked for the renderer', () => {
  it('that alphaTab parses comes with its score and its tree, and with the same report as the checker gives', () => {
    const text = '\\track "Guitar"\n:4 3.3 4.3 5.3 |\n:4 3.3 4.3 5.3 6.3';
    const checked = checkScore(text);
    expect(checked.report).toEqual(check(text));
    expect(checked.report).toMatchObject({ stage: 'parsed', valid: false });
    expect(checked.score?.masterBars).toHaveLength(2);
    expect(checked.score?.tracks.map((track) => track.name)).toEqual(['Guitar']);
    expect(checked.score && writtenTexts(checked.tree)).toContain('Guitar');
  });

  it('that alphaTab cannot parse comes without a score', () => {
    const checked = checkScore(':4 3.3, 4.3 |');
    expect(checked).toMatchObject({ score: null, report: { stage: 'syntax-error', valid: false } });
    expect(checked).not.toHaveProperty('tree');
    expect(checked.report).toEqual(check(':4 3.3, 4.3 |'));
  });

  it('that is not read comes without a score: a byte order mark, or a reader that fails', () => {
    const marked = String.fromCharCode(0xfeff) + ':4 3.3 4.3 5.3 6.3';
    expect(checkScore(marked)).toMatchObject({ score: null, report: { stage: 'not-read' } });
    const failing = checkScore(':4 3.3', () => {
      throw new Error('The reader broke.');
    });
    expect(failing).toMatchObject({ score: null, report: { stage: 'not-read', valid: false } });
    expect(Object.keys(failing).sort()).toEqual(['report', 'score']);
  });
});
