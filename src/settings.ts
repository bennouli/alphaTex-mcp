/**
 * What the environment sets. It is read once, when the server starts, and a value that makes no
 * sense stops the server there with a message, instead of being ignored.
 */
import { statSync } from 'node:fs';
import type { ImageBudget } from './shapes.js';

export interface Settings {
  /** What replaces the image budget of every client. */
  readonly budget: Partial<ImageBudget>;
  /** A folder of extra font files, or null. */
  readonly fontDir: string | null;
}

export type SettingsOutcome = { readonly ok: true; readonly settings: Settings } | { readonly ok: false; readonly message: string };

type Environment = Readonly<Record<string, string | undefined>>;

/** The variables that set a whole number from 1, and the value of the budget each sets. */
const numbers = [
  ['ALPHATEX_MCP_MAX_IMAGES', 'maxImages'],
  ['ALPHATEX_MCP_MAX_IMAGE_CHARS', 'maxBase64Chars'],
] as const;

/** The variable that names a folder of extra font files. */
export const FONT_DIR_VARIABLE = 'ALPHATEX_MCP_FONT_DIR';

function isWholeFromOne(value: string): boolean {
  return /^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value));
}

/** What is wrong with a variable that sets a number. Nothing when it is not set. */
function numberProblems(name: string, value: string | undefined): string[] {
  if (value === undefined || isWholeFromOne(value)) return [];
  return [name + ' must be a whole number from 1, but it is ' + JSON.stringify(value) + '.'];
}

function folderProblems(value: string | undefined, isFolder: (path: string) => boolean): string[] {
  if (value === undefined || isFolder(value)) return [];
  return [FONT_DIR_VARIABLE + ' must name a folder of font files, but ' + JSON.stringify(value) + ' is not a folder that can be read.'];
}

function isReadableFolder(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
}

/**
 * @param environment The variables of the process.
 * @param isFolder Tests pass their own, to stay off the disk.
 */
export function settingsFrom(environment: Environment, isFolder: (path: string) => boolean = isReadableFolder): SettingsOutcome {
  const fontDir = environment[FONT_DIR_VARIABLE];
  const [problem] = [...numbers.flatMap(([name]) => numberProblems(name, environment[name])), ...folderProblems(fontDir, isFolder)];
  if (problem !== undefined) return { ok: false, message: problem + ' Correct it or remove the variable.' };
  const budget: { -readonly [Key in keyof ImageBudget]?: number } = {};
  for (const [name, key] of numbers) if (environment[name] !== undefined) budget[key] = Number(environment[name]);
  return { ok: true, settings: { budget, fontDir: fontDir === undefined ? null : fontDir } };
}
