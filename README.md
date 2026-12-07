# resume-mcp

An MCP server that answers questions about `<your-name>`'s experience from a single `resume.json` file. Connect it to Claude, Cursor or any other MCP client, then ask about roles, skills and projects.

## Connect

**Hosted (Streamable HTTP):**

```bash
claude mcp add --transport http resume <worker-url>/mcp
```

**Local (stdio)**, for clients configured with JSON:

```json
{
  "mcpServers": {
    "resume": { "command": "npx", "args": ["-y", "<npm-package>"] }
  }
}
```

It's also listed in the [MCP Registry](https://registry.modelcontextprotocol.io) as `<registry-name>`.

## What it exposes

All tools are read-only.

| Name | Kind | Input | Returns |
| --- | --- | --- | --- |
| `get_profile` | Tool | none | Name, headline, summary, location, links |
| `search_experience` | Tool | `query` (skill or keyword), optional `since` (year) | Matching roles and bullet points, with dates |
| `get_role` | Tool | `company` | The full entry for one job |
| `list_skills` | Tool | optional `category` | Skills by group, with the roles where each was used |
| `get_project` | Tool | `name` | Project details and links |
| `get_contact` | Tool | none | Preferred contact method and availability |
| `assess-fit` | Prompt | a job description | Instructions for the client's model to compare the job against the résumé using the tools above |
| `resume://json` | Resource | none | The whole `resume.json` |

Things to try:

- "What has `<your-name>` built with React Native?"
- "Which roles involved Postgres, and when?"
- Run the `assess-fit` prompt with a job description.

## Privacy

- The server needs no database and no secrets, and it doesn't store what you ask.
- `resume.json` leaves out a phone number and street address. Contact goes through `get_contact`.
- `assess-fit` runs on your own client's model; the server only supplies the instructions and data.

## Develop

```bash
pnpm install
pnpm test        # calls every tool through an MCP client and compares snapshots
pnpm dev         # local Worker
```

- `resume.json` follows the [JSON Resume](https://jsonresume.org/schema) schema, and CI validates it.
- Releases are tag-driven: a `v*` tag publishes to npm, deploys the Worker and updates the registry listing.

## How it's built

Built with Claude Code and the shared [claude-toolkit](https://github.com/<github-user>/claude-toolkit) plugin. The repo's own skills are `update-resume` (edit, validate, test, bump the version) and `add-tool` (a new tool with its schema, test and README entry). Design decisions are in [docs/adr](docs/adr/).

## License

See [LICENSE](LICENSE).
