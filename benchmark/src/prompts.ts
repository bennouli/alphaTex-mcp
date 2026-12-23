/** The tasks of the benchmark, as prompts.json holds them. */
import { z } from 'zod';

/** How many tasks of each group the design asks for. */
export const spread = { guitar: 8, bass: 3, drums: 5, pitched: 6, several: 5, lyrics: 3 } as const;
type Group = keyof typeof spread;

export const Prompt = z.strictObject({
  id: z.string().regex(/^[a-z]+-\d\d$/),
  group: z.enum(Object.keys(spread) as [Group, ...Group[]]),
  /** What the person asks for. The model sees this text and nothing else of the entry. */
  prompt: z.string().min(1),
  /** Exactly this many tracks. */
  tracks: z.int().min(1),
  /** At least this many bars. A pickup bar does not count. */
  bars: z.int().min(4).max(16),
  /** These must appear in this order. */
  timeSignatures: z.array(z.string().regex(/^\d+\/\d+$/)).min(1),
  pickupAllowed: z.boolean(),
  freeTimeAllowed: z.boolean(),
});
export type Prompt = z.infer<typeof Prompt>;

export const Prompts = z.array(Prompt).refine((all) => new Set(all.map(({ id }) => id)).size === all.length, 'Two prompts share an id.');
