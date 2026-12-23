/** Reads what headless Claude Code prints (--output-format stream-json) and decides what became of the trial. Pure. */
import { z } from 'zod';

export interface Usage {
  readonly turns: number;
  readonly seconds: number;
  /** As the client reports it, at list prices. */
  readonly costUsd: number;
  readonly tokens: { readonly input: number; readonly cacheWrite: number; readonly cacheRead: number; readonly output: number };
}

/** One call of a tool of the server. */
export interface ToolCall {
  readonly tool: string;
  readonly failed: boolean;
  /** What alphatex_validate said about the score it was given. */
  readonly valid?: boolean;
}

/** What the session was given. */
export interface Session {
  readonly client: string;
  readonly tools: readonly string[];
  readonly servers: readonly string[];
  readonly plugins: readonly string[];
  readonly skills: readonly string[];
}

export interface Answer {
  readonly kind: 'answer';
  /** max-turns: the model never came to a final answer. That counts, and there is no text. */
  readonly ended: 'completed' | 'max-turns';
  readonly text: string | null;
  readonly calls: readonly ToolCall[];
  readonly usage: Usage;
  readonly session: Session;
}

/** Why a trial says nothing about the model. It is run again later. */
export type OutsideReason = 'usage-limit' | 'sign-in' | 'timed-out' | 'no-result' | 'wrong-tools' | 'tool-denied' | 'wrong-model' | 'client-error';

export interface Outside {
  readonly kind: 'outside';
  readonly reason: OutsideReason;
  readonly detail: string;
}

export type Outcome = Answer | Outside;

const Init = z.object({
  type: z.literal('system'),
  subtype: z.literal('init'),
  claude_code_version: z.string(),
  tools: z.array(z.string()),
  mcp_servers: z.array(z.object({ name: z.string(), status: z.string() })),
  plugins: z.array(z.object({ name: z.string(), path: z.string().optional() })).default([]),
  skills: z.array(z.string()).default([]),
});

const ToolUse = z.object({ type: z.literal('tool_use'), id: z.string(), name: z.string() });
const ToolResult = z.object({ type: z.literal('tool_result'), tool_use_id: z.string(), is_error: z.boolean().default(false), content: z.unknown() });

const count = z.number().default(0);
const Result = z.object({
  type: z.literal('result'),
  subtype: z.string(),
  is_error: z.boolean().default(false),
  api_error_status: z.number().nullish(),
  result: z.string().optional(),
  num_turns: count,
  duration_ms: count,
  total_cost_usd: count,
  usage: z.object({ input_tokens: count, cache_creation_input_tokens: count, cache_read_input_tokens: count, output_tokens: count }).prefault({}),
  permission_denials: z.array(z.object({ tool_name: z.string() })).default([]),
});
type Result = z.infer<typeof Result>;

const StreamEvent = z.union([
  Init,
  Result,
  z.object({ type: z.literal('assistant'), message: z.object({ model: z.string(), content: z.array(z.unknown()) }) }),
  z.object({ type: z.literal('user'), message: z.object({ content: z.union([z.string(), z.array(z.unknown())]) }) }),
  z.object({ type: z.literal('rate_limit_event'), rate_limit_info: z.object({ status: z.string() }) }),
]);
type StreamEvent = z.infer<typeof StreamEvent>;

function eventOf(line: string): StreamEvent[] {
  try {
    const event = StreamEvent.safeParse(JSON.parse(line));
    // The client prints more kinds of event than are needed here.
    return event.success ? [event.data] : [];
  } catch {
    return [];
  }
}

function ofType<Type extends StreamEvent['type']>(events: readonly StreamEvent[], type: Type) {
  return events.filter((event): event is Extract<StreamEvent, { type: Type }> => event.type === type);
}

/** The name without the prefix that Claude Code gives the tools of an MCP server. */
function bareName(tool: string): string {
  return tool.replace(/^mcp__.+?__/, '');
}

/** What a validation report says. It reaches the model as JSON or as our own text. */
function verdictOf(content: unknown): boolean | undefined {
  const said = /\\?"valid\\?":\s*(true|false)/.exec(JSON.stringify(content));
  return said ? said[1] === 'true' : undefined;
}

function callsOf(events: readonly StreamEvent[]): ToolCall[] {
  const blocks = [...ofType(events, 'assistant'), ...ofType(events, 'user')].flatMap(({ message }) => message.content as unknown[] | string);
  const uses = blocks.flatMap((block) => ToolUse.safeParse(block).data || []);
  const results = new Map(blocks.flatMap((block) => ToolResult.safeParse(block).data || []).map((result) => [result.tool_use_id, result]));
  return uses.map(({ id, name }) => {
    const result = results.get(id);
    const tool = bareName(name);
    const valid = tool === 'alphatex_validate' ? verdictOf(result?.content) : undefined;
    return { tool, failed: !result || result.is_error, ...(valid !== undefined && { valid }) };
  });
}

/** A limit of the plan or of the API. The client prints a rate_limit_event in every session, so the event alone says nothing. */
function hitLimit(result: Result | undefined, events: readonly StreamEvent[]): boolean {
  if (result && !result.is_error) return false;
  const refused = ofType(events, 'rate_limit_event').some(({ rate_limit_info: { status } }) => status === 'rejected');
  return refused || result?.api_error_status === 429 || /\b(hit|reached) your\b.*\blimit\b|usage limit reached/i.test(result?.result || '');
}

function sessionOf({ claude_code_version: client, tools, mcp_servers, plugins, skills }: z.infer<typeof Init>): Session {
  return {
    client,
    tools: tools.map(bareName).sort(),
    servers: mcp_servers.map(({ name, status }) => name + ' (' + status + ')'),
    // The parts that Claude Code brings along itself are listed as plugins too.
    plugins: plugins.filter(({ path }) => path !== 'builtin').map(({ name }) => name),
    skills,
  };
}

function usageOf({ num_turns, duration_ms, total_cost_usd, usage }: Result): Usage {
  return {
    turns: num_turns,
    seconds: duration_ms / 1000,
    costUsd: total_cost_usd,
    tokens: {
      input: usage.input_tokens,
      cacheWrite: usage.cache_creation_input_tokens,
      cacheRead: usage.cache_read_input_tokens,
      output: usage.output_tokens,
    },
  };
}

export interface Printed {
  readonly lines: readonly string[];
  readonly stderr: string;
  /** Whether the runner had to end the client. */
  readonly timedOut: boolean;
}

export interface Expected {
  readonly model: string;
  readonly tools: readonly string[];
}

/** Everything that is known about a session once the client has ended. */
interface Seen {
  readonly timedOut: boolean;
  readonly events: readonly StreamEvent[];
  readonly session: Session | undefined;
  readonly result: Result | undefined;
  readonly expected: Expected;
  /** The last words of the client. */
  readonly said: string;
}

function wrongTools({ session, expected }: Seen): string | null {
  const [offered, wanted] = [session?.tools || [], [...expected.tools].sort()].map((tools) => tools.join(', ')) as [string, string];
  return offered === wanted ? null : 'offered: ' + offered + '; servers: ' + (session?.servers || []).join(', ');
}

function clientError({ result, said }: Seen): string | null {
  const fine = result?.subtype === 'error_max_turns' || (result?.subtype === 'success' && !result.is_error);
  return fine ? null : result?.subtype + ': ' + said;
}

function wrongModel({ events, expected }: Seen): string | null {
  const other = ofType(events, 'assistant').find(({ message }) => message.model !== expected.model);
  return other ? other.message.model : null;
}

/** The reasons why a trial does not count, each with a check that answers what is wrong, or null. The first that holds is the root of the later ones. */
const checks: readonly (readonly [OutsideReason, (seen: Seen) => string | null])[] = [
  ['usage-limit', ({ result, events, said }) => (hitLimit(result, events) ? said : null)],
  ['sign-in', ({ result, said }) => ([401, 403].includes(result?.api_error_status || 0) ? said : null)],
  ['timed-out', ({ timedOut, said }) => (timedOut ? said : null)],
  ['no-result', ({ session, result, said }) => (session && result ? null : said)],
  ['wrong-tools', wrongTools],
  ['tool-denied', ({ result }) => result?.permission_denials[0]?.tool_name || null],
  ['client-error', clientError],
  ['wrong-model', wrongModel],
];

function outsideOf(seen: Seen): Outside | null {
  for (const [reason, check] of checks) {
    const detail = check(seen);
    if (detail !== null) return { kind: 'outside', reason, detail: detail.slice(0, 500) };
  }
  return null;
}

function answerOf(events: readonly StreamEvent[], session: Session, result: Result): Answer {
  const completed = result.subtype === 'success';
  return {
    kind: 'answer',
    ended: completed ? 'completed' : 'max-turns',
    text: completed ? result.result || '' : null,
    calls: callsOf(events),
    usage: usageOf(result),
    session,
  };
}

/** What became of a trial, from everything the client printed. */
export function outcomeOf({ lines, stderr, timedOut }: Printed, expected: Expected): Outcome {
  const events = lines.flatMap(eventOf);
  const session = ofType(events, 'system').map(sessionOf)[0];
  const result = ofType(events, 'result').at(-1);
  const seen = { timedOut, events, session, result, expected, said: result?.result || stderr };
  // Without a session or a result there is always a reason.
  return outsideOf(seen) || answerOf(events, session as Session, result as Result);
}
