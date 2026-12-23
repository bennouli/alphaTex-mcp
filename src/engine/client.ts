import { fork, type ChildProcess } from 'node:child_process';
import { ENGINE_HEAP_LIMIT_MB } from '../limits.js';
import type { EngineFailure, RequestFailure } from '../shapes.js';
import type { AnswerTo, EngineRefusal, EngineRequest } from './protocol.js';

/** After any of these events an engine cannot answer any more. */
const goneEvents = ['exit', 'disconnect', 'error'] as const;

export type EngineOutcome<Answer> =
  | { readonly ok: true; readonly reply: Answer }
  /** The engine gave no answer and was replaced, or it refused the request and goes on serving. */
  | { readonly ok: false; readonly failure: EngineFailure | RequestFailure };

/** How long one request of each kind may take, engine start included, before the engine is killed. */
export type TimeLimits = Readonly<Record<EngineRequest['kind'], number>>;

const exited = { ok: false, failure: { code: 'engine-exited' } } as const;

/** A request that waits for the engine. */
interface Waiting {
  /** Its turn has come. */
  readonly go: () => void;
  /** The engine is stopped before its turn. */
  readonly refuse: () => void;
}

/**
 * Owns the engine child process. Starts it on first use, runs one request at a time,
 * and replaces it when it exits, loses its channel, exceeds the time limit or works on a
 * request that is cancelled.
 */
export class EngineClient {
  private readonly childPath: string;
  private readonly timeLimitsMs: TimeLimits;
  private child: ChildProcess | undefined;
  private busy = false;
  private waiting: Waiting[] = [];

  /**
   * @param childPath The module the engine process runs. Tests pass a stub that hangs, exits or cannot start.
   */
  constructor(childPath: string, timeLimitsMs: TimeLimits) {
    this.childPath = childPath;
    this.timeLimitsMs = timeLimitsMs;
  }

  /**
   * Requests are answered one at a time, in the order they were made. A failed request does not hold up the next.
   * @param signal Cancels the request, which then rejects with the reason of the signal. A request that
   * waits is dropped. One that the engine works on ends with that engine, because alphaTab cannot be interrupted.
   */
  async request<Request extends EngineRequest>(request: Request, signal?: AbortSignal): Promise<EngineOutcome<AnswerTo<Request>>> {
    signal?.throwIfAborted();
    if (this.busy && !(await this.turn(signal))) return exited;
    this.busy = true;
    try {
      // Between its turn and the exchange nothing listens to the signal.
      signal?.throwIfAborted();
      return await this.exchange(request, signal);
    } finally {
      // The engine stays busy when it passes on, so that no request made now gets in between.
      const next = this.waiting.shift();
      if (next) next.go();
      else this.busy = false;
    }
  }

  /** Lets the engine leave: once its channel is closed, nothing keeps it running. Requests that run or wait end as engine-exited. A later request starts a new engine. */
  stop(): void {
    for (const { refuse } of this.waiting.splice(0)) refuse();
    this.child?.disconnect();
    this.child = undefined;
  }

  /** Waits for the requests that were made before. False when the engine is stopped first. */
  private turn(signal: AbortSignal | undefined): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const cancel = (): void => {
        this.waiting = this.waiting.filter((other) => other !== entry);
        reject(signal?.reason);
      };
      const leave = (turn: boolean): void => {
        signal?.removeEventListener('abort', cancel);
        resolve(turn);
      };
      const entry: Waiting = { go: () => leave(true), refuse: () => leave(false) };
      this.waiting.push(entry);
      signal?.addEventListener('abort', cancel);
    });
  }

  /** Ends the engine at once, also one that hangs in a request. That request ends as engine-exited. */
  kill(): void {
    this.child?.kill('SIGKILL');
    this.child = undefined;
  }

  private exchange<Request extends EngineRequest>(request: Request, signal: AbortSignal | undefined): Promise<EngineOutcome<AnswerTo<Request>>> {
    const child = (this.child ??= this.start());
    const limitMs = this.timeLimitsMs[request.kind];
    return new Promise((resolve, reject) => {
      // Sent before anything is armed. A request that cannot be sent throws here and rejects the
      // promise; a timer set earlier would stay behind and kill the engine under a later request.
      child.send(request);
      const disarm = (): void => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        child.off('message', onReply);
        for (const event of goneEvents) child.off(event, onGone);
      };
      const settle = (outcome: EngineOutcome<AnswerTo<Request>>): void => {
        disarm();
        resolve(outcome);
      };
      /** An engine that gave no answer may be hanging, so it is killed, not just forgotten. */
      const fail = (failure: EngineFailure): void => {
        this.discard(child);
        settle({ ok: false, failure });
      };
      const onReply = (reply: AnswerTo<Request> | EngineRefusal): void => settle(reply.ok ? { ok: true, reply } : { ok: false, failure: reply.failure });
      const onGone = (): void => fail(exited.failure);
      const cancel = (): void => {
        disarm();
        this.discard(child);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => fail({ code: 'timed-out', limitMs }), limitMs);
      signal?.addEventListener('abort', cancel);
      child.once('message', onReply);
      for (const event of goneEvents) child.once(event, onGone);
    });
  }

  private start(): ChildProcess {
    const child = fork(this.childPath, [], {
      execArgv: [`--max-old-space-size=${ENGINE_HEAP_LIMIT_MB}`],
      // The server's stdout is the MCP wire. Whatever the engine prints goes to stderr.
      stdio: ['ignore', 2, 2, 'ipc'],
    });
    // Also while no request is running: the next request must start a new engine, not write to a dead one.
    for (const event of goneEvents) child.on(event, () => this.forget(child));
    return child;
  }

  private discard(child: ChildProcess): void {
    this.forget(child);
    child.kill('SIGKILL');
  }

  private forget(child: ChildProcess): void {
    if (this.child === child) this.child = undefined;
  }
}
