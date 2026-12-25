import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { ToolCallRecord } from '../../src/types/relive.js';
import { SWIGGY_BASE } from './oauth.js';

export class SwiggyAuthError extends Error {}

/** Swiggy answered, and said no. `detail` is its own explanation, for the user and never for logs. */
export class SwiggyToolError extends Error {
  readonly detail?: string;
  constructor(message: string, detail?: string) {
    super(message);
    this.detail = detail;
  }
}

export type ToolCall = (name: string, args: Record<string, unknown>, timeout?: number) => Promise<Record<string, any>>;

interface ToolResult {
  isError?: boolean;
  structuredContent?: Record<string, any>;
  content?: { type: string; text?: string }[];
}

export const isAuthError = (error: unknown) => {
  const { code, message } = error as { code?: unknown; message?: string };
  return code === 401 || code === 419 || code === -32001 && !/timed out/i.test(message ?? '') || /\b401\b|invalid_token/.test(message ?? '');
};

function parseEnvelope(result: ToolResult): Record<string, any> | null {
  try {
    const parsed = JSON.parse(result.content?.[0]?.text ?? '');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function errorDetail(result: ToolResult): string | undefined {
  const envelope = parseEnvelope(result);
  const text = envelope ? envelope.error?.message ?? envelope.message : result.content?.[0]?.text;
  return typeof text === 'string' && text.trim() ? text.trim().slice(0, 300) : undefined;
}

/** Reads structuredContent, falling back to the JSON envelope in the first content block. */
export function readResult(name: string, result: ToolResult): Record<string, any> {
  if (result.isError) throw new SwiggyToolError(`${name} returned an error`, errorDetail(result));
  let payload: Record<string, any> | null | undefined = result.structuredContent;
  if (!payload || Object.keys(payload).length === 0) payload = parseEnvelope(result);
  if (!payload) throw new Error(`${name} returned no readable data`);
  if (payload.success === false) throw new SwiggyToolError(`${name} was not successful`, payload.error?.message);
  return payload.data ?? payload;
}

/** Runs tool calls on one Swiggy server. Pass `calls` to record which tools were used and how long they took. */
export async function withServer<T>(
  server: ToolCallRecord['server'],
  token: string,
  run: (call: ToolCall) => Promise<T>,
  calls?: ToolCallRecord[],
): Promise<T> {
  const client = new Client({ name: 'remnant', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${process.env.SWIGGY_MCP_BASE ?? SWIGGY_BASE}/${server}`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  try {
    await client.connect(transport, { timeout: 15_000 });
    return await run(async (name, args, timeout = 15_000) => {
      const started = Date.now();
      try {
        const result = await client.callTool({ name, arguments: args }, undefined, { timeout });
        return readResult(name, result as ToolResult);
      } finally {
        calls?.push({ server, tool: name, ms: Date.now() - started });
      }
    });
  } catch (error) {
    throw isAuthError(error) ? new SwiggyAuthError('Swiggy session expired') : error;
  } finally {
    await client.close().catch(() => undefined);
  }
}
