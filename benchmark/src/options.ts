/** The command line of a run. */
import { parseArgs } from 'node:util';
import { arms, defaultModels, type Plan } from './plan.ts';

export const usage = `npm run trials -- --results <folder> --trials <n> [--prompts id,id] [--models id,id] [--arms baseline,server] [--jobs <n>] [--dry-run]

Every trial uses the Claude plan that Claude Code is signed in with. The whole benchmark is --trials 3: 540 trials.
The same command goes on where a run has stopped.`;

export interface Options {
  readonly results: string;
  readonly plan: Plan;
  readonly jobs: number;
  readonly dryRun: boolean;
}

function chosen<Value extends string>(what: string, list: string | undefined, all: readonly Value[]): readonly Value[] {
  if (list === undefined) return all;
  const names = list.split(',');
  const unknown = names.filter((name) => !(all as readonly string[]).includes(name));
  if (unknown.length > 0) throw new Error('Unknown ' + what + ': ' + unknown.join(', ') + '. Known: ' + all.join(', '));
  return names as Value[];
}

function wholeFromOne(what: string, value: string | undefined): number {
  if (value === undefined || !/^[1-9]\d{0,5}$/.test(value)) throw new Error(what + ' must be a whole number from 1.');
  return Number(value);
}

/** Reads the arguments. Throws an error that says what is wrong with them. */
export function optionsOf(args: readonly string[], prompts: readonly string[]): Options {
  const text = { type: 'string' } as const;
  const { values } = parseArgs({
    args: [...args],
    options: { results: text, trials: text, prompts: text, models: text, arms: text, jobs: { ...text, default: '1' }, 'dry-run': { type: 'boolean', default: false } },
  });
  if (!values.results) throw new Error('--results must name a folder.');
  return {
    results: values.results,
    plan: {
      prompts: chosen('prompt', values.prompts, prompts),
      models: values.models?.split(',') || defaultModels,
      arms: chosen('arm', values.arms, arms),
      trials: wholeFromOne('--trials', values.trials),
    },
    jobs: wholeFromOne('--jobs', values.jobs),
    dryRun: values['dry-run'],
  };
}
