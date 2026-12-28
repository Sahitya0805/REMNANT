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

/** Swiggy allows each person only so many requests at a time, and turned this one away before doing anything with it. */
export class SwiggyBusyError extends Error {
  /** How long Swiggy asked to be left alone, if it said. */
  readonly seconds?: number;
  constructor(seconds?: number) {
    super('Swiggy is limiting requests');
    this.seconds = seconds;
  }
}

/** Asking twice for these could order or book twice, so they get one try whatever the answer. */
const ONE_TRY = new Set(['place_food_order', 'checkout', 'confirm_order', 'book_table']);
/** How long one visit to a Swiggy server may spend waiting for the limit to pass. */
const PATIENCE_S = 20;
const BREAKS_S = [2, 5, 10];

/** Fetches like usual, with fewer requests against Swiggy's limit and a clear error when it is reached. */
const politeFetch = async (url: string | URL, init?: RequestInit): Promise<Response> => {
  // This stream is for messages the server starts itself. Swiggy sends none, and a server may refuse it.
  if ((init?.method ?? 'GET') === 'GET') return new Response(null, { status: 405 });
  const response = await fetch(url, init);
  if (response.status !== 429) return response;
  await response.body?.cancel();
  throw new SwiggyBusyError(Number(response.headers.get('retry-after')) || undefined);
};

/** The limit can also arrive as an ordinary error with words in it. */
const isLimit = (error: unknown) => {
  const { message, detail } = error as { message?: string; detail?: string };
  return /too many requests|rate.?limit/i.test(`${message} ${detail ?? ''}`);
};

export type ToolCall = (name: string, args: Record<string, unknown>, timeout?: number) => Promise<Record<string, any>>;

interface ToolResult {
  isError?: boolean;
  structuredContent?: Record<string, any>;
  content?: { type: string; text?: string }[];
}

export const isAuthError = (error: unknown) => {
  const { code, message, detail } = error as { code?: unknown; message?: string; detail?: string };
  // Swiggy also says it in words, inside an answer that otherwise looks fine.
  if (/\b(unauthori[sz]ed|unauthenticated|invalid_token|session (has |is )?(expired|invalid|revoked))\b/i.test(detail ?? '')) return true;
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
  patience = PATIENCE_S,
): Promise<T> {
  let waited = 0;
  /** Waits out Swiggy's limit, as long as it is short. */
  const patiently = async <R>(work: () => Promise<R>): Promise<R> => {
    for (let tries = 0; ; tries++) {
      try {
        return await work();
      } catch (error) {
        const busy = error instanceof SwiggyBusyError ? error : isLimit(error) ? new SwiggyBusyError() : undefined;
        const seconds = busy && (busy.seconds ?? BREAKS_S[tries]);
        if (seconds === undefined || waited + seconds > patience) throw busy ?? error;
        waited += seconds;
        await new Promise(resolve => { setTimeout(resolve, seconds * 1000); });
      }
    }
  };
  const connect = async () => {
    const client = new Client({ name: 'remnant', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${process.env.SWIGGY_MCP_BASE ?? SWIGGY_BASE}/${server}`), {
      fetch: politeFetch,
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }), { timeout: 15_000 });
    return client;
  };
  let client: Client | undefined;
  try {
    const connected = client = await patiently(connect);
    return await run(async (name, args, timeout = 15_000) => {
      const started = Date.now();
      try {
        const ask = async () => readResult(name, await connected.callTool({ name, arguments: args }, undefined, { timeout }) as ToolResult);
        return await (ONE_TRY.has(name) ? ask() : patiently(ask));
      } finally {
        calls?.push({ server, tool: name, ms: Date.now() - started });
      }
    });
  } catch (error) {
    throw isAuthError(error) ? new SwiggyAuthError('Swiggy session expired') : error;
  } finally {
    await client?.close().catch(() => undefined);
  }
}
