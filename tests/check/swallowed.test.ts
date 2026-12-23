import { documentation, type ParameterDefinition } from '@coderline/alphatab-language-server';
import { describe, expect, it } from 'vitest';
import { check } from '#dist/engine/check/check.js';
import { argumentsOf } from '#dist/engine/check/tree.js';
import { parse } from '#dist/engine/parse.js';
import { alphaTabEntries } from '#dist/engine/reference/index.js';
import type { Problem } from '#dist/shapes.js';
import { spliced } from '../support/advice.js';
import { checked, expectCheck, find, only, textAt } from '../support/checked.js';
import { corpus } from '../support/corpus.js';
import { generate, generateChaos } from '../support/gen.js';

const t = String.raw;
const flute = t`\track "F" { instrument flute } `;
const drums = t`\track "D" { instrument percussion } `;

/** The way out that a message shows, such as \section ("Verse") C4. */
const shownFix = (problem: Problem) => / Write [^:]*: (.*?)\. If /.exec(problem.message)?.[1] || '';

/** The text with the tag and what it swallowed replaced by the fix. */
function applied(alphatex: string, problem: Problem): string {
  const tag = shownFix(problem).split(' ')[0] || '';
  const end = problem.position?.end.offset || 0;
  return spliced(alphatex, alphatex.lastIndexOf(tag + ' ', end), end, shownFix(problem));
}

describe('rule 19: music that a tag without parentheses takes for its argument', () => {
  it('names the tag, the swallowed text and the way to write both', () => {
    const alphatex = flute + t`\section "Verse" C4 D4 E4 F4 G4 | G4.1 |`;
    const problem = only(expectCheck(alphatex, { errors: ['note-swallowed'] }), 'note-swallowed');
    expect(problem).toEqual({
      id: 'note-swallowed',
      severity: 'error',
      message:
        t`\section takes "C4" for one more argument, so it is not in the score. A tag without parentheses reads on as long as the next text can be an argument. Write the arguments in parentheses: \section ("Verse") C4. If it is meant as an argument, write it in the parentheses too.`,
      position: { start: { line: 1, col: 50, offset: 49 }, end: { line: 1, col: 52, offset: 51 } },
      excerpt: expect.stringContaining('^^'),
      see: [t`\section`],
    });
    expect(textAt(alphatex, problem)).toBe('C4');
  });

  const cases: [alphatex: string, swallowed: string, fix: string, stillWrong?: string[]][] = [
    [flute + t`\section "A" C4.4 D4 E4 F4 |`, 'C4.4', t`\section ("A") C4.4`],
    [flute + t`\section Verse Bb3 D4 E4 F4 |`, 'Bb3', t`\section (Verse) Bb3`],
    [drums + t`\articulation (defaults) \section "A" KickHit SnareHit KickHit SnareHit |`, 'KickHit', t`\section ("A") KickHit`],
    [drums + t`\articulation (defaults) \section "A" "Snare (hit)".4 KickHit.4 KickHit.2 |`, '"Snare (hit)".4', t`\section ("A") "Snare (hit)".4`],
    [flute + t`\tuning piano C4 D4 E4 F4 |`, 'C4 D4 E4 F4', t`\tuning (piano) C4 D4 E4 F4`],
    [flute + t`\tuning piano r C4 D4 E4 |`, 'r C4 D4 E4', t`\tuning (piano) r C4 D4 E4`],
    [flute + t`\tuning none (C4 E4).4 C4.4 C4.2 |`, '(C4 E4).4', t`\tuning (none) (C4 E4).4`],
    [t`\tuning E4 B3 G3 D3 A2 E2 r.4 3.3 3.3 3.3 |`, 'r.4', t`\tuning (E4 B3 G3 D3 A2 E2) r.4`],
    [flute + t`\tuning E4 B3 G3 D3 A2 E2` + '\nC4 D4 E4 F4 |', 'C4 D4 E4 F4', t`\tuning (E4 B3 G3 D3 A2 E2) C4 D4 E4 F4`],
    [t`\chord "C" 0 1 0 2 3 x 3.3.4 5.3 5.3 5.3 |`, '3.3.4', t`\chord ("C" 0 1 0 2 3 x) 3.3.4`],
    [t`\chord "C" 0 1 0 2 3 x r.4 5.3 5.3 5.3 |`, 'r.4', t`\chord ("C" 0 1 0 2 3 x) r.4`],
    [t`\systemsLayout 2 3.3 5.3 5.3 5.3 |`, '3.3', t`\systemsLayout (2) 3.3`],
    [drums + t`\systemsLayout 2 36 38 36 38 |`, '36 38 36 38', t`\systemsLayout (2) 36 38 36 38`],
    [t`\systemsLayout 2 (3.3 4.4) 5.3 5.3 5.3 |`, '(3.3 4.4) 5.3', t`\systemsLayout (2) (3.3 4.4) 5.3`],
    [drums + t`\beaming 8 4 4 (36 42) 38 36 38 |`, '(36 42) 38 36 38', t`\beaming (8 4 4) (36 42) 38 36 38`],
    [flute + t`\beaming 8 4 4 (C4 E4) C4 C4 C4 |`, '(C4 E4)', t`\beaming (8 4 4) (C4 E4)`],
    [t`\beaming 8 (4 4) 3.3.4 5.3 5.3 5.3 |`, '3.3.4', t`\beaming (8 4 4) 3.3.4`],
    [flute + t`\staffDisplay score (C4 E4) C4 C4 C4 |`, '(C4 E4)', t`\staffDisplay (score) (C4 E4)`],
    [t`\defaultStaffDisplay score tabs (3.3 4.4) 5.3 5.3 5.3 |`, '(3.3 4.4)', t`\defaultStaffDisplay (score tabs) (3.3 4.4)`],
    [drums + t`\barDisplay score (36 42) 36 36 36 |`, '(36 42)', t`\barDisplay (score) (36 42)`],
    [drums + t`\articulation defaults 36 38 36 38 |`, '36', t`\articulation (defaults) 36`],
    [t`\sync 0 0 0 3.3 5.3 5.3 5.3 |`, '3.3', t`\sync (0 0 0) 3.3`],
    [t`\sync 0 0 0 0.6.4 5.3 5.3 5.3 |`, '0.6.4', t`\sync (0 0 0) 0.6.4`],
    [drums + t`\sync 0 0 0 36 38 36 38 |`, '36', t`\sync (0 0 0) 36`],
  ];

  it.each(cases)('%s', (alphatex, swallowed, fix) => {
    const problem = only(checked(alphatex), 'note-swallowed');
    expect([textAt(alphatex, problem), shownFix(problem)]).toEqual([swallowed, fix]);
    expect(checked(applied(alphatex, problem)).errors).toEqual([]);
  });

  it('a tag whose own argument is missing takes the music in its place', () => {
    const alphatex = t`\rc 3.3.4 5.3.4 7.3.4 5.3.4 |`;
    const problem = only(expectCheck(alphatex, { errors: ['note-swallowed'] }), 'note-swallowed');
    expect(textAt(alphatex, problem)).toBe('3.3.4');
    expect(problem.message).toBe(
      t`\rc takes "3.3.4" for its argument, so it is not in the score. The argument of \rc is missing: write it in parentheses before the music. The tag is written \rc (repeats:number).`,
    );
    expect(checked(spliced(alphatex, 3, 3, ' (2)')).errors).toEqual([]);
    for (const [text, taken] of [
      [t`\tempo 3.3.4 5.3 5.3 5.3 |`, '3.3.4'],
      [flute + t`\title C4.4 D4 E4 F4 |`, 'C4.4'],
      [flute + t`\section (C4 E4).4 D4 E4 F4 |`, '(C4 E4).4'],
      [t`\capo (3.3 4.4).4 5.3 5.3 5.3 |`, '(3.3 4.4).4'],
      [flute + t`\clef C4.4 D4 E4 F4 |`, 'C4.4'],
      [t`\instrument x.3.4 5.3 5.3 5.3 |`, 'x.3.4'],
    ] as const) {
      expect(textAt(text, only(checked(text), 'note-swallowed')), text).toBe(taken);
    }
  });

  it('a tag that needs no argument is closed with empty parentheses', () => {
    const alphatex = t`\track (C4 E4).4 C4 C4 C4 |`;
    const { message } = only(checked(alphatex), 'note-swallowed');
    expect(message).toContain(t`write \track () (C4 E4).4.`);
    expect(checked(t`\track () (C4 E4).4 C4 C4 C4 |`).errors).toEqual([]);
  });

  const free: Record<string, string> = {
    'the second argument in parentheses': flute + t`\section ("A" C4) C4 D4 E4 F4 |`,
    'the second argument in quotes': flute + t`\section "A" "C4" C4 D4 E4 F4 |`,
    'a bare second word that is no note': flute + t`\section A Intro C4 D4 E4 F4 |`,
    'a bare name that reads like a pitch': t`\section A1 3.3 5.3 5.3 5.3 |`,
    'a rest or a tie after a text': flute + t`\section "A" r C4 - F4 |`,
    'a tuning, then notes on its strings': t`\tuning E4 B3 G3 D3 A2 E2 3.3 5.3 5.3 5.3 |`,
    'a tuning, then a tag': t`\tuning E4 B3 G3 D3 A2 E2 \capo 2 3.3 5.3 5.3 5.3 |`,
    'a tuning in parentheses over two lines': '\\tuning (E4 B3 G3\nD3 A2 E2) 3.3 5.3 5.3 5.3 |',
    'a tuning with a name': t`\tuning E4 B3 G3 D3 A2 E2 "Standard" 3.3 5.3 5.3 5.3 |`,
    'a mode, then a tag': flute + t`\tuning piano \clef G2 C4 D4 E4 F4 |`,
    'groups of a beam': t`\beaming 8 4 4 :8 3.3*8 |`,
    'groups in parentheses of their own': t`\beaming 8 (4 4) :8 3.3*8 |`,
    'a sync point with a position inside its bar': t`\sync 0 0 1500 0.666 \sync 1 0 3000 1 :4 3.3 5.3 5.3 5.3 |`,
    'the lines of the old syntax': '\\title "Old"\n.\n\\ts 3 4 :4 3.3 4.3 5.3 |',
    'a chord diagram with fingers': t`\chord "C" 0 1 0 2 3 x { firstFret 1 } 3.3 5.3 5.3 5.3 |`,
    'an articulation with its number': drums + t`\articulation "Boom" 36 :4 Boom 36 36 36 |`,
    'a pickup, then a note': t`\ac 3.3.4 | r.1 |`,
    'a tempo with a decimal': t`\tempo 120.5 3.3 5.3 5.3 5.3 |`,
  };

  it.each(Object.entries(free))('is quiet about %s', (_, alphatex) => {
    expectCheck(alphatex);
  });

  it("PROPERTY: is quiet about every example of alphaTab's reference, the corpus and the generated scores", () => {
    const official = alphaTabEntries().flatMap((entry) => entry.examples.map((example) => example.alphatex));
    expect(official.length).toBeGreaterThan(200);
    const texts = [...official, ...Object.values(corpus), ...Array.from({ length: 700 }, (_, seed) => generate(seed)), ...Array.from({ length: 700 }, (_, seed) => generateChaos(seed))];
    // One example of alphaTab writes "\\tuning piano" and four notes under it. They are not in the score alphaTab makes of it.
    const flagged = texts.filter((text) => find(check(text), 'note-swallowed').length > 0);
    expect([...new Set(flagged)].map((text) => text.trim().split('\n').slice(-2).map((line) => line.trim()))).toEqual([[t`\tuning piano`, 'C4 D4 E4 F4']]);
    expect(parse(t`\tuning piano` + '\nC4 D4 E4 F4').tree?.bars.flatMap((bar) => bar.beats)).toEqual([]);
  });

  it('is found before the first syntax error and beside the errors of alphaTab', () => {
    expect(find(checked(flute + t`\section "A" C4 D4 E4 F4 G4 | {{ |`), 'note-swallowed')).toHaveLength(1);
    expect(find(checked(flute + t`| {{ | \section "A" C4 D4 E4 F4 G4 |`), 'note-swallowed')).toHaveLength(0);
    expect(find(checked(flute + t`\section "A" C4.4 D4 E4 F4 |`), 'AT218').length).toBeGreaterThan(0);
  });

  it('shortens a long text', () => {
    const { message } = only(checked(flute + t`\section "` + 'x'.repeat(300) + t`" C4 D4 E4 F4 G4 |`), 'note-swallowed');
    expect(message.length).toBeLessThan(400);
  });
});

/** Tries what follows a tag for every tag of alphaTab and every number of arguments it can have. */
describe('UPGRADE GUARD: what a tag of alphaTab 1.9.0 can swallow', () => {
  const needed = (parameter: ParameterDefinition) => [0, 2, 4, 5].includes(parameter.parseMode as number);
  const sample = (parameter: ParameterDefinition): string => {
    const type = [parameter.type].flat()[0] as number;
    const [first] = parameter.valuesOnlyForCompletion ? [] : parameter.values || [];
    if (first) return type === 107 ? '"' + first.name + '"' : first.name;
    if (type === 106) return '4';
    return type === 100 ? (parameter.name === 'strings' ? 'E4 B3 G3 D3 A2 E2' : 'word') : '"text"';
  };
  const tagsOf = [documentation.structuralMetaData, documentation.scoreMetaData, documentation.staffMetaData, documentation.barMetaData];
  const allTags = tagsOf.flatMap((tags) => [...tags.values()]);
  const pitched = ' :4 C4 D4 E4 F4 |';
  const fretted = ' :4 3.3 5.3 7.3 5.3 |';
  const drummed = ' :4 36 38 36 38 |';
  const guitar = t`\track "G" `;
  const named = drums + t`\articulation (defaults) `;
  const music: [before: string, music: string, after: string][] = [
    ...['C4', 'C4.4', '(C4 E4)', '(C4 E4).4', 'r', 'r.4', ':4'].map((text) => [flute, text, pitched] as [string, string, string]),
    ...['3.3', '3.3.4', '(3.3 4.4)', '(3.3 4.4).4', 'x.3', '-.3', 'x.3.4'].map((text) => [guitar, text, fretted] as [string, string, string]),
    ...['36', '(36 42)', '(36 42).4', 'r'].map((text) => [drums, text, drummed] as [string, string, string]),
    ...['KickHit', 'KickHit.4', '"Snare (hit)"', '"Snare (hit)".4'].map((text) => [named, text, drummed] as [string, string, string]),
  ];

  /** The arguments a tag can have, from only those it needs up to all of them, and nothing at all. */
  function formsOf(tag: (typeof allTags)[number]): string[] {
    const forms = tag.signatures.flatMap(({ parameters }) => {
      const least = parameters.filter(needed).length;
      return Array.from({ length: parameters.length - least + 1 }, (_, more) => parameters.slice(0, least + more).map(sample).join(' '));
    });
    return [...new Set(['', ...forms])];
  }

  const countOf = (text: string, tag: string) => {
    const metas = parse(text).tree?.bars.flatMap((bar) => bar.metaData).filter((meta) => '\\' + meta.tag.tag.text === tag) || [];
    const last = metas.at(-1);
    return last ? argumentsOf(last).length : 0;
  };

  it('is an error, or one of three cases that no rule can tell from what the author may mean', () => {
    const swallowing = new Map<string, number>();
    const missed: string[] = [];
    for (const definition of allTags) {
      const { tag } = definition;
      for (const form of formsOf(definition)) {
        for (const [before, text, after] of music) {
          const alphatex = before + tag + ' ' + form + ' ' + text + after;
          const taken = countOf(alphatex, tag) - countOf(before + tag + ' ' + form + after, tag);
          if (taken <= 0) continue;
          const key = tag + (form === '' ? ' without its argument' : '');
          swallowing.set(key, (swallowing.get(key) || 0) + 1);
          if (check(alphatex).valid) missed.push([tag, form, text].join(' ~ '));
        }
      }
    }
    const [bare, complete] = [[...swallowing.keys()].filter((key) => key.includes(' without ')), [...swallowing.keys()].filter((key) => !key.includes(' without '))];
    expect(complete.sort()).toEqual(
      [
        'album', 'articulation', 'artist', 'barDisplay', 'beaming', 'chord', 'copyright', 'defaultStaffDisplay', 'music', 'section', 'staffDisplay',
        'subtitle', 'sync', 'systemsLayout', 'tab', 'tempo', 'title', 'track', 'tuning', 'words',
      ].map((name) => '\\' + name),
    );
    expect([bare.length, allTags.length]).toEqual([60, 74]);
    const unexplained = missed.filter((cell) => {
      const [, form = '', text = ''] = cell.split(' ~ ');
      // The argument is missing and the music in its place is a possible value: \title C4, \rc 36, \tempo 3.3.
      if (form === '') return false;
      // A quoted text is the free form for a second argument.
      if (text === '"Snare (hit)"') return false;
      // One more string of the tuning, on the same line.
      return !(cell.startsWith('\\tuning ~ E4') && ['C4', '(C4 E4)'].includes(text));
    });
    expect(unexplained).toEqual([]);
  });
});
