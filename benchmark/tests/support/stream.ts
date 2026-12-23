/** Lines as headless Claude Code 2.1.357 prints them, cut down to the fields that matter. */

const model = 'claude-haiku-5-5';
const usage = { input_tokens: 8, cache_creation_input_tokens: 100, cache_read_input_tokens: 200, output_tokens: 300 };

export const init = (tools: readonly string[] = []) => ({
  type: 'system',
  subtype: 'init',
  claude_code_version: '2.1.357',
  tools,
  mcp_servers: tools.length > 0 ? [{ name: 'alphatex', status: 'connected' }] : [],
  plugins: [{ name: 'own-part', path: 'builtin' }],
  skills: [],
});
export const says = (text: string, by = model) => ({ type: 'assistant', message: { model: by, content: [{ type: 'text', text }] } });
export const uses = (id: string, name: string) => ({ type: 'assistant', message: { model, content: [{ type: 'tool_use', id, name, input: {} }] } });
export const returns = (id: string, content: unknown, is_error?: boolean) => ({
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: id, content, ...(is_error !== undefined && { is_error }) }] },
});
export const limits = (status: string) => ({ type: 'rate_limit_event', rate_limit_info: { status, rateLimitType: 'seven_day' } });
export const result = (change: object = {}) => ({
  type: 'result',
  subtype: 'success',
  is_error: false,
  api_error_status: null,
  result: 'Done.',
  num_turns: 3,
  duration_ms: 12_500,
  total_cost_usd: 0.01,
  usage,
  permission_denials: [],
  ...change,
});
