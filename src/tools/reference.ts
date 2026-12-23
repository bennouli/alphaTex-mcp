import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { EngineClient, EngineOutcome } from '../engine/client.js';
import type { ReferenceAnswer, ReferenceRequest } from '../engine/protocol.js';
import { MAX_TOPICS, MAX_TOPIC_LENGTH } from '../limits.js';
import type { ReferenceQuery } from '../shapes.js';
import { referenceDescription } from '../texts.js';
import { askEngine, type Call } from './engine-call.js';
import { failureText } from './failure-text.js';

/** The control characters that JSON writes as a backslash and a letter, by that letter. */
const escapes: ReadonlyMap<string, string> = new Map([
  [String.fromCharCode(8), 'b'],
  [String.fromCharCode(9), 't'],
  [String.fromCharCode(10), 'n'],
  [String.fromCharCode(12), 'f'],
  [String.fromCharCode(13), 'r'],
]);

/**
 * A tag is written with a backslash, and in JSON "\ts" without a second backslash is a tab and an s.
 * A topic that starts with such a control character gets its backslash and letter back.
 */
function unescaped(word: string): string {
  const letter = escapes.get(word.charAt(0));
  return letter === undefined ? word : '\\' + letter + word.slice(1);
}

function tidy(word: string): string {
  return unescaped(word).trim();
}

export interface ReferenceArguments {
  readonly topics?: readonly string[] | undefined;
  readonly search?: string | undefined;
}

/** What the arguments ask for. An empty list and an empty search count as not given. */
export function referenceQuery(args: ReferenceArguments): ReferenceQuery {
  const [first, ...more] = (args.topics || []).map(tidy).filter((topic) => topic !== '');
  const search = tidy(args.search || '');
  if (first !== undefined) return { kind: 'topics', topics: [first, ...more], search: search === '' ? null : search };
  return search === '' ? { kind: 'overview' } : { kind: 'search', search };
}

/** What the reference needs of the engine. */
export interface ReferenceSource {
  request(request: ReferenceRequest, signal: AbortSignal): Promise<EngineOutcome<ReferenceAnswer>>;
}

/** The text for a query. A resource has no way to answer with a tool error, so an engine without an answer is an error here. */
export async function referenceText(engine: ReferenceSource, { mcpReq }: Call, query: ReferenceQuery): Promise<string> {
  const outcome = await engine.request({ kind: 'reference', query }, mcpReq.signal);
  if (!outcome.ok) throw new Error(failureText(outcome.failure, 'reference'));
  return outcome.reply.text;
}

const resources = [
  { which: 'basics', title: 'alphaTex basics', description: 'How to write a valid alphaTex score: structure, notes, durations, bars, rests, chords, three examples and the commonest mistakes.' },
  { which: 'full', title: 'alphaTex reference, complete', description: 'The complete reference: the basics, every guide and every tag and property of alphaTex in full. Over 100,000 characters.' },
] as const;

/** Registers alphatex_reference and the two resources that hold the same texts for a user to attach. */
export function registerReference(server: McpServer, engine: EngineClient): void {
  server.registerTool(
    'alphatex_reference',
    {
      description: referenceDescription,
      inputSchema: z.object({
        topics: z
          .array(z.string().max(MAX_TOPIC_LENGTH))
          .max(MAX_TOPICS)
          .optional()
          .describe('Topics to read in full: a tag with its backslash ("\\ts"), a property without ("tu"), or a guide ("durations").'),
        search: z.string().max(MAX_TOPIC_LENGTH).optional().describe('A word to look for in the names and descriptions of all topics.'),
      }),
      annotations: { readOnlyHint: true },
    },
    async (args, call) => askEngine(engine, call, { kind: 'reference', query: referenceQuery(args) }, ({ text }) => ({ content: [{ type: 'text' as const, text }] })),
  );
  for (const { which, title, description } of resources) {
    server.registerResource('reference-' + which, 'alphatex://reference/' + which, { title, description, mimeType: 'text/markdown' }, async (uri, call) => ({
      contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await referenceText(engine, call, { kind: 'resource', which }) }],
    }));
  }
}
