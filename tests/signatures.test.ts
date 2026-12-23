import { documentation } from '@coderline/alphatab-language-server';
import { describe, expect, it } from 'vitest';
import { signaturesNamed } from '#dist/engine/reference/load.js';
import { signatureLine } from '#dist/engine/reference/signatures.js';

const number = 106;
const string = 107;
const name = 100;
const required = 0;
const optional = 1;

describe('a signature line', () => {
  it('names every parameter with its type, in parentheses after the name of the tag', () => {
    const parameters = [
      { name: 'numerator', type: number, parseMode: required },
      { name: 'denominator', type: number, parseMode: required },
    ];
    expect(signatureLine('\\ts', { parameters })).toBe('\\ts (numerator:number denominator:number)');
  });

  it('is the name alone when nothing is taken', () => {
    expect(signatureLine('\\ac', { parameters: [] })).toBe('\\ac');
  });

  it('marks an optional parameter with a question mark, also one that is read as a decimal number', () => {
    const parameters = [
      { name: 'tempo', type: number, parseMode: 2 },
      { name: 'label', type: string, parseMode: optional },
      { name: 'position', type: number, parseMode: 3 },
    ];
    expect(signatureLine('\\tempo', { parameters })).toBe('\\tempo (tempo:number label?:string position?:number)');
  });

  it('writes a parameter with one fixed word as that word', () => {
    expect(signatureLine('\\ts', { parameters: [{ name: 'common', type: name, parseMode: required, values: [{ name: 'common' }] }] })).toBe('\\ts (common)');
    expect(signatureLine('tempo', { parameters: [{ name: 'hide', type: name, parseMode: optional, values: [{ name: 'hide' }] }] })).toBe('tempo (hide?)');
  });

  it('lists up to eight allowed values, and only the first six of a longer list', () => {
    const values = (count: number) => Array.from({ length: count }, (_, index) => ({ name: 'v' + (index + 1) }));
    const line = (count: number) => signatureLine('dy', { parameters: [{ name: 'dynamic', type: name, parseMode: required, values: values(count) }] });
    expect(line(2)).toBe('dy (dynamic:v1|v2)');
    expect(line(8)).toBe('dy (dynamic:v1|v2|v3|v4|v5|v6|v7|v8)');
    expect(line(9)).toBe('dy (dynamic:v1|v2|v3|v4|v5|v6|...)');
  });

  it('gives the type, not the values, when the values are only suggestions for an editor', () => {
    const parameters = [{ name: 'programName', type: string, parseMode: required, values: [{ name: 'Acoustic Grand Piano' }], valuesOnlyForCompletion: true }];
    expect(signatureLine('instrument', { parameters })).toBe('instrument (programName:string)');
  });

  it('writes every type of a parameter that takes several, and marks a list of values with three dots', () => {
    const parameters = [
      { name: 'name', type: string, parseMode: required },
      { name: 'strings', type: [name, string, number], parseMode: 5 },
      { name: 'more', type: number, parseMode: 4 },
    ];
    expect(signatureLine('\\chord', { parameters })).toBe('\\chord (name:string strings:name|string|number... more:number...)');
  });

  it('names a type it does not know by its number instead of guessing', () => {
    expect(signatureLine('x', { parameters: [{ name: 'a', type: 999, parseMode: required }] })).toBe('x (a:type 999)');
  });
});

describe("the signatures of alphaTab's reference data", () => {
  it('a tag is found with its backslash, whatever the letter case', () => {
    const ts = { topic: '\\ts', forms: ['\\ts (common)', '\\ts (numerator:number denominator:number)'], shape: [1, 2] };
    expect(signaturesNamed('\\ts')).toEqual([ts]);
    expect(signaturesNamed('\\TS')).toEqual([ts]);
  });

  it('marks what alphaTab’s own list leaves out: the optional parameters of \\tempo', () => {
    expect(signaturesNamed('\\tempo')).toEqual([
      { topic: '\\tempo', forms: ['\\tempo (tempo:number label?:string)', '\\tempo (tempo:number label:string position?:number hide?)'], shape: [2, 4] },
    ]);
  });

  it('a property is found without a backslash; the same property of two kinds is given once', () => {
    expect(signaturesNamed('tu')).toEqual([{ topic: 'tu', forms: ['tu (simple:3|5|6|7|9|10|12)', 'tu (numerator:number denominator:number)'], shape: [1, 2] }]);
    expect(signaturesNamed('TU')).toEqual(signaturesNamed('tu'));
    expect(signaturesNamed('v')).toEqual([{ topic: 'v', forms: ['v'], shape: [0] }]);
  });

  it('a name that is both a tag and a property gives each under its own name', () => {
    expect(signaturesNamed('tempo').map((entry) => entry.forms)).toEqual([['tempo (bpm:number hide?)', 'tempo (bpm:number label:string hide?)']]);
    expect(signaturesNamed('\\tempo').map((entry) => entry.topic)).toEqual(['\\tempo']);
  });

  it('knows the properties that only a tag takes, such as the instrument of a track', () => {
    expect(signaturesNamed('instrument')).toEqual([
      { topic: 'instrument', forms: ['instrument (program:number)', 'instrument (programName:string)', 'instrument (percussion)'], shape: [1, 1, 1] },
    ]);
    expect(signaturesNamed('color')).toEqual([{ topic: 'color', forms: ['color (colorCode:string)'], shape: [1] }]);
    expect(signaturesNamed('score')).toEqual([{ topic: 'score', forms: ['score (lineCount?:number)'], shape: [1] }]);
  });

  it('gives nothing for a name alphaTab does not have', () => {
    expect(signaturesNamed('\\nosuchtag')).toEqual([]);
    expect(signaturesNamed('nosuchproperty')).toEqual([]);
    expect(signaturesNamed('ts')).toEqual([]);
    expect(signaturesNamed('constructor')).toEqual([]);
  });

  it('has a line for every signature of every entry, and none names an unknown type', () => {
    const maps = [documentation.structuralMetaData, documentation.scoreMetaData, documentation.staffMetaData, documentation.barMetaData, documentation.durationChangeProperties, documentation.beatProperties, documentation.noteProperties];
    const names = maps.flatMap((map) => [...map.keys()]);
    expect(names.length).toBeGreaterThan(150);
    for (const written of names) {
      const entries = signaturesNamed(written);
      expect(entries.length, written).toBeGreaterThan(0);
      for (const entry of entries) {
        expect(entry.forms.length).toBe(entry.shape.length);
        for (const form of entry.forms) expect(form).not.toContain('type ');
      }
    }
  });
});
