---
name: add-tool
description: Add a new read-only MCP tool to resume-mcp, with its lookup function, input schema, tests and README entry. Use when asked for a new tool or a new way to query the résumé.
---

# Add a tool

Tools stay read-only and answer from `resume.json` in memory: no network calls, no storage,
no secrets, no model calls. If a request needs any of those, stop and propose an ADR first.

1. **Lookup** in `src/resume.ts`: a pure function that takes the parsed `Resume` plus the
   inputs. Return plain data, or an `Outcome` when the input can miss (an unknown name), with
   a message that lists the valid choices. If it reads a JSON Resume field the schema in
   `src/data.ts` doesn't have yet, add it there (optional, so older files still load).
2. **Register** it in `buildServer()` in `src/server.ts`:
   - `snake_case` name; a `title`; a description that names the person (`${person}`) and says
     when to call it.
   - `inputSchema` as a `z.object({...})` with `.describe()` on every field and tight limits
     (`.trim().min(1).max(100)` for strings).
   - `annotations: READ_ONLY`.
   - Return `ok(data)`, or `reply(outcome)` for lookups that can miss.
3. **Tests** (they run against `test/fixtures/resume.json`; add sample data there if you need it):
   - `test/resume.test.ts`: unit tests for the lookup's edge cases.
   - `test/server.test.ts`: add the tool to `TOOLS` and a call to `SNAPSHOT_CALLS`, plus a
     bad-input case in "rejects bad input". Update the tool count in `test/stdio.test.ts`.
   - Run `pnpm test`, check the new snapshot reads well, then commit it.
4. **Docs**: add a row to the tools table in `README.md`.
5. Run `pnpm check` before you finish.
