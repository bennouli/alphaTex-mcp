/** Seeded random alphaTex for comparing the checker with alphaTab. Structure-heavy on purpose. */
export interface Random {
  next(): number;
  int(n: number): number;
  pick<T>(values: readonly T[]): T;
  chance(p: number): boolean;
}

export function rng(seed: number): Random {
  let a = seed >>> 0;
  const next = (): number => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (n: number): number => Math.floor(next() * n);
  const pick = <T>(values: readonly T[]): T => values[int(values.length)] as T;
  const chance = (p: number): boolean => next() < p;
  return { next, int, pick, chance };
}
const SIGS = ['(4 4)', '(3 4)', '(6 8)', '(2 4)', '(5 4)', 'common', '(7 8)'];
/** A score with tracks, staves, voices and bars in a sensible order, with oddities sprinkled in. */
export function generate(seed: number): string {
  const R = rng(seed);
  const out: string[] = [];
  let mode = 'staffWise';
  if (R.chance(0.3)) out.push('\\title ("t' + seed + '")');
  if (R.chance(0.2)) out.push('\\tempo (' + R.pick([60, 90, 120, 200]) + ')');
  if (R.chance(0.25)) { out.push('\\voiceMode (barWise)'); mode = 'barWise'; }
  const nTracks = 1 + R.int(3);
  const maxBars = 1 + R.int(5);
  const beat = (kind: string, allowPre = true): string => {
    const dur = R.pick(['', '', '.4', '.8', '.2', '.16', '.1']);
    const fx = R.pick(['', '', '', '', '{d}', '{tu 3}', '{gr}', '{tu (5 4)}', '{dd}']);
    const mul = R.pick(['', '', '', '*2', '*3', '*4', '*1']);
    let core: string;
    if (kind === 'fretted') core = R.pick(['3.3', '0.6', '(3.3 5.4)', 'r', 'x.2', '-.3', '12.1', '(0.6 2.5 2.4)']);
    else if (kind === 'pitched') core = R.pick(['C4', 'D#5', '(C4 E4 G4)', 'r', 'Bb3', 'A2']);
    else core = R.pick(['KickHit', 'SnareHit', '(KickHit HiHatClosed)', 'r', '(36 42)', 'HiHatClosed']);
    const pre = allowPre && R.chance(0.12) ? ':' + R.pick([4, 8, 16, 2]) + (R.chance(0.3) ? ' {tu 3}' : '') + ' ' : '';
    return pre + core + dur + (R.chance(0.5) ? fx + mul : mul + '');
  };
  const barMetas = (): string[] => {
    const m: string[] = [];
    if (R.chance(0.18)) m.push('\\ts ' + R.pick(SIGS));
    if (R.chance(0.08)) m.push('\\tempo (' + R.pick([70, 140]) + ')');
    if (R.chance(0.05)) m.push('\\ac');
    if (R.chance(0.04)) m.push('\\ft');
    if (R.chance(0.04)) m.push('\\ro');
    if (R.chance(0.04)) m.push('\\rc (2)');
    if (R.chance(0.04)) m.push('\\section ("S")');
    if (R.chance(0.03)) m.push('\\ks (G)');
    if (R.chance(0.03)) m.push('\\simile (simple)');
    if (R.chance(0.03)) m.push('\\db');
    return m;
  };
  const content = (kind: string): string[] => {
    const n = R.pick([0, 1, 1, 2, 2, 3, 4]);
    const parts: string[] = [];
    let loneDur = false;
    for (let i = 0; i < n; i++) {
      parts.push(beat(kind, !loneDur)); loneDur = false;
      if (R.chance(0.04)) parts.push('.');                    // stray dot
      if (R.chance(0.05)) parts.push('\\tempo (' + R.pick([80, 100]) + ')'); // mid-bar metadata
      if (R.chance(0.02)) parts.push('\\ts ' + R.pick(SIGS));
      if (i < n - 1 && R.chance(0.03)) { parts.push(':' + R.pick([4, 8])); loneDur = true; }   // lone duration change
    }
    return parts;
  };
  for (let t = 0; t < nTracks; t++) {
    const kind = R.pick(['fretted', 'fretted', 'pitched', 'perc']);
    if (R.chance(0.15)) out.push(...barMetas());               // bar metadata written before \track
    if (t > 0 || R.chance(0.7)) {
      let tag = '\\track "T' + t + '"';
      if (kind === 'perc') tag += ' {instrument percussion}';
      else if (R.chance(0.3)) tag += ' {instrument ' + R.pick(['violin', '"Distortion Guitar"', '30']) + '}';
      out.push(tag);
      if (R.chance(0.04)) out.push('\\track "X' + t + '"');    // doubled track tag
    }
    const nStaves = R.chance(0.25) ? 2 : 1;
    for (let s = 0; s < nStaves; s++) {
      if (nStaves > 1 || R.chance(0.3)) {
        out.push('\\staff' + (kind === 'pitched' ? ' {score}' : R.pick(['', ' {tabs}', ' {score tabs}'])));
        if (R.chance(0.04)) out.push('\\staff');
      }
      if (kind === 'pitched') out.push('\\tuning (piano)');
      if (kind === 'perc') out.push('\\articulation (defaults)');
      if (R.chance(0.06)) { mode = mode === 'barWise' ? 'staffWise' : 'barWise'; out.push('\\voiceMode (' + mode + ')'); }
      const nVoices = R.pick([1, 1, 1, 2, 2, 3]);
      const nBars = 1 + R.int(maxBars);
      if (mode === 'staffWise') {
        for (let v = 0; v < nVoices; v++) {
          if (nVoices > 1 || R.chance(0.1)) out.push('\\voice');
          const vb = v === 0 ? nBars : 1 + R.int(nBars + 1);
          for (let b = 0; b < vb; b++) {
            out.push(...barMetas(), ...content(kind));
            if (!(R.chance(0.05)) ) out.push('|');
          }
        }
      } else {
        for (let b = 0; b < nBars; b++) {
          const vs = R.pick([1, nVoices, nVoices]);
          for (let v = 0; v < vs; v++) {
            if (vs > 1 || R.chance(0.2)) out.push('\\voice');
            out.push(...barMetas(), ...content(kind));
          }
          if (!R.chance(0.05)) out.push('|');
        }
      }
    }
  }
  return out.join(R.chance(0.5) ? ' ' : '\n');
}

// Second generator: no musical structure at all. Structural tags, bar metadata, beats and bar lines in
// random order, so that the importer's track/staff/voice bookkeeping is driven through odd states.
export function generateChaos(seed: number): string {
  const R = rng(seed * 7919 + 13);
  const n = 4 + R.int(50);
  const out: string[] = [];
  let lastWasDuration = false;
  const weighted: readonly (readonly [number, () => string])[] = [
    [22, () => '|'],
    [30, () => R.pick(['3.3.4', 'r.8', '3.3*2', '(3.3 5.4).2', '0.6.16*4', 'r', '5.2', '3.3.4{gr}', 'x.3.8', '-.3', '3.3.4{tu 3}*3', 'r.1'])],
    [10, () => '\\voice'],
    [5, () => '\\track "T"'],
    [5, () => '\\staff'],
    [2, () => '\\staff {score tabs}'],
    [3, () => '\\voiceMode (' + R.pick(['barWise', 'staffWise']) + ')'],
    [6, () => '\\ts ' + R.pick(SIGS)],
    [3, () => '\\tempo (' + R.pick([70, 140]) + ')'],
    [2, () => '\\ac'],
    [1, () => '\\ft'],
    [1, () => '\\ro'],
    [1, () => '\\rc (2)'],
    [1, () => '\\section ("S")'],
    [1, () => '\\ks (G)'],
    [1, () => '\\simile (simple)'],
    [1, () => '\\db'],
    [1, () => '\\title ("x")'],
    [1, () => '\\capo (2)'],
    [2, () => '.'],
    [3, () => 'DUR'],
  ];
  const total = weighted.reduce((a, w) => a + w[0], 0);
  for (let i = 0; i < n; i++) {
    let x = R.int(total), tok = '';
    for (const [w, f] of weighted) { if (x < w) { tok = f(); break; } x -= w; }
    if (tok === 'DUR') {
      if (lastWasDuration) continue;
      out.push(':' + R.pick([4, 8, 16]));
      lastWasDuration = true;
      continue;
    }
    if (lastWasDuration && !/^[0-9(rx-]/.test(tok)) out.push('3.3'); // a duration change needs a beat after it
    lastWasDuration = false;
    out.push(tok);
  }
  if (lastWasDuration) out.push('3.3');
  return out.join(' ');
}
