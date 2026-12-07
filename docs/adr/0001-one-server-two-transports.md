# 1. One read-only server, two ways to connect

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

People should be able to try the server in seconds from a hosted URL, or run it locally with no network dependency. It must cost nothing to run and hold no secrets.

## Decision

- One server definition in `src/server.ts` (tools, prompt, resource), built with the official MCP TypeScript SDK.
- Two entry points:
  - `src/stdio.ts`, published to npm, for local use.
  - `src/worker.ts`, deployed to Cloudflare Workers, serving Streamable HTTP.
- The server is stateless and read-only. Every answer comes from `resume.json` loaded in memory.
- `resume.json` follows the JSON Resume schema and is validated in CI. It's the single source of truth for the résumé.

## Consequences

- No database, no secrets, and nothing to keep alive. Each request is an in-memory lookup, well within the Workers free plan's limit of 10 ms of CPU per request.
- Both transports share every tool, so one test suite covers both.
- Tests start the server in-process, connect an MCP client, call every tool and compare snapshots. They make no model calls.
- The MCP Registry listing points at the npm package and the Worker URL. The registry is in preview and may reset, so the publish workflow can re-list the server at any time.

## Alternatives considered

- **Hosted only:** easier to try, but no offline or self-hosted option.
- **A general résumé API plus a separate MCP adapter:** more moving parts, with no extra value for this use.

## Revisit if

The server needs per-user features, such as tracking who asked what, which would need state and a privacy policy.

## Sources

- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits)
- [MCP Registry quickstart](https://modelcontextprotocol.io/registry/quickstart)
- [JSON Resume schema](https://jsonresume.org/schema)
