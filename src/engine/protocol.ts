/**
 * The messages between the server and the engine child process.
 * To add a request kind: add a member to EngineRequest and to EngineAnswer
 * with the same `kind`, then a case in the engine's `answer`.
 */
import type { ImageBudget, ReferenceQuery, RenderResult, RequestFailure, ValidationReport } from '../shapes.js';

export interface ValidateRequest {
  readonly kind: 'validate';
  readonly alphatex: string;
}

export interface ReferenceRequest {
  readonly kind: 'reference';
  readonly query: ReferenceQuery;
}

export interface RenderRequest {
  readonly kind: 'render';
  readonly alphatex: string;
  /** Track numbers from 1. */
  readonly tracks: readonly number[] | 'all';
  /** From 1. */
  readonly startBar: number;
  readonly barCount: number | 'to-end';
  /** What the result may hold. The server picks it by the client. */
  readonly budget: ImageBudget;
  /** A folder of extra font files, loaded beside the bundled fonts. */
  readonly fontDir: string | null;
}

export type EngineRequest = ValidateRequest | ReferenceRequest | RenderRequest;

export interface ValidateAnswer {
  readonly ok: true;
  readonly kind: 'validate';
  /** What the checker found. It is plain data, so it survives the way between the processes. */
  readonly report: ValidationReport;
}

export interface ReferenceAnswer {
  readonly ok: true;
  readonly kind: 'reference';
  /** The text for the query, ready to show. */
  readonly text: string;
}

export interface RenderAnswer {
  readonly ok: true;
  readonly kind: 'render';
  /** The images, or the report of a text that alphaTab could not parse. */
  readonly result: RenderResult;
}

/** What the engine made of a request it could answer. */
export type EngineAnswer = ValidateAnswer | ReferenceAnswer | RenderAnswer;

/** A request that the engine read and could not answer. It is no fault of the engine, which goes on serving. */
export interface EngineRefusal {
  readonly ok: false;
  readonly failure: RequestFailure;
}

export type EngineReply = EngineAnswer | EngineRefusal;

/** The answer to a given request. */
export type AnswerTo<Request extends EngineRequest> = Extract<EngineAnswer, { kind: Request['kind'] }>;
