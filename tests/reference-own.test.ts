import { describe, expect, it } from 'vitest';
import { instrumentNames } from '#dist/engine/check/instruments.js';
import { drumList, drumNames, readDrumNames } from '#dist/engine/reference/drums.js';
import { generatedLists, instrumentList, ownEntries, ownEntry } from '#dist/engine/reference/own.js';
import { guideTopics } from '#dist/shapes.js';
import { parse, type Parsed } from '#dist/engine/parse.js';
import { checked } from './support/checked.js';

describe('a guide of ours as an entry', () => {
  it('takes its summary from the heading in the first line and its text from the rest', () => {
    expect(ownEntry('basics', '# How to write a score\n\nFirst.\n\nSecond.\n', {})).toEqual({
      topic: 'basics',
      kind: 'own',
      summary: 'How to write a score',
      signatures: [],
      body: 'First.\n\nSecond.',
      examples: [],
    });
  });

  it('reads a file with Windows line ends as the same guide', () => {
    expect(ownEntry('basics', '# How to write a score\r\n\r\nFirst.\r\n\r\nSecond.\r\n', {})).toEqual(ownEntry('basics', '# How to write a score\n\nFirst.\n\nSecond.\n', {}));
  });

  it('fills in the lists that are read from alphaTab, each wherever it is named', () => {
    const entry = ownEntry('x', '# S\nNames: {{names}}. Again: {{names}}. Drums: {{drum-names}}.', { names: 'a, b', 'drum-names': 'k' });
    expect(entry.body).toBe('Names: a, b. Again: a, b. Drums: k.');
  });

  it('refuses a file that names a list nobody has, and a file without a heading', () => {
    expect(() => ownEntry('x', '# S\n{{nosuch}}', { names: 'a' })).toThrow('content/x.md names the list "nosuch", which does not exist.');
    expect(() => ownEntry('x', 'No heading\nText', {})).toThrow('content/x.md must start with a heading line: "# " and what the guide covers.');
    expect(() => ownEntry('x', '#\nText', {})).toThrow('content/x.md must start with a heading line');
  });

  it('reads the five guides in the order of the specification, through the reader it is given', () => {
    expect(guideTopics).toEqual(['basics', 'durations', 'percussion', 'instruments', 'examples']);
    const asked: string[] = [];
    const entries = ownEntries((topic) => {
      asked.push(topic);
      return '# About ' + topic + '\nText of ' + topic + ' {{l}}';
    }, { l: '!' });
    expect(asked).toEqual([...guideTopics]);
    expect(entries.map((entry) => [entry.topic, entry.kind, entry.summary, entry.body])).toEqual(guideTopics.map((topic) => [topic, 'own', 'About ' + topic, 'Text of ' + topic + ' !']));
  });

  it('reads the real files of the package, and leaves no list unfilled', () => {
    const entries = ownEntries();
    expect(entries.map((entry) => entry.topic)).toEqual([...guideTopics]);
    for (const entry of entries) {
      expect(entry.summary.length, entry.topic).toBeGreaterThan(10);
      expect(entry.body.length, entry.topic).toBeGreaterThan(200);
      expect(entry.body, entry.topic).not.toContain('{{');
    }
  });
});

describe('the instrument names as a list', () => {
  it('names every program number with the name alphaTab has for it', () => {
    const list = instrumentList(['acousticgrandpiano', 'brightacousticpiano', 'electricgrandpiano']);
    expect(list).toBe('0 acousticgrandpiano, 1 brightacousticpiano, 2 electricgrandpiano');
  });

  it('is built from the 128 names the checker knows', () => {
    const { 'instrument-names': list } = generatedLists();
    expect(list).toBe(instrumentList([...instrumentNames()]));
    expect(list?.split(', ')).toHaveLength(128);
    expect(list).toContain('25 acousticguitarsteel, ');
    expect(list?.endsWith('127 gunshot')).toBe(true);
  });
});

describe('the drum names the parser accepts', () => {
  const names = drumNames();

  it('UPGRADE GUARD: 107 names, each with the number that stands for the same drum', () => {
    expect(names).toHaveLength(107);
    const numberOf = (name: string) => names.find((drum) => drum.name === name)?.number;
    expect([numberOf('kickhit'), numberOf('snarehit'), numberOf('hihatclosed'), numberOf('hihatopen'), numberOf('ridebell'), numberOf('crashhighhit')]).toEqual([35, 38, 42, 46, 53, 49]);
  });

  it('UPGRADE GUARD: leaves out the two names that alphaTab lists and then fails on', () => {
    const listed = readDrumNames(parse);
    expect(listed).toHaveLength(109);
    expect(listed.filter((name) => !names.some((drum) => drum.name === name))).toEqual(['tinklebellhat', 'snarehit3']);
    expect(checked('\\track "D" { instrument percussion }\n\\articulation defaults\nsnarehit3.1 |').stage).toBe('exception');
  });

  it('holds only names that can be written without quotes', () => {
    for (const { name } of names) expect(name).toMatch(/^[a-z][a-z0-9]*$/);
  });

  it('every name gives a valid score on a percussion staff, and its number gives the same drum', () => {
    for (const { name, number } of names) {
      const byName = parse('\\track "D" { instrument percussion }\n\\articulation defaults\n' + name + '.1 |');
      const byNumber = parse('\\track "D" { instrument percussion }\n:1 ' + number + ' |');
      expect(drumOf(byName), name).toEqual({ percussion: true, id: number });
      expect(drumOf(byNumber), name).toEqual({ percussion: true, id: number });
    }
    const sample = names.slice(0, 12).map((drum) => drum.name + '.1').join(' | ');
    expect(checked('\\track "D" { instrument percussion }\n\\articulation defaults\n' + sample + ' |')).toMatchObject({ valid: true, warningCount: 0 });
  });

  function drumOf(parsed: Parsed): unknown {
    const track = parsed.score?.tracks[0];
    const note = track?.staves[0]?.bars[0]?.voices[0]?.beats[0]?.notes[0];
    return note && { percussion: note.isPercussion, id: track?.percussionArticulations[note.percussionArticulation]?.id };
  }

  it('fails loudly when alphaTab no longer lists its names in the message this reads', () => {
    const silent = (alphatex: string): Parsed => ({ ...parse(alphatex), diagnostics: [] });
    expect(() => drumNames(silent)).toThrow("alphaTab's drum names could not be read");
    const reworded = (alphatex: string): Parsed => ({ ...parse(alphatex), diagnostics: parse(alphatex).diagnostics.map((found) => ({ ...found, message: 'Something else' })) });
    expect(() => drumNames(reworded)).toThrow("alphaTab's drum names could not be read");
  });

  it('as a list: by number, the names of one drum together', () => {
    expect(drumList([{ name: 'snarehit', number: 38 }, { name: 'kickhit', number: 35 }, { name: 'snarehit2', number: 38 }, { name: 'ridechoke2', number: 29 }, { name: 'handclaphit', number: 100 }])).toBe(
      '29 ridechoke2, 35 kickhit, 38 snarehit snarehit2, 100 handclaphit',
    );
    expect(generatedLists()['drum-names']).toBe(drumList(names));
  });
});
