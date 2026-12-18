# How this repo uses Claude

Claude Code writes and reviews most of the code here, under the rules in `CLAUDE.md`, the
shared [claude-toolkit](https://github.com/XaviSmith/claude-toolkit) plugin, and the
guardrails below. Every merge still needs the owner's approval and a green CI run.

- **Locally:** Claude Code with claude-toolkit installed at project scope, plus two repo
  skills: `update-resume` and `add-tool`.
- **In CI:** `@claude` on an issue or PR runs Claude Code through `claude.yml`, with the
  same plugin. Only the repo owner can trigger it.
- **No AI at runtime:** the server never calls a model. The `assess-fit` prompt runs on the
  caller's own model.

## Guardrail log

Each guardrail gets a line: what went wrong, or what it prevents, and the fix.

| Added      | Guardrail                                                                                                      | Why                                                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-08 | `src/data.ts` and `validate:resume` refuse a phone number or street address                                    | Added before launch to prevent: `resume://json` serves the whole file to anyone, so a phone number pasted in from an old résumé would go public. |
| 2026-12-08 | Local permissions deny `npm publish`, `wrangler deploy` and `mcp-publisher publish`                            | Added before launch to prevent: a session publishing a version that skipped CI. npm versions can't be reused, so a bad publish is permanent.     |
| 2026-12-08 | PostToolUse hook runs Prettier on every edited file                                                            | Added before launch to prevent: PRs failing CI on formatting alone.                                                                              |
| 2026-12-08 | `claude.yml` runs only for the repo owner                                                                      | Added before launch to prevent: strangers on a public repo spending Claude plan usage and Actions minutes.                                       |
| 2026-12-08 | `check-release.mjs` in tests and `publish.yml`                                                                 | Added before launch to prevent: the MCP Registry rejecting a release because `mcpName`, `server.json` and the npm version disagree.              |
| 2026-12-08 | `src/private.ts` checks all of `resume.json` for phone numbers, and for address and postal code fields         | A review found the first version checked only two fields, so a number in `preferredContact` or the summary would have gone public.               |
| 2026-12-08 | `claude.yml` also needs the issue or PR to be the owner's or Claude's, and hides other people's comments       | A review found that a stranger's issue text could steer a job that holds the Claude token and can push code.                                     |
| 2026-12-08 | `publish.yml` needs owner approval, a tag on `main`, pinned actions and a checksum for `mcp-publisher`         | A review found that anything able to push a `v*` tag, or a hijacked action or download, could have published under the owner's name.             |
| 2026-12-08 | `.claude/settings.json` also denies `pnpm wrangler deploy`, creating or pushing tags, and starting workflows   | A review found these ways to release from a session that the first deny list missed.                                                             |
| 2026-12-08 | `src/data.ts` refuses a skill reference that isn't in the skills list                                          | A review found that a typo would silently drop a role from `list_skills`.                                                                        |
| 2026-12-08 | The Prettier hook skips files outside this repo                                                                | A review found that it would reformat files edited in neighbouring repos.                                                                        |
| 2026-12-16 | `validate:resume` runs the server's skill-reference check from `src/skill-refs.ts`, and a test runs the script | It called the filled-in résumé valid while 60 skill references weren't in the skills list, so the server would have refused to start.            |
| 2026-12-17 | The strict `check-release.mjs` also checks `LICENSE` for placeholders                                          | `LICENSE` ships in the npm package, but the check skipped it, so a release could have named `<copyright-holder>` as the copyright owner.         |
