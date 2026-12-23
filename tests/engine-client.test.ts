import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EngineClient } from '#dist/engine/client.js';
import { isAlive, isGoneSoon, sleep } from './support/processes.js';

const stubPath = resolve('tests/support/stub-engine.mjs');
/** Long enough for a stub to start and answer on a busy machine, short enough to wait for in a test. */
const LIMIT_MS = 1_500;

const engines: EngineClient[] = [];

/** An engine client on a stub child. Whatever a test leaves running is killed after it. */
function clientOf(childPath = stubPath, limitMs = LIMIT_MS): EngineClient {
  const engine = new EngineClient(childPath, { validate: limitMs, reference: limitMs, render: limitMs });
  engines.push(engine);
  return engine;
}

afterEach(() => {
  for (const engine of engines.splice(0)) engine.kill();
});

const ask = (engine: EngineClient, alphatex: string, signal?: AbortSignal) => engine.request({ kind: 'validate', alphatex }, signal);

/** What the stub answered: which process it is and what it was asked. */
async function answer(engine: EngineClient, alphatex = 'hello'): Promise<{ pid: number; alphatex: string }> {
  const outcome = await ask(engine, alphatex);
  if (!outcome.ok) throw new Error('The stub did not answer: ' + JSON.stringify(outcome.failure));
  return outcome.reply.report as unknown as { pid: number; alphatex: string };
}

describe('requests', () => {
  it('are answered one at a time, in the order they were made, by one engine', async () => {
    const engine = clientOf();
    const answers = await Promise.all(['one', 'two', 'three'].map((text) => answer(engine, text)));
    expect(answers.map((reply) => reply.alphatex)).toEqual(['one', 'two', 'three']);
    expect(new Set(answers.map((reply) => reply.pid)).size).toBe(1);
    expect(isAlive(answers[0]?.pid ?? 0)).toBe(true);
  });

  it('one that is made the moment another ends takes its place behind those that wait', async () => {
    const engine = clientOf();
    const order: string[] = [];
    const noted = async (text: string) => {
      expect((await answer(engine, text)).alphatex).toBe(text);
      order.push(text);
    };
    const first = noted('one');
    const waiting = noted('two');
    await first;
    await Promise.all([noted('late'), waiting]);
    expect(order).toEqual(['one', 'two', 'late']);
  });

  it('a refusal of the engine is the outcome of that request, and the engine stays', async () => {
    const engine = clientOf();
    const { pid } = await answer(engine);
    expect(await ask(engine, 'refuse')).toEqual({ ok: false, failure: { code: 'invalid-arguments', message: 'The stub refuses.' } });
    expect((await answer(engine)).pid).toBe(pid);
  });
});

describe('an engine that fails', () => {
  it('over the time limit: the outcome names the limit, the engine is killed and the next request gets a new one', async () => {
    const engine = clientOf();
    const { pid } = await answer(engine);
    const started = performance.now();
    expect(await ask(engine, 'hang')).toEqual({ ok: false, failure: { code: 'timed-out', limitMs: LIMIT_MS } });
    const took = performance.now() - started;
    expect(took).toBeGreaterThanOrEqual(LIMIT_MS - 20);
    expect(took).toBeLessThan(LIMIT_MS + 1_000);
    expect(await isGoneSoon(pid)).toBe(true);
    const next = await answer(engine);
    expect(next.pid).not.toBe(pid);
  });

  it('exits during a request: engine-exited, and the next request gets a new one', async () => {
    const engine = clientOf();
    const { pid } = await answer(engine);
    expect(await ask(engine, 'exit')).toEqual({ ok: false, failure: { code: 'engine-exited' } });
    expect((await answer(engine)).pid).not.toBe(pid);
  });

  it('dies between two requests: the next request gets a new one', async () => {
    const engine = clientOf();
    const { pid } = await answer(engine, 'answer, then exit');
    expect(await isGoneSoon(pid)).toBe(true);
    expect((await answer(engine)).pid).not.toBe(pid);
  });

  it('a failed request does not hold up the ones behind it, and their time starts when their turn comes', async () => {
    const engine = clientOf();
    const [hung, next] = await Promise.all([ask(engine, 'hang'), ask(engine, 'after the hang')]);
    expect(hung).toEqual({ ok: false, failure: { code: 'timed-out', limitMs: LIMIT_MS } });
    expect(next).toMatchObject({ ok: true, reply: { report: { alphatex: 'after the hang' } } });
  });

  it('cannot start, because it leaves while it loads: every request ends as engine-exited', async () => {
    const engine = clientOf(resolve('tests/support/broken-engine.mjs'));
    expect(await ask(engine, 'hello')).toEqual({ ok: false, failure: { code: 'engine-exited' } });
    expect(await ask(engine, 'hello')).toEqual({ ok: false, failure: { code: 'engine-exited' } });
  });

  it('cannot start, because its module does not exist: engine-exited', async () => {
    const engine = clientOf(resolve('tests/support/no-such-engine.mjs'));
    expect(await ask(engine, 'hello')).toEqual({ ok: false, failure: { code: 'engine-exited' } });
  });
});

describe('a request that cannot be sent', () => {
  it('is rejected, leaves nothing armed behind, and the requests after it are answered by the same engine', async () => {
    const engine = clientOf();
    const { pid } = await answer(engine);
    // A BigInt cannot cross the channel between the processes.
    await expect(ask(engine, 1n as unknown as string)).rejects.toThrow(TypeError);
    expect((await answer(engine)).pid).toBe(pid);
    // A timer left behind by the rejected request would kill the engine now.
    await sleep(LIMIT_MS + 200);
    expect(isAlive(pid)).toBe(true);
    expect((await answer(engine)).pid).toBe(pid);
  });
});

describe('a request that its caller cancels', () => {
  const cancelled = new Error('The caller cancelled.');

  it('while it waits: it is dropped, and the engine answers the others in their order', async () => {
    const engine = clientOf();
    const cancel = new AbortController();
    const first = answer(engine, 'one');
    const dropped = ask(engine, 'exit', cancel.signal);
    const last = answer(engine, 'three');
    cancel.abort(cancelled);
    await expect(dropped).rejects.toBe(cancelled);
    // The dropped request would have ended the engine before the last one.
    expect(await last).toEqual({ pid: (await first).pid, alphatex: 'three' });
  });

  it('while the engine works on it: the engine is killed at once, and the next request gets a new one', async () => {
    const engine = clientOf(stubPath, 60_000);
    const { pid } = await answer(engine);
    const cancel = new AbortController();
    const hung = ask(engine, 'hang', cancel.signal);
    const next = answer(engine, 'after the hang');
    await sleep(200);
    cancel.abort(cancelled);
    await expect(hung).rejects.toBe(cancelled);
    expect(await isGoneSoon(pid)).toBe(true);
    expect(await next).toMatchObject({ alphatex: 'after the hang' });
    expect((await next).pid).not.toBe(pid);
  });

  it('in the moment its turn comes: it is dropped as well, at whatever step of the change it happens', async () => {
    for (let steps = 0; steps < 12; steps++) {
      const engine = clientOf();
      const [one, other] = [new AbortController(), new AbortController()];
      const requests = [ask(engine, 'hang', one.signal), ask(engine, 'hang', other.signal)].map((request) => expect(request, 'after ' + steps + ' steps').rejects.toBe(cancelled));
      one.abort(cancelled);
      for (let step = 0; step < steps; step++) await Promise.resolve();
      other.abort(cancelled);
      await Promise.all(requests);
    }
  });

  it('before it is made: it is refused, and it does not hold up the next one', async () => {
    const engine = clientOf();
    const { pid } = await answer(engine);
    await expect(ask(engine, 'exit', AbortSignal.abort(cancelled))).rejects.toBe(cancelled);
    expect((await answer(engine)).pid).toBe(pid);
  });

  it('after its answer: nothing happens to the engine', async () => {
    const engine = clientOf();
    const cancel = new AbortController();
    const [first, second] = [ask(engine, 'one', cancel.signal), ask(engine, 'two', cancel.signal)];
    expect([(await first).ok, (await second).ok]).toEqual([true, true]);
    const { pid } = await answer(engine);
    cancel.abort(cancelled);
    await sleep(50);
    expect((await answer(engine)).pid).toBe(pid);
  });
});

describe('ending the engine', () => {
  it('stop lets an idle engine leave, and a later request starts a new one', async () => {
    const engine = clientOf();
    const { pid } = await answer(engine);
    engine.stop();
    expect(await isGoneSoon(pid)).toBe(true);
    expect((await answer(engine)).pid).not.toBe(pid);
  });

  it('stop while the engine hangs in a request: the request ends as engine-exited and the engine is killed', async () => {
    const engine = clientOf(stubPath, 60_000);
    const { pid } = await answer(engine);
    const hung = ask(engine, 'hang');
    await sleep(200);
    engine.stop();
    expect(await hung).toEqual({ ok: false, failure: { code: 'engine-exited' } });
    expect(await isGoneSoon(pid)).toBe(true);
  });

  it('stop while requests wait: they end as engine-exited too, and no new engine starts for them', async () => {
    const engine = clientOf(stubPath, 60_000);
    const { pid } = await answer(engine);
    const requests = [ask(engine, 'hang'), ask(engine, 'two'), ask(engine, 'three')];
    await sleep(200);
    engine.stop();
    const exited = { ok: false, failure: { code: 'engine-exited' } };
    expect(await Promise.all(requests)).toEqual([exited, exited, exited]);
    expect(await isGoneSoon(pid)).toBe(true);
  });

  it('kill ends an engine that hangs at once, and a later request starts a new one', async () => {
    const engine = clientOf(stubPath, 60_000);
    const { pid } = await answer(engine);
    const hung = ask(engine, 'hang');
    await sleep(200);
    engine.kill();
    expect(await isGoneSoon(pid)).toBe(true);
    expect(await hung).toEqual({ ok: false, failure: { code: 'engine-exited' } });
    expect((await answer(engine)).pid).not.toBe(pid);
  });

  it('stop and kill do nothing when no engine runs', () => {
    const engine = clientOf();
    engine.stop();
    engine.kill();
    engine.kill();
  });
});
