import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const run = promisify(execFile);
const script = fileURLToPath(new URL('../scripts/check-release.mjs', import.meta.url));

describe('release metadata', () => {
  // Skips the placeholder check, so editing resume.json can't fail a test; publish.yml runs it.
  it('package.json, server.json and src/version.ts agree', async () => {
    const { stdout } = await run(process.execPath, [script, '--allow-placeholders']);
    expect(stdout).toContain('Release metadata is consistent');
  });
});
