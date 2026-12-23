/** What it takes to run one trial. A model of another vendor needs one more implementation of Runner. */
import type { Arm } from './plan.ts';
import type { Outcome } from './stream.ts';

export interface TrialRequest {
  readonly prompt: string;
  readonly model: string;
  readonly arm: Arm;
}

export interface Runner {
  run(request: TrialRequest): Promise<Outcome>;
}
