/** npm run report: judges the answers of a results folder and writes report.json and report.md into it. */
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildsOf } from './build.ts';
import { readPrompts } from './files.ts';
import { checkerOf, judge } from './judge.ts';
import { reportText } from './report-text.ts';
import { identityOfThisMachine } from './scrub.ts';
import { storeIn, type TrialRecord, writeJson } from './store.ts';
import { type JudgedTrial, summaryOf } from './summary.ts';
import type { Prompt } from './prompts.ts';

const { values } = parseArgs({ options: { results: { type: 'string' } } });
if (!values.results) {
  console.error('npm run report -- --results <folder>');
  process.exit(1);
}
const folder = values.results;
const identity = identityOfThisMachine();
const store = storeIn(folder, identity);
const [conditions, records, { prompts }] = await Promise.all([store.conditions(), store.trials(), readPrompts()]);
if (!conditions || records.length === 0) {
  console.error('There is no finished trial in ' + folder + '.');
  process.exit(1);
}

// The build of the run judges it. When that is gone, the current build does, and the report says so.
const builds = buildsOf();
const build = (await builds.named(conditions.server)) || (await builds.copy());
const checker = await checkerOf(build);
const wanted = new Map(prompts.map((prompt) => [prompt.id, prompt]));

function judged({ key, answer }: TrialRecord): JudgedTrial {
  return { key, usage: answer.usage, calls: answer.calls, judgement: judge(answer.text, wanted.get(key.prompt) as Prompt, checker) };
}

const trials = records.map(judged);
const days = records.map(({ startedAt }) => startedAt.slice(0, 10)).sort();
const head = {
  from: days[0] as string,
  to: days.at(-1) as string,
  clients: [...new Set(records.map(({ answer }) => answer.session.client))].sort(),
  alphaTab: checker.alphaTab,
  server: conditions.server,
  judge: build.sha,
};
const summary = summaryOf(trials, prompts.map(({ id }) => id));
await writeJson(join(folder, 'report.json'), { ...head, ...summary, trials }, identity);
const text = reportText(head, summary, trials);
await writeFile(join(folder, 'report.md'), text);
console.log(text);
