import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type Builds, buildsOf, moduleOf, packageRoot, serverScript } from '../src/build.ts';
import { buildFor } from '../src/conditions.ts';
import { type Store, storeIn } from '../src/store.ts';

let folder: string;
let root: string;
let builds: Builds;
let store: Store;

/** A package as small as it can be. */
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'benchmark-test-'));
  root = join(folder, 'package');
  for (const part of ['dist/deep', 'content', 'fonts', 'node_modules']) await mkdir(join(root, part), { recursive: true });
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  await writeFile(join(root, 'dist/server.js'), 'export const name = "first";');
  await writeFile(join(root, 'content/basics.md'), 'text');
  builds = buildsOf(root, join(folder, 'copies'));
  store = storeIn(join(folder, 'results'), { home: '/home/ada', names: [] });
});
afterEach(() => rm(folder, { recursive: true }));

test('a copy keeps what it holds when the package is built anew', async () => {
  const build = await builds.copy();
  await writeFile(join(root, 'dist/server.js'), 'export const name = "second";');
  expect(await readFile(serverScript(build), 'utf8')).toContain('first');
  expect(await moduleOf(build, 'server.js')).toMatchObject({ name: 'first' });
  expect(await realpath(join(build.folder, 'node_modules'))).toBe(await realpath(join(root, 'node_modules')));
});

test('an equal build has the same name, and a change in any part gives another', async () => {
  const { sha } = await builds.copy();
  expect((await builds.copy()).sha).toBe(sha);
  await writeFile(join(root, 'dist/server.js.map'), 'a map is no part of the build');
  expect((await builds.copy()).sha).toBe(sha);
  await writeFile(join(root, 'content/basics.md'), 'other text');
  const other = (await builds.copy()).sha;
  await writeFile(join(root, 'dist/deep/part.js'), '');
  expect(new Set([sha, other, (await builds.copy()).sha]).size).toBe(3);
});

test('finds a build by its name: its copy, an equal build, or nothing', async () => {
  const build = await builds.copy();
  await writeFile(join(root, 'content/basics.md'), 'other text');
  expect(await builds.named(build.sha)).toEqual(build);
  await rm(build.folder, { recursive: true });
  expect(await builds.named(build.sha)).toBeNull();
  await writeFile(join(root, 'content/basics.md'), 'text');
  expect(await builds.named(build.sha)).toEqual(build);
});

test('a run goes on with the build it began with, and only under the same conditions', async () => {
  // The conditions name the alphaTab of the build, so this package needs the real checker.
  await rm(join(root, 'dist'), { recursive: true });
  await rm(join(root, 'node_modules'), { recursive: true });
  await cp(join(packageRoot, 'dist'), join(root, 'dist'), { recursive: true });
  await cp(join(packageRoot, 'package.json'), join(root, 'package.json'));
  const linked = buildsOf(root, join(folder, 'copies'));
  await symlink(await realpath(join(packageRoot, 'node_modules')), join(root, 'node_modules'));

  const first = await buildFor(store, linked, 'prompts-1');
  await writeFile(join(root, 'content/basics.md'), 'a new build');
  expect(await buildFor(store, linked, 'prompts-1')).toEqual(first);
  await expect(buildFor(store, linked, 'prompts-2')).rejects.toThrow('other conditions');
  await rm(first.folder, { recursive: true });
  await expect(buildFor(store, linked, 'prompts-1')).rejects.toThrow('is gone');
});
