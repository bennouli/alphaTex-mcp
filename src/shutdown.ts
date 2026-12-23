import { constants } from 'node:os';
import type { EngineClient } from './engine/client.js';

/** The signals that ask a process to end. */
const signals = ['SIGTERM', 'SIGINT', 'SIGHUP'] as const;

/**
 * On a termination signal the server kills its engine and leaves, both in the same turn of the
 * event loop. An engine that hangs in alphaTab never notices that its server is gone, so without
 * this it would run on alone.
 */
export function killEngineOnSignal(engine: Pick<EngineClient, 'kill'>): void {
  for (const signal of signals) {
    process.once(signal, () => {
      engine.kill();
      // The exit code a shell gives a process that a signal ended.
      process.exit(128 + constants.signals[signal]);
    });
  }
}
