/** Keeps the trials of one results folder comparable: all of them are made under the same conditions. */
import { isDeepStrictEqual } from 'node:util';
import type { Build, Builds } from './build.ts';
import { checkerOf } from './judge.ts';
import { MAX_TURNS, SYSTEM_PROMPT } from './plan.ts';
import type { Conditions, Store } from './store.ts';

/**
 * The build a run in this folder has to use: the one it began with, or the current one when the
 * folder is new. Throws when the folder holds trials that were made under other conditions.
 * @param prompts The sha of prompts.json.
 */
export async function buildFor(store: Store, builds: Builds, prompts: string): Promise<Build> {
  const before = await store.conditions();
  const build = before ? await builds.named(before.server) : await builds.copy();
  if (!build) throw new Error('The server build of this run is gone, and the package has been built differently since. Use another --results folder.');
  const { alphaTab } = await checkerOf(build);
  const now: Conditions = { server: build.sha, alphaTab, systemPrompt: SYSTEM_PROMPT, maxTurns: MAX_TURNS, prompts };
  if (before && !isDeepStrictEqual(before, now)) throw new Error('This folder holds trials made under other conditions (see its conditions.json). Use another --results folder.');
  if (!before) await store.begin(now);
  return build;
}
