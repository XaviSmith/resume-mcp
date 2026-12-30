# resume-mcp

An MCP server that answers questions about one person's résumé from `resume.json`. One
server definition, two ways to run it: an npm package over stdio, and a stateless Cloudflare
Worker over Streamable HTTP.

## Commands

- `pnpm check`: everything CI runs (schema check, format, typecheck, build, tests, Worker bundle). Run it before you say you're done.
- `pnpm test`: builds `dist/` first, because one test runs the real npm entry point.
- `pnpm exec vitest run -u`: update snapshots, only after reading the diff.
- `pnpm dev`: the Worker locally at http://localhost:8787/mcp.
- `pnpm inspect`: the stdio server in MCP Inspector.

## How it fits together

- `src/server.ts` `buildServer()` defines every tool, the prompt and the resource. Both entry
  points call it through `createServer()`; never register anything in `stdio.ts` or `worker.ts`.
- `src/resume.ts` holds the lookups as pure functions; keep MCP types out of it.
- `src/data.ts` parses `resume.json` with Zod at startup and refuses to start if
  `src/private.ts` finds a phone number, or a street address or postal code field, or if
  `src/skill-refs.ts` finds a role or project naming a skill that isn't in the skills list.
  `pnpm validate:resume` runs both checks without a build; keep those two files import-free.
- Tests run against `test/fixtures/resume.json`, so editing `resume.json` never breaks them.
- `src/worker.ts` adds routing (`/`, `/mcp`) and CORS around the SDK's `createMcpHandler`.
  See `docs/adr/0002-sdk-web-standard-handler.md`.

## Rules

- MCP TypeScript SDK **v2** (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`).
  Most examples online are v1 (`@modelcontextprotocol/sdk`, `server.tool(...)`,
  `StdioServerTransport`); don't copy them. Check https://ts.sdk.modelcontextprotocol.io/v2/
  when unsure.
- Tools are read-only: no network, storage, secrets or model calls. Changing that needs an ADR.
- Tests talk to the server through a real SDK client, for both protocol eras. Don't test by
  calling tool handlers directly.
- A version bump touches four places; `node scripts/check-release.mjs` checks them, and that
  no `<placeholder>` is left in the files that ship.
- Never publish or deploy from a session. Releases go through a `v*` tag and `publish.yml`.
  The deny rules in `.claude/settings.json` block the usual ways to create or push a release tag
  (`v` and a digit), so don't name branches that way, and `gh api` asks first. They catch
  mistakes, not deliberate workarounds: `publish.yml`'s checks and the owner's approval are what
  stop a release.
- claude-toolkit is pinned to its `toolkit--v0.1.0` tag in `.claude/settings.json`. `claude.yml`
  reads the tag from there and checks it is still the commit in `TOOLKIT_COMMIT`. Move the pin
  only in a PR, changing both.
- When you add a hook or rule, log why in `docs/ai-workflow.md`.
