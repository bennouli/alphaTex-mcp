/** How much one result of alphatex_render may hold, by the client that asks. */
import { CLIENT_INFO_META_KEY } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { DEFAULT_IMAGE_BUDGET, KNOWN_CLIENT_BUDGETS } from './limits.js';
import type { ImageBudget } from './shapes.js';

// A map, because a plain object also answers to names such as "constructor".
const known: ReadonlyMap<string, ImageBudget> = new Map(Object.entries(KNOWN_CLIENT_BUDGETS));

/**
 * @param clientName What the client calls itself. A client that is not known gets the budget that is safe everywhere.
 * @param overrides What the environment sets. It replaces the value for every client.
 */
export function budgetFor(clientName: string | undefined, overrides: Partial<ImageBudget>): ImageBudget {
  return { ...(known.get(clientName || '') || DEFAULT_IMAGE_BUDGET), ...overrides };
}

/** What a request of the 2026-07-28 protocol carries: what the client says about itself, under the key of the SDK. */
const Envelope = z.object({ [CLIENT_INFO_META_KEY]: z.object({ name: z.string() }) });

/**
 * The name the client gives itself. From the 2026-07-28 protocol on every request carries it;
 * before that the client gave it once, in the handshake.
 * @param envelope What this request carries, as the SDK hands it on.
 * @param handshake What the client said when it connected.
 */
export function clientNameOf(envelope: unknown, handshake: { readonly name: string } | undefined): string | undefined {
  const carried = Envelope.safeParse(envelope);
  return carried.success ? carried.data[CLIENT_INFO_META_KEY].name : handshake?.name;
}
