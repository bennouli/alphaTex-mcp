/** npm run trials: runs the trials that a results folder still lacks. */
import { buildsOf, serverScript } from './build.ts';
import { claudeCode } from './claude-code.ts';
import { buildFor } from './conditions.ts';
import { readPrompts } from './files.ts';
import { type Options, optionsOf, usage } from './options.ts';
import { trialsOf } from './plan.ts';
import { nameOf, runTrials } from './run-trials.ts';
import { identityOfThisMachine } from './scrub.ts';
import { storeIn } from './store.ts';

const { prompts, sha } = await readPrompts();

async function run({ results, plan, jobs, dryRun }: Options): Promise<void> {
  const keys = trialsOf(plan);
  if (dryRun) return console.log([keys.length + ' trials:', ...keys.map(nameOf)].join('\n'));
  const store = storeIn(results, identityOfThisMachine());
  const build = await buildFor(store, buildsOf(), sha);
  const { finished, kept, open, stopped } = await runTrials(keys, { prompts, runner: claudeCode(serverScript(build)), store, jobs, say: console.log });
  console.log(finished + ' trials finished, ' + kept + ' were there already, ' + open + ' are open.');
  if (stopped) console.log('Stopped: ' + stopped.reason + ' (' + stopped.detail + ').');
  if (open === 0) return;
  console.log('Everything finished is kept. To go on, run the same command again' + (stopped?.reason === 'usage-limit' ? ' after the limit has reset.' : '.'));
  process.exitCode = 1;
}

try {
  await run(optionsOf(process.argv.slice(2), prompts.map(({ id }) => id)));
} catch (error) {
  console.error((error as Error).message + '\n\n' + usage);
  process.exitCode = 1;
}
