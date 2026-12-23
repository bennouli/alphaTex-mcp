/**
 * The engine: the only process that loads alphaTab. The server forks it and
 * talks to it over IPC, because some inputs make alphaTab abort its process.
 */
import { check } from './check/check.js';
import type { EngineReply, EngineRequest } from './protocol.js';
import { referenceText } from './reference/answer.js';
import { render } from './render/render.js';

/** Drawing waits for its WebAssembly module on the first request, so every answer is a promise. */
async function answer(request: EngineRequest): Promise<EngineReply> {
  switch (request.kind) {
    case 'validate':
      return { ok: true, kind: 'validate', report: check(request.alphatex) };
    case 'reference':
      return { ok: true, kind: 'reference', text: referenceText(request.query) };
    case 'render':
      return render(request);
  }
}

process.on('message', async (request: EngineRequest) => {
  const reply = await answer(request);
  // Messages only arrive over the IPC channel, so `send` exists whenever this runs.
  process.send?.(reply);
});
