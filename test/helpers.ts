import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { loadResume } from '../src/data.js';
import { buildServer } from '../src/server.js';
import fixtureJson from './fixtures/resume.json' with { type: 'json' };

/** Tests use this copy, so editing the real resume.json never breaks them. */
export const fixtureResume = loadResume(fixtureJson);
const createFixtureServer = () => buildServer(fixtureResume, JSON.stringify(fixtureJson));

/** 'legacy' = the 2025 handshake most clients use today; 'auto' = negotiates 2026-07-28. */
export type Era = 'legacy' | 'auto';

export type Session = Awaited<ReturnType<typeof connect>>;

/**
 * Connects a real SDK client to the server in-process: requests go straight to a fetch
 * handler, so there's no port or socket. Pass `serve` to route through something else
 * (the Worker's default export, for instance).
 */
export async function connect(
  era: Era = 'legacy',
  serve?: (request: Request) => Promise<Response>,
) {
  const handler = serve ? undefined : createMcpHandler(createFixtureServer);
  const fetchViaHandler = serve ?? ((request: Request) => handler!.fetch(request));

  const transport = new StreamableHTTPClientTransport(new URL('http://resume.test/mcp'), {
    fetch: (url, init) => fetchViaHandler(new Request(url, init)),
  });
  const client = new Client(
    { name: 'resume-mcp-tests', version: '1.0.0' },
    era === 'auto' ? { versionNegotiation: { mode: 'auto' } } : {},
  );
  await client.connect(transport);

  return {
    client,
    async close() {
      await client.close();
      await handler?.close();
    },
  };
}

/** Bad input may come back as a protocol error or as a tool result with isError; accept either. */
export async function expectRejected(call: Promise<{ isError?: boolean }>): Promise<void> {
  let result: { isError?: boolean };
  try {
    result = await call;
  } catch {
    return;
  }
  if (!result.isError) throw new Error('Expected the call to be rejected, but it succeeded');
}

export function textOf(result: { content?: unknown }): string {
  const blocks = Array.isArray(result.content) ? result.content : [];
  return blocks
    .map((block: { type?: string; text?: string }) => (block.type === 'text' ? block.text : ''))
    .join('\n');
}
