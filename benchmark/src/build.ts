/** Copies of the built package outside the repository, so that a new build during a run changes nothing. */
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const packageRoot = resolve(import.meta.dirname, '../..');

/** The folders a running server reads. They name the build. */
const contents = ['dist', 'content', 'fonts'];

export interface Build {
  readonly folder: string;
  /** Names the content of the build. */
  readonly sha: string;
}

export interface Builds {
  /** Copies the current build of the package. The copy of an equal build is used again. */
  copy(): Promise<Build>;
  /** The build a run began with, or null when neither its copy nor an equal build is there any more. */
  named(sha: string): Promise<Build | null>;
}

async function shaOf(folder: string): Promise<string> {
  const hash = createHash('sha256');
  for (const part of contents) {
    const files = (await readdir(join(folder, part), { recursive: true })).filter((name) => /\.(js|md|otf)$/.test(name)).sort();
    for (const name of files) hash.update(part + '/' + name + '\0').update(await readFile(join(folder, part, name)));
  }
  return hash.digest('hex').slice(0, 16);
}

function exists(path: string): Promise<boolean> {
  return stat(path).then(() => true, () => false);
}

/** @param store Where the copies are kept. */
export function buildsOf(root = packageRoot, store = join(tmpdir(), 'alphatex-benchmark')): Builds {
  async function copy(): Promise<Build> {
    await mkdir(store, { recursive: true });
    const draft = await mkdtemp(join(store, 'draft-'));
    await Promise.all([...contents, 'package.json'].map((part) => cp(join(root, part), join(draft, part), { recursive: true })));
    await symlink(join(root, 'node_modules'), join(draft, 'node_modules'), 'dir');
    const sha = await shaOf(draft);
    const folder = join(store, sha);
    if (await exists(folder)) await rm(draft, { recursive: true });
    else await rename(draft, folder);
    return { folder, sha };
  }
  return {
    copy,
    async named(sha) {
      const folder = join(store, sha);
      if (await exists(folder)) return { folder, sha };
      const current = await copy();
      return current.sha === sha ? current : null;
    },
  };
}

export function serverScript({ folder }: Build): string {
  return join(folder, 'dist', 'server.js');
}

/** Loads a module of a build. The caller names its type, which comes from the sources of the package. */
export async function moduleOf<Module>({ folder }: Build, path: string): Promise<Module> {
  return (await import(pathToFileURL(join(folder, 'dist', path)).href)) as Module;
}
