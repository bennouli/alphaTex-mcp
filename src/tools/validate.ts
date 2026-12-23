import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { EngineClient } from '../engine/client.js';
import { precheck } from '../precheck.js';
import { ValidationReportOutput } from '../shapes.js';
import { validateDescription } from '../texts.js';
import { closingOf } from './closing.js';
import { askEngine, toolError } from './engine-call.js';
import { reportText } from './report-text.js';

/** Registers alphatex_validate. A new tool gets its own module like this one and one call in server.ts. */
export function registerValidateTool(server: McpServer, engine: EngineClient): void {
  server.registerTool(
    'alphatex_validate',
    {
      description: validateDescription,
      inputSchema: z.object({ alphatex: z.string().describe('The alphaTex text of the score.') }),
      outputSchema: ValidationReportOutput,
      annotations: { readOnlyHint: true },
    },
    async ({ alphatex }, call) => {
      // The limits are checked here, on the raw text: a text over them can make alphaTab use up the engine's memory.
      const limits = precheck(alphatex);
      if (!limits.ok) return toolError(limits.failure);
      // An invalid score is a normal result: the same report as text and as structured content. Some clients show the model only one of the two.
      return askEngine(engine, call, { kind: 'validate', alphatex }, ({ report }) => ({
        content: [{ type: 'text' as const, text: reportText(report) }],
        structuredContent: { ...report, ...closingOf(report) },
      }));
    },
  );
}
