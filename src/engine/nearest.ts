/** The names nearest to a word that is none of them: for an instrument alphaTab does not know, and for a topic the reference does not have. */

/** One row of the edit distance table, from the row above it. */
function nextRow(above: readonly number[], letter: string, other: readonly string[]): number[] {
  const row: number[] = [];
  above.forEach((up, column) => {
    // The first column has nothing to its left: there the other word is still empty.
    const left = row[column - 1];
    const change = (above[column - 1] || 0) + Number(other[column - 1] !== letter);
    row.push(left === undefined ? up + 1 : Math.min(up + 1, left + 1, change));
  });
  return row;
}

/** How many letters must be added, removed or replaced to turn one word into the other. */
export function editDistance(from: string, to: string): number {
  const other = [...to];
  let row = Array.from({ length: other.length + 1 }, (_, column) => column);
  for (const letter of from) row = nextRow(row, letter, other);
  return row.reduce((_, last) => last);
}

interface Candidate {
  readonly name: string;
  readonly distance: number;
  /** The written name is part of this name, or this name is part of the written one. */
  readonly contains: boolean;
}

/** Whether a name and a word count as near without a look at their letters, because one stands inside the other. */
export type Inside = (name: string, query: string) => boolean;

/** The word is part of the name, or the name is part of the word. */
export function eitherInside(name: string, query: string): boolean {
  return name.includes(query) || query.includes(name);
}

/** The word is part of the name. For short names: most words contain a name of one letter. */
export function wordInside(name: string, query: string): boolean {
  return name.includes(query);
}

/** The number of letters, as editDistance counts them. */
function size(word: string): number {
  return [...word].length;
}

/**
 * The name as a candidate, or nothing when it is too far from the written name. The distance is
 * never below the difference in length, and it is that difference when one name is inside the
 * other, so the letters are compared only for names of about the same length.
 */
function candidate(query: string, name: string, tolerance: number, inside: Inside): Candidate[] {
  const apart = Math.abs(size(name) - size(query));
  if (inside(name, query)) return [{ name, distance: apart, contains: true }];
  if (apart > tolerance) return [];
  const distance = editDistance(query, name);
  return distance <= tolerance ? [{ name, distance, contains: false }] : [];
}

function byNearness(a: Candidate, b: Candidate): number {
  return Number(b.contains) - Number(a.contains) || a.distance - b.distance || a.name.length - b.name.length || a.name.localeCompare(b.name, 'en');
}

/**
 * The known names near a word, nearest first: names that contain the word or are part of it, then
 * names within one typing error per three full letters, fewer errors first.
 * @param query The word as the names are written: the caller removes what the names leave out.
 * @param inside Which names count as containing the word or being part of it.
 */
export function nearestNames(query: string, known: Iterable<string>, inside: Inside = eitherInside): string[] {
  if (query === '') return [];
  const tolerance = Math.floor(query.length / 3);
  return [...known]
    .flatMap((name) => candidate(query, name, tolerance, inside))
    .sort(byNearness)
    .map((found) => found.name);
}
