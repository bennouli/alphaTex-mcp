/**
 * A process that owns an engine the way the server does: it wires the signals, starts a stub
 * engine, prints the id of that engine and then lets it hang in a request.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// From the current directory, so that mutator's copies of the project test their own build.
const built = (path) => import(pathToFileURL(resolve('dist', path)).href);
const { EngineClient } = await built('engine/client.js');
const { killEngineOnSignal } = await built('shutdown.js');

const engine = new EngineClient(resolve('tests/support/stub-engine.mjs'), { validate: 60_000 });
killEngineOnSignal(engine);
const first = await engine.request({ kind: 'validate', alphatex: 'hello' });
console.log(first.reply.report.pid);
void engine.request({ kind: 'validate', alphatex: 'hang' });
