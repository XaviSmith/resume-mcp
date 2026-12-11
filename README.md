# resume-mcp

Ask your AI assistant about my experience. This is an [MCP](https://modelcontextprotocol.io)
server that answers questions about my résumé (_"Has this person shipped React Native to
production?"_) by looking things up in a single [JSON Resume](https://jsonresume.org) file.

> The résumé in this repo is placeholder data until launch.

## Connect

**Hosted (no install).** Claude Code:

```sh
claude mcp add --transport http resume https://resume-mcp.<workers-subdomain>.workers.dev/mcp
```

Any client that supports Streamable HTTP can use the same URL.

**Local, over stdio.** Add this to your client's MCP config (Claude Desktop, Cursor, VS Code):

```json
{
  "mcpServers": {
    "resume": { "command": "npx", "args": ["-y", "@your-npm-scope/resume-mcp"] }
  }
}
```

Then ask something like _"What has this person built with Postgres since 2020?"_ or run the
`assess-fit` prompt with a job description.

## What it exposes

Everything is read-only and answered from memory: no database, no secrets, and no AI calls on
my side.

| Name                | Kind     | Input                            | Returns                                                                       |
| ------------------- | -------- | -------------------------------- | ----------------------------------------------------------------------------- |
| `get_profile`       | Tool     | none                             | Name, headline, summary, location, education, links                           |
| `search_experience` | Tool     | `query`, optional `since` (year) | Matching roles, projects and education, with dates and bullet points          |
| `get_role`          | Tool     | `company`                        | The full entry for one job                                                    |
| `list_skills`       | Tool     | optional `category`              | Skills by group, with the roles where each was used                           |
| `get_project`       | Tool     | `name`                           | Project details and links                                                     |
| `get_contact`       | Tool     | none                             | Preferred contact method and availability                                     |
| `assess-fit`        | Prompt   | `job_description`                | Instructions for your model to compare the job with my résumé using the tools |
| `resume://json`     | Resource | none                             | The whole `resume.json`                                                       |

## How it works

```mermaid
flowchart LR
  json[resume.json] --> data[src/data.ts<br/>Zod-validated at startup]
  data --> server[src/server.ts<br/>createServer: tools, prompt, resource]
  server --> stdio[src/stdio.ts<br/>npm package, stdio]
  server --> worker[src/worker.ts<br/>Cloudflare Worker, /mcp]
  stdio --> local[Local MCP clients]
  worker --> remote[Remote MCP clients]
```

- Built on the MCP TypeScript SDK v2. The Worker is stateless and serves both 2026-07-28 and
  2025-era clients from one endpoint ([ADR 2](docs/adr/0002-sdk-web-standard-handler.md)).
- Tests connect a real MCP client to the server, for both protocol eras, and call every tool,
  the prompt and the resource. One test runs the built npm package over stdio.
- CI checks `resume.json` against the JSON Resume schema, then formatting, types, tests and
  the Worker bundle.

## How this repo uses Claude

Claude Code writes and reviews the code under the rules in [CLAUDE.md](CLAUDE.md), using a
shared plugin of review agents and skills
([claude-toolkit](https://github.com/<github-user>/claude-toolkit)) plus two repo skills:
`update-resume` and `add-tool`. Mentioning `@claude` on an issue or PR runs the same setup in
GitHub Actions. Every merge needs my approval and green CI. The guardrails, and why each
exists, are in [docs/ai-workflow.md](docs/ai-workflow.md).

## Develop

Needs Node.js 22.18 or later and pnpm.

```sh
pnpm install
pnpm check     # schema, format, typecheck, build, tests, Worker bundle
pnpm dev       # the Worker at http://localhost:8787/mcp
pnpm inspect   # the stdio server in MCP Inspector
```

## Release

Bump the version in `package.json`, `src/version.ts` and `server.json` (the `update-resume`
skill does this), merge, then push a `v*` tag. `publish.yml` tests, publishes to npm with
provenance, deploys the Worker and publishes `server.json` to the
[MCP Registry](https://registry.modelcontextprotocol.io). The registry is in preview and may
reset; rerun **Publish** by hand to republish only its metadata.

One-time setup on GitHub and npm, before the first tag:

1. Create three environments, `npm`, `cloudflare` and `mcp-registry`, each with yourself as
   required reviewer. Without that rule, GitHub runs the job with no approval.
2. Put `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the `cloudflare` environment, not
   in the repository secrets.
3. Add a tag ruleset so only you can create `v*` tags.
4. Set the package's trusted publisher on npm to this repo, `publish.yml` and the `npm`
   environment. This is in the package's settings, so the package may need a first publish by
   hand, with a version you won't tag.

## License

MIT
