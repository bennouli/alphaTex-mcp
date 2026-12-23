import type { Problem } from '#dist/shapes.js';

/** Replaces a range of a text. Offsets count code points, as the positions of a problem do. */
export function spliced(alphatex: string, from: number, to: number, put: string): string {
  const points = [...alphatex];
  return points.slice(0, from).join('') + put + points.slice(to).join('');
}

/** The text with something written right after the place a problem points at. */
export function addedAfter(alphatex: string, problem: Problem, put: string): string {
  if (!problem.position) throw new Error(problem.id + ' has no position: ' + problem.message);
  const { offset } = problem.position.end;
  return spliced(alphatex, offset, offset, ' ' + put);
}

/** The rest or rests that a message about a short bar offers, or nothing when it names the missing length alone. */
export function offeredRest(message: string): string | undefined {
  return /, for example the rests? (\S+?)\.(?: |$)/.exec(message)?.[1];
}
