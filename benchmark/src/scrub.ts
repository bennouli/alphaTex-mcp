/** Keeps the details of whoever runs the benchmark out of the files it writes. */
import { execFileSync } from 'node:child_process';
import { homedir, userInfo } from 'node:os';

export interface Identity {
  readonly home: string;
  readonly names: readonly string[];
}

const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
/** Account names that are ordinary words. "root" is one of music. */
const ordinary = new Set(['root', 'user', 'admin']);

function fromGit(setting: string): string {
  try {
    return execFileSync('git', ['config', setting], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

/** The words of the part before the @, which are often a name. */
function wordsOf(address: string): string[] {
  return address.replace(/@.*/, '').split(/[^A-Za-z]+/);
}

/** @param words Names, and other words that may be none: short ones and ordinary ones are left out. */
export function identityOf(home: string, words: readonly string[]): Identity {
  return { home, names: [...new Set(words)].filter((word) => word.length > 2 && !ordinary.has(word.toLowerCase())) };
}

/** Who runs this. It is read from the machine at run time, so that no file has to name it. */
export function identityOfThisMachine(): Identity {
  return identityOf(homedir(), [userInfo().username, ...fromGit('user.name').split(/\s+/), ...wordsOf(fromGit('user.email'))]);
}

type Detail = [kind: string, pattern: RegExp, replacement: string];

function detailsOf({ home, names }: Identity): Detail[] {
  const literal = (text: string) => text.replace(/[^\w\s]/g, '\\$&');
  return [
    ['email address', email, '[email]'],
    ['home directory', new RegExp(literal(home), 'g'), '~'],
    ...names.map((name): Detail => ['name', new RegExp('(?<![A-Za-z0-9])' + literal(name) + '(?![A-Za-z0-9])', 'gi'), '[name]']),
  ];
}

/** Replaces every email address, the home directory and the names. */
export function scrub(text: string, identity: Identity): string {
  return detailsOf(identity).reduce((clean, [, pattern, replacement]) => clean.replace(pattern, replacement), text);
}

/** Which kinds of personal detail a text holds. The name in an address or in a path is not counted again. */
export function personalDetails(text: string, identity: Identity): string[] {
  const kinds = new Set<string>();
  let rest = text;
  for (const [kind, pattern, replacement] of detailsOf(identity)) {
    const clean = rest.replace(pattern, replacement);
    if (clean !== rest) kinds.add(kind);
    rest = clean;
  }
  return [...kinds];
}
