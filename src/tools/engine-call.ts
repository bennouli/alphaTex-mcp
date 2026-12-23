/** What every tool does with the engine: ask it, and turn a request without an answer into a tool error. */
import type { EngineClient } from '../engine/client.js';
import type { AnswerTo, EngineRequest } from '../engine/protocol.js';
import type { ToolFailure } from '../shapes.js';
import { failureText, type Task } from './failure-text.js';

/** A tool error says that nothing was done. It carries no structured content. */
export function toolError(failure: ToolFailure, task?: Task) {
  return { content: [{ type: 'text' as const, text: failureText(failure, task) }], isError: true };
}

/** What a tool call says about itself, as far as the engine needs it. The SDK sends no answer to a call that was cancelled. */
export interface Call {
  readonly mcpReq: { readonly signal: AbortSignal };
}

/**
 * Sends one request to the engine, and cancels it when the client cancels the call.
 * @param result Makes the result of the tool from the engine's answer.
 */
export async function askEngine<Request extends EngineRequest, Result>(engine: EngineClient, { mcpReq }: Call, request: Request, result: (reply: AnswerTo<Request>) => Result) {
  const outcome = await engine.request(request, mcpReq.signal);
  return outcome.ok ? result(outcome.reply) : toolError(outcome.failure, request.kind);
}
