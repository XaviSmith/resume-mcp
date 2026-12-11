# 2. Serve the Worker with the MCP SDK's own `createMcpHandler`

- Status: accepted
- Date: 2026-12-08

## Context

The MCP 2026-07-28 spec made the protocol stateless, and the TypeScript SDK v2 split into
`@modelcontextprotocol/server` and `@modelcontextprotocol/client`. There are now two ways to
serve an SDK v2 server from a Cloudflare Worker:

1. Cloudflare's `createMcpHandler` from `agents/mcp/server` (the Agents SDK), which its
   guide recommends. It adds routing, CORS and origin checks, and needs an exact SDK version
   pinned to match the installed `agents` release.
2. The SDK's own `createMcpHandler` from `@modelcontextprotocol/server`, a web-standard
   `fetch` handler that runs on Workers, Deno, Bun and in tests without changes. It serves
   2026-07-28 clients and, by default, 2025-era clients statelessly. It does no routing,
   CORS or Host/Origin checks.

This server is public, read-only and holds no secrets or credentials.

## Decision

Use the SDK's own handler (option 2), with a small wrapper in `src/worker.ts` for `/` and
`/mcp` routing and permissive CORS.

## Consequences

- One runtime dependency less, and no exact-version coupling between `agents` and the SDK,
  so Dependabot can update the SDK on its own.
- Tests drive the same handler the Worker uses, in plain Node, through a real SDK client.
- No Host or Origin validation. DNS rebinding attacks target servers on private networks;
  this one is already public and returns only public data. Revisit if the server ever gains
  auth or private data. At that point the Agents SDK's handler, or the SDK's
  `hostHeaderValidationResponse` and `originValidationResponse`, become worth it.
