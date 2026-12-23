/** What is measured: the arms, the models, the text every trial gets, and the order of the trials. */

export const arms = ['baseline', 'server'] as const;
/** baseline: no tools. server: the same request with the tools of the MCP server. */
export type Arm = (typeof arms)[number];

export const defaultModels = ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'] as const;

/** The same in every arm. It names the notation and where the score has to stand, and teaches nothing. */
export const SYSTEM_PROMPT =
  'End your answer with the complete final score in alphaTex, the text notation of alphaTab, in one fenced code block.';

export const MAX_TURNS = 12;

/** The tools of the server, without the prefix a client adds. */
export const serverTools = ['alphatex_reference', 'alphatex_render', 'alphatex_validate'] as const;

/** The tools a session of an arm must offer: exactly these. */
export function toolsOf(arm: Arm): readonly string[] {
  return arm === 'server' ? serverTools : [];
}

/** One cell of the plan. Trials count from 1. */
export interface TrialKey {
  readonly prompt: string;
  readonly model: string;
  readonly arm: Arm;
  readonly trial: number;
}

export interface Plan {
  readonly prompts: readonly string[];
  readonly models: readonly string[];
  readonly arms: readonly Arm[];
  readonly trials: number;
}

/**
 * Every trial of a plan. The two arms of a prompt stand next to each other and a second round starts
 * only after the first, so a run that a usage limit cuts short still holds whole pairs.
 */
export function trialsOf({ prompts, models, arms: chosen, trials }: Plan): TrialKey[] {
  const rounds = Array.from({ length: trials }, (_, index) => index + 1);
  return rounds.flatMap((trial) => prompts.flatMap((prompt) => models.flatMap((model) => chosen.map((arm) => ({ prompt, model, arm, trial })))));
}
