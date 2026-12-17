---
name: update-resume
description: Edit resume.json (new job, new skill, reworded bullets), validate it and bump the version. Use whenever the résumé content changes.
---

# Update the résumé

`resume.json` is the only source of truth. It follows the JSON Resume schema (v1.11) and is
served publicly, word for word, through `resume://json`.

1. Make the edit the user asked for in `resume.json`. Keep the conventions already in the file:
   - Dates are `YYYY-MM`. Leave `endDate` out for a current role.
   - Each skill in `skills` has a stable `id` and a `custom.category`. Roles and projects list
     the skills they used by `id` in their own `skills` array; that is what lets
     `search_experience` and `list_skills` connect them. `pnpm validate:resume` reports one
     that isn't in `skills`, and the server refuses to start.
   - Bullet points start with a past-tense verb and carry a number when there is one.
   - Never add a phone number, street address or postal code anywhere. The server refuses to
     start if it finds a phone number or one of those fields, but it can't spot a street
     address inside a sentence.
2. Run `pnpm validate:resume`. Fix every problem it lists.
3. Run `pnpm test`. The tests use `test/fixtures/resume.json`, not this file, so any failure is
   a real bug. Don't update snapshots for a content change.
4. Bump the version, patch for wording and minor for new roles, projects or skills, in all
   four places: `package.json`, `src/version.ts`, and `version` plus `packages[0].version` in
   `server.json`. Then run `node scripts/check-release.mjs --allow-placeholders`.
5. Summarize the change for the PR description and suggest the release tag, e.g. `v0.2.0`.
   Don't tag or publish; the user does that and `publish.yml` takes it from there.
