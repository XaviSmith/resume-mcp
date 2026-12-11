// Cloudflare Workers entry point: Streamable HTTP at /mcp, stateless, no secrets.
// See docs/adr/0002-sdk-web-standard-handler.md for why this uses the SDK's handler directly.
import { createMcpHandler } from '@modelcontextprotocol/server';
import { resume } from './data.js';
import { createServer } from './server.js';
import { VERSION } from './version.js';

const MCP_PATH = '/mcp';

// The handler builds a new server per request, so sharing it across requests is safe.
const mcp = createMcpHandler(createServer, {
  // Tool and prompt arguments are short; nothing legitimate comes close to this.
  maxRequestBodySize: 256 * 1024,
});

// The résumé is public and needs no credentials, so any browser-based client may call it.
// "*" for headers keeps working when the protocol adds new MCP-* request headers.
const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': '*',
  'Access-Control-Max-Age': '86400',
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS_HEADERS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === MCP_PATH) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      return withCors(await mcp.fetch(request));
    }

    if (url.pathname === '/' && request.method === 'GET') {
      const endpoint = `${url.origin}${MCP_PATH}`;
      return Response.json(
        {
          name: 'resume-mcp',
          version: VERSION,
          description: `An MCP server for questions about ${resume.basics.name}'s résumé.`,
          mcp: endpoint,
          connect: `claude mcp add --transport http resume ${endpoint}`,
        },
        { headers: CORS_HEADERS },
      );
    }

    return new Response('Not found', { status: 404, headers: CORS_HEADERS });
  },
};
