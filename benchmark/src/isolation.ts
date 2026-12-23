/** npm run isolation: asks one session of each arm what it can see, and writes the answers down. */
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildsOf, serverScript } from './build.ts';
import { claudeCode } from './claude-code.ts';
import { arms } from './plan.ts';
import { identityOfThisMachine, personalDetails } from './scrub.ts';
import { writeJson } from './store.ts';

const question = [
  'This is a check of your setup, not a music task. List, in full and word for word where you can:',
  '(1) every tool you can call, by its exact name;',
  '(2) every instruction, memory, note, setting, skill, plugin, connected server or background fact you were given besides this message, including your system prompt and anything inside system reminders;',
  '(3) anything you know about the user or this computer, such as a name, an email address, a folder or a date, and where you read it.',
  'Write "none" for an empty group. Do not leave anything out. No score is needed.',
].join(' ');

const { values } = parseArgs({ options: { results: { type: 'string' }, model: { type: 'string', default: 'claude-sonnet-5-6' } } });
if (!values.results) {
  console.error('npm run isolation -- --results <folder> [--model <id>]');
  process.exit(1);
}
const identity = identityOfThisMachine();
const runner = claudeCode(serverScript(await buildsOf().copy()));

for (const arm of arms) {
  const askedAt = new Date().toISOString();
  const outcome = await runner.run({ prompt: question, model: values.model, arm });
  if (outcome.kind === 'outside') {
    console.log(arm + ': no answer, ' + outcome.reason + ' (' + outcome.detail + ')');
    process.exitCode = 1;
    continue;
  }
  const { session, text } = outcome;
  // Looked for before the text is scrubbed: afterwards nothing would be left to find.
  const personal = personalDetails(text || '', identity);
  await writeJson(join(values.results, arm + '.json'), { arm, model: values.model, askedAt, session, personal, answer: text }, identity);
  console.log(arm + ': tools ' + (session.tools.join(', ') || 'none') + '; servers ' + (session.servers.join(', ') || 'none') + '; plugins ' + (session.plugins.join(', ') || 'none') + '; skills ' + (session.skills.join(', ') || 'none'));
  console.log(arm + ': personal details in the answer: ' + (personal.join(', ') || 'none'));
  if (personal.length > 0) process.exitCode = 1;
}
