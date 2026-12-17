// Checks resume.json against the official JSON Resume schema, that it holds nothing private, and
// that every skill a role or project names is in the skills list. The server refuses to start
// on either of the last two, so this catches them without a build.
// Usage: node scripts/validate-resume.mjs [path/to/resume.json]
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { findPrivateFields } from '../src/private.ts';
import { findUnknownSkillRefs } from '../src/skill-refs.ts';

const require = createRequire(import.meta.url);
const { validate } = require('@jsonresume/schema');

const path = resolve(process.argv[2] ?? 'resume.json');
const problems = [];

let resume;
try {
  resume = JSON.parse(await readFile(path, 'utf8'));
} catch (error) {
  console.error(`Could not read ${path}: ${error.message}`);
  process.exit(1);
}

await new Promise((done) => {
  validate(resume, (errors, valid) => {
    if (!valid) {
      for (const error of [errors].flat()) {
        problems.push(error?.stack ?? error?.message ?? String(error));
      }
    }
    done();
  });
});

// The server shares this file with anyone, so keep these out (see docs/ai-workflow.md).
for (const field of findPrivateFields(resume)) {
  problems.push(`${field} has a phone number, street address or postal code: remove it`);
}

for (const { path: where, message } of findUnknownSkillRefs(resume)) {
  const [section, index, , position] = where;
  problems.push(`${section}[${index}].skills[${position}]: ${message}`);
}

if (problems.length > 0) {
  console.error(`${path} has ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(
  `${path} is valid JSON Resume, with no private fields and every skill reference in the skills list.`,
);
