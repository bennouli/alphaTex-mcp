/** The files the command lines share. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Prompts } from './prompts.ts';

const benchmark = join(import.meta.dirname, '..');

/** The prompts, and the sha that names this version of them. */
export async function readPrompts() {
  const text = await readFile(join(benchmark, 'prompts.json'), 'utf8');
  return { prompts: Prompts.parse(JSON.parse(text)), sha: createHash('sha256').update(text).digest('hex').slice(0, 16) };
}
