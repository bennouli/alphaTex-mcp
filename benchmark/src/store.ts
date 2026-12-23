/** The files of a run: one JSON file for each finished trial, so that a run can stop anywhere and go on later. */
import { appendFile, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { TrialKey } from './plan.ts';
import { type Identity, scrub } from './scrub.ts';
import type { Answer, Outside } from './stream.ts';

/** What every trial of a run shares. Trials made under other conditions belong into another folder. */
export interface Conditions {
  /** The sha of the server build. */
  readonly server: string;
  readonly alphaTab: string;
  readonly systemPrompt: string;
  readonly maxTurns: number;
  /** The sha of prompts.json. */
  readonly prompts: string;
}

export interface TrialRecord {
  readonly key: TrialKey;
  readonly startedAt: string;
  readonly answer: Answer;
}

export interface Store {
  conditions(): Promise<Conditions | null>;
  begin(conditions: Conditions): Promise<void>;
  has(key: TrialKey): Promise<boolean>;
  save(record: TrialRecord): Promise<void>;
  /** Notes a trial that does not count. It leaves no trial file, so it is run again. */
  note(key: TrialKey, startedAt: string, outside: Outside): Promise<void>;
  trials(): Promise<TrialRecord[]>;
}

function missing(error: unknown): null {
  if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
  throw error;
}

/** Everything that is written goes through here: no file names whoever ran the benchmark. */
function clean(value: unknown, identity: Identity, indent?: number): string {
  return JSON.stringify(value, (_, part: unknown) => (typeof part === 'string' ? scrub(part, identity) : part), indent);
}

/** Written beside its place and then moved there, so that a file is either whole or not there. */
export async function writeJson(path: string, value: unknown, identity: Identity): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path + '.part', clean(value, identity, 2) + '\n');
  await rename(path + '.part', path);
}

export function storeIn(folder: string, identity: Identity): Store {
  const conditionsFile = join(folder, 'conditions.json');
  const trialFile = ({ prompt, model, arm, trial }: TrialKey) => join(folder, 'trials', model, arm, prompt + '.' + trial + '.json');
  const read = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
  return {
    conditions: () => read(conditionsFile).catch(missing),
    begin: (conditions) => writeJson(conditionsFile, conditions, identity),
    has: (key) => read(trialFile(key)).then(() => true, (error: unknown) => missing(error) !== null),
    save: (record) => writeJson(trialFile(record.key), record, identity),
    async note(key, startedAt, { reason, detail }) {
      await mkdir(folder, { recursive: true });
      await appendFile(join(folder, 'not-counted.jsonl'), clean({ ...key, startedAt, reason, detail }, identity) + '\n');
    },
    async trials() {
      const names = (await readdir(join(folder, 'trials'), { recursive: true }).catch(missing)) || [];
      const files = names.filter((name) => name.endsWith('.json')).sort();
      return Promise.all(files.map((name) => read(join(folder, 'trials', name))));
    },
  };
}
