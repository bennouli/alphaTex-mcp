/** Scores for the tests that draw. */

const t = String.raw;

/** A bar of eight eighth notes that fills 4/4. */
export const eighths = ':8 0.5 2.4 2.3 1.2 0.1 1.2 2.3 2.4';

/** A guitar score in standard notation and tab. Three such bars fill a system, so 21 bars fill the first image. */
export function guitar(bars: number, title = 'Study'): string {
  return [t`\title "${title}"`, t`\tempo 100`, t`\track ("Guitar" "Gtr.")`, t`\staff {score tabs}`, t`\tuning (E4 B3 G3 D3 A2 E2)`, t`\ts (4 4)`, Array.from({ length: bars }, () => eighths).join(' |\n')].join('\n');
}

/** A score of several tracks, each with the same bars of four quarter notes. */
export function band(names: readonly string[], bars = 2): string {
  const track = (name: string) => t`\track "${name}"` + '\n' + Array.from({ length: bars }, () => ':4 3.3 4.3 5.3 6.3').join(' | ');
  return t`\title "Band"` + '\n' + names.map(track).join('\n');
}

const chugs = '(0.6{pm} 2.5{pm} 2.4{pm}).8*3 (0.6{pm} 2.5{pm} 2.4{pm}).16*2 (3.6 5.5 5.4).8*2 (5.6 7.5 7.4).8*2';
const tremolo = '(0.6 2.5 2.4).16*8 (3.6 5.5 5.4).16*8';
const run = ':16 12.1 15.1 12.2 15.2 12.3 14.3 12.4 14.4 12.3 14.3 12.2 15.2 12.1 15.1 17.1 15.1';
const bend = ':8 12.1 15.1{b (0 4)} 12.1 15.2 12.2{h} 15.2 14.3{v}.4';
const walk = '0.4.16*8 3.4.16*4 5.4.16*4';
const beat = ':16 (36 42) 42*3 (38 42) 42*3 (36 42) 36 42*2 (38 42) 42*3';
const blast = ':16 (36 42)*8 (38 49)*8';

/** A song as a model would write it at full density: four tracks, every bar full of eighths and sixteenths, with multipliers where a beat repeats. */
export function denseBand(bars: number): string {
  const track = (name: string, instrument: string, patterns: readonly string[]) =>
    t`\track "${name}" { instrument ${instrument} }` + '\n' + Array.from({ length: bars }, (_, bar) => patterns[bar % patterns.length] + ' |').join('\n');
  return [
    t`\title "Dense"`,
    t`\tempo 160`,
    track('Rhythm', 'distortionguitar', [chugs, chugs, chugs, tremolo]),
    track('Lead', 'overdrivenguitar', [run, bend]),
    track('Bass', 'electricbasspick', [walk]),
    track('Drums', 'percussion', [beat, beat, beat, blast]),
  ].join('\n');
}
