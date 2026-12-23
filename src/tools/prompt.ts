import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { writeScoreText } from '../texts.js';

/** Registers write_score, for a user who starts a score from the prompt menu of the client. */
export function registerPrompt(server: McpServer): void {
  server.registerPrompt(
    'write_score',
    {
      title: 'Write a score',
      description: 'Write an alphaTex score, check it until it is valid, and draw it.',
      argsSchema: z.object({ request: z.string().describe('What to write: the instruments, the length, the style, the key and the time signature.') }),
    },
    ({ request }) => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text: writeScoreText(request) } }] }),
  );
}
