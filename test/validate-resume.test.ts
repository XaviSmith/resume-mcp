import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import fixtureJson from './fixtures/resume.json' with { type: 'json' };

// Runs the script `pnpm validate:resume` runs, because it reads raw JSON on its own path and
// once reported a résumé as valid that the server refused to load.
const script = fileURLToPath(new URL('../scripts/validate-resume.mjs', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'validate-resume-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let files = 0;
function validate(edit: (resume: typeof fixtureJson) => void = () => {}) {
  const resume = structuredClone(fixtureJson);
  edit(resume);
  const file = join(dir, `resume-${files++}.json`);
  writeFileSync(file, JSON.stringify(resume));
  return spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
}

describe('validate-resume script', () => {
  it('passes the fixture résumé', () => {
    const run = validate();
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
  });

  it('lists every skill reference that is not in the skills list', () => {
    const run = validate((resume) => {
      resume.work[0]?.skills.push('postgress');
      resume.projects[0]?.skills.push('redis');
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(
      /work\[0\]\.skills\[\d+\]: "postgress" is not the id or name of anything in the skills list/,
    );
    expect(run.stderr).toMatch(/projects\[0\]\.skills\[\d+\]: "redis"/);
  });

  it('lists a phone number', () => {
    const run = validate((resume) => {
      resume.basics.summary = 'Call me on 503-555-0100.';
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/basics\.summary has a phone number/);
  });
});
