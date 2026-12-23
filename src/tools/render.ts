import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { budgetFor, clientNameOf } from '../budget.js';
import type { EngineClient } from '../engine/client.js';
import { precheck } from '../precheck.js';
import type { Settings } from '../settings.js';
import type { PngImage } from '../shapes.js';
import { renderDescription } from '../texts.js';
import { askEngine, toolError } from './engine-call.js';
import { notParsedText, renderText } from './render-text.js';

/** A whole number from 1, as bars and tracks are counted. */
const FromOne = z.number().int().min(1);

const Arguments = z.object({
  alphatex: z.string().describe('The alphaTex text of the score.'),
  tracks: z
    .array(FromOne)
    .refine((tracks) => new Set(tracks).size === tracks.length, 'A track may be named only once.')
    .optional()
    .describe('The tracks to draw, as numbers from 1 in the order of the score, each once. Default: all tracks.'),
  startBar: FromOne.optional().describe('The first bar to draw, counted from 1. Default: 1.'),
  barCount: FromOne.optional().describe('How many bars to draw. Default: all bars to the end.'),
});

function text(words: string) {
  return { type: 'text' as const, text: words };
}

function image({ base64 }: PngImage) {
  return { type: 'image' as const, mimeType: 'image/png', data: base64 };
}

/**
 * Registers alphatex_render.
 * @param settings What the environment sets: it replaces the image budget of every client and may name a folder of fonts.
 */
export function registerRenderTool(server: McpServer, engine: EngineClient, settings: Settings): void {
  server.registerTool('alphatex_render', { description: renderDescription, inputSchema: Arguments, annotations: { readOnlyHint: true } }, async (args, call) => {
    const limits = precheck(args.alphatex);
    if (!limits.ok) return toolError(limits.failure);
    // The name is read for every call: only the older protocol has a handshake that gives it once.
    const budget = budgetFor(clientNameOf(call.mcpReq.envelope, server.server.getClientVersion()), settings.budget);
    // An empty list of tracks counts as not given, as an empty list of topics does for alphatex_reference.
    const tracks = args.tracks?.length ? args.tracks : ('all' as const);
    const request = { kind: 'render' as const, alphatex: args.alphatex, tracks, startBar: args.startBar || 1, barCount: args.barCount || ('to-end' as const), budget, fontDir: settings.fontDir };
    return askEngine(engine, call, request, ({ result }) => {
      // Without a score there is no image, and the caller has to know that nothing was drawn.
      if (result.kind === 'not-parsed') return { content: [text(notParsedText(result.report))], isError: true };
      return { content: [text(renderText(result)), ...result.images.map(image)] };
    });
  });
}
