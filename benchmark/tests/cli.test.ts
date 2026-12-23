import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';

const benchmark = join(import.meta.dirname, '..');
let folder: string;

/** The command lines run as a user runs them, but `claude` is a stand-in and the builds are copied into the folder of the test. */
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'benchmark-test-'));
  const client = join(import.meta.dirname, 'support', 'client.mjs');
  await chmod(client, 0o755);
  await mkdir(join(folder, 'bin'));
  await symlink(client, join(folder, 'bin', 'claude'));
});
afterEach(() => rm(folder, { recursive: true }));

function npmRun(script: string, ...args: string[]): Promise<{ code: number; out: string }> {
  const env = { ...process.env, PATH: join(folder, 'bin') + ':' + process.env['PATH'], TMPDIR: folder };
  return new Promise((resolve) => {
    execFile(process.execPath, [join(benchmark, 'src', script), ...args], { cwd: folder, env }, (error, stdout, stderr) =>
      resolve({ code: error ? Number(error.code) : 0, out: stdout + stderr }),
    );
  });
}

const one = ['--results', 'out', '--trials', '1', '--prompts', 'bass-01', '--arms', 'baseline'];

test('runs a trial, does not run it again, and reports on it', async () => {
  const first = await npmRun('run.ts', ...one, '--models', 'm');
  expect(first).toMatchObject({ code: 0, out: expect.stringContaining('1 trials finished, 0 were there already, 0 are open.') });
  expect((await npmRun('run.ts', ...one, '--models', 'm')).out).toBe('0 trials finished, 1 were there already, 0 are open.\n');

  const report = await npmRun('report.ts', '--results', 'out');
  expect(report.code).toBe(0);
  expect(report.out).toContain('| m | baseline | bass-01 | 1 | off task: bars |');
  expect(await readFile(join(folder, 'out', 'report.md'), 'utf8')).toBe(report.out.replace(/\n$/, ''));
  expect(JSON.parse(await readFile(join(folder, 'out', 'report.json'), 'utf8'))).toMatchObject({ cells: [{ model: 'm', valid: 1, passed: 0 }], trials: [{ judgement: { signatures: ['4/4'] } }] });
});

test('at a usage limit it says how to go on, and fails', async () => {
  const { code, out } = await npmRun('run.ts', ...one, '--models', 'limited');
  expect(code).toBe(1);
  expect(out).toContain("Stopped: usage-limit (You've hit your session limit).");
  expect(out).toContain('To go on, run the same command again after the limit has reset.');
});

test('a dry run lists the trials and runs none', async () => {
  const { code, out } = await npmRun('run.ts', ...one, '--models', 'm', '--dry-run');
  expect({ code, out }).toEqual({ code: 0, out: '1 trials:\nbass-01 m baseline 1\n' });
  expect(await readdir(folder)).toEqual(['bin']);
});

test('a wrong command line shows how to use it', async () => {
  const { code, out } = await npmRun('run.ts', '--results', 'out');
  expect(code).toBe(1);
  expect(out).toContain('--trials must be a whole number from 1.\n\nnpm run trials -- --results <folder>');
});

test('there is no report without a trial', async () => {
  expect(await npmRun('report.ts', '--results', 'out')).toMatchObject({ code: 1, out: expect.stringContaining('no finished trial') });
});

test('the isolation check writes down what a session answers and fails when an arm lacks its tools', async () => {
  const { code, out } = await npmRun('isolation.ts', '--results', 'seen');
  expect(code).toBe(1);
  expect(out).toContain('baseline: tools none; servers none; plugins none; skills none');
  expect(out).toContain('server: no answer, wrong-tools');
  expect(JSON.parse(await readFile(join(folder, 'seen', 'baseline.json'), 'utf8'))).toMatchObject({ arm: 'baseline', session: { tools: [] } });
});
