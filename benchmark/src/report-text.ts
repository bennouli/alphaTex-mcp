/** The report as Markdown. Pure. */
import { offTask } from './on-task.ts';
import type { Cell, Comparison, JudgedTrial, Summary, Verdict } from './summary.ts';
import { TARGET } from './summary.ts';

export interface ReportHead {
  /** ISO dates of the first and the last trial. */
  readonly from: string;
  readonly to: string;
  readonly clients: readonly string[];
  readonly alphaTab: string;
  /** The build whose tools the server arm used, and the build that judged. */
  readonly server: string;
  readonly judge: string;
}

const percent = (share: number) => (share * 100).toFixed(0) + '%';
const points = (share: number) => (share * 100).toFixed(1);
const whole = (value: number) => Math.round(value).toLocaleString('en-US');

function table(head: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]) => '| ' + cells.join(' | ') + ' |';
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
}

function scoreRow(cell: Cell): string[] {
  const { passed, valid, validByAlphaTab, warnings } = cell;
  return [cell.model, cell.arm, String(cell.trials), percent(passed), percent(valid), percent(validByAlphaTab), warnings === null ? 'none read' : warnings.toFixed(2)];
}

function costRow({ model, arm, turns, seconds, tokens, costUsd, calls }: Cell): string[] {
  const perTool = Object.entries(calls).map(([tool, mean]) => tool.replace('alphatex_', '') + ' ' + mean.toFixed(1));
  const { input, cacheWrite, cacheRead, output } = tokens;
  return [model, arm, turns.toFixed(1), perTool.join(', ') || 'none', ...[input, cacheWrite, cacheRead, output].map(whole), costUsd.toFixed(4), seconds.toFixed(0)];
}

const verdicts: Readonly<Record<Verdict, string>> = {
  incomplete: 'none: not every prompt has a trial in both arms',
  'no-room': 'no room to improve: the baseline reaches ' + percent(TARGET),
  met: 'success',
  'not-met': 'no success',
};

function comparisonRow({ model, prompts, interval, verdict }: Comparison): string[] {
  const figures = interval ? [points(interval.difference), points(interval.low) + ' to ' + points(interval.high)] : ['none', 'none'];
  return [model, String(prompts), ...figures, verdicts[verdict]];
}

function ruleRows({ model, arm, rules }: Cell): string[][] {
  return rules.map(({ id, scores, errors }) => [model, arm, id, String(scores), String(errors)]);
}

/** Why a trial did not pass, in a few words. */
export function failureOf({ judgement: { found, valid, errors, onTask } }: JudgedTrial): string {
  if (!found) return 'no score in the answer';
  const broken = [...new Set(errors.map(({ id }) => id))];
  const missed = onTask ? offTask(onTask) : [];
  return [...(valid ? [] : ['not valid: ' + broken.join(', ')]), ...(missed.length > 0 ? ['off task: ' + missed.join(', ')] : [])].join('; ');
}

function failureRows(trials: readonly JudgedTrial[]): string[][] {
  return trials.filter(({ judgement }) => !judgement.passed).map((trial) => [trial.key.model, trial.key.arm, trial.key.prompt, String(trial.key.trial), failureOf(trial)]);
}

export function reportText(head: ReportHead, { cells, comparisons }: Summary, trials: readonly JudgedTrial[]): string {
  const sameBuild = head.server === head.judge ? '' : ' The score was judged by another build than the one the server arm used.';
  return [
    '# Benchmark report',
    'Trials from ' + head.from + ' to ' + head.to + ', Claude Code ' + head.clients.join(', ') + ', alphaTab ' + head.alphaTab + '. Server build ' + head.server + ', judged by build ' + head.judge + '.' + sameBuild,
    '## Scores',
    'Passed is the primary score: valid by the full rules and on task. Warnings are per score that alphaTab reads.',
    table(['Model', 'Arm', 'Trials', 'Passed', 'Valid', 'Valid by alphaTab alone', 'Warnings'], cells.map(scoreRow)),
    '## Difference between the arms',
    'Server minus baseline in percentage points, with the 95% interval of a paired bootstrap over the prompts.',
    table(['Model', 'Prompts', 'Difference', '95% interval', 'Verdict'], comparisons.map(comparisonRow)),
    '## Effort per trial',
    table(['Model', 'Arm', 'Turns', 'Calls', 'Input', 'Cache write', 'Cache read', 'Output', 'USD', 'Seconds'], cells.map(costRow)),
    '## Errors by rule',
    'A report lists at most 25 problems of a score, so the last column can be too low.',
    table(['Model', 'Arm', 'Rule', 'Scores', 'Errors listed'], cells.flatMap(ruleRows)),
    '## Trials that did not pass',
    table(['Model', 'Arm', 'Prompt', 'Trial', 'Why'], failureRows(trials)),
  ].join('\n\n') + '\n';
}
