// Checks that package.json, server.json and src/version.ts agree before a release.
// Usage: node scripts/check-release.mjs [vX.Y.Z] [--allow-placeholders]
// publish.yml passes the tag. The test passes --allow-placeholders, so editing resume.json can't fail it.
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const allowPlaceholders = args.includes('--allow-placeholders');
const tag = args.find((arg) => !arg.startsWith('--'));

const root = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');

const pkgText = await read('package.json');
const serverText = await read('server.json');
const versionTs = await read('src/version.ts');
const pkg = JSON.parse(pkgText);
const server = JSON.parse(serverText);

const problems = [];
const expect = (condition, message) => {
  if (!condition) problems.push(message);
};

const { version } = pkg;
expect(!tag || tag === `v${version}`, `Tag ${tag} doesn't match package.json version ${version}`);
expect(server.version === version, `server.json version ${server.version} != ${version}`);
expect(versionTs.includes(`'${version}'`), `src/version.ts doesn't export ${version}`);
expect(
  pkg.mcpName === server.name,
  `package.json mcpName ${pkg.mcpName} != server.json name ${server.name}`,
);
expect(
  typeof server.description === 'string' && server.description.length <= 100,
  `server.json description must be 1-100 characters (it is ${server.description?.length ?? 0})`,
);

const npmPackages = (server.packages ?? []).filter((entry) => entry.registryType === 'npm');
expect(npmPackages.length > 0, 'server.json lists no npm package');
for (const entry of npmPackages) {
  expect(entry.identifier === pkg.name, `server.json package ${entry.identifier} != ${pkg.name}`);
  expect(entry.version === version, `server.json package version ${entry.version} != ${version}`);
}

if (!allowPlaceholders) {
  // README.md, LICENSE and resume.json ship in the npm package too.
  const placeholder = /<[a-z-]+>|your-npm-scope|placeholder data|\bexample\.com\b/gi;
  for (const [file, text] of [
    ['package.json', pkgText],
    ['server.json', serverText],
    ['README.md', await read('README.md')],
    ['LICENSE', await read('LICENSE')],
    ['resume.json', await read('resume.json')],
  ]) {
    const found = [...new Set(text.match(placeholder))];
    expect(found.length === 0, `${file} still has placeholders: ${found.join(', ')}`);
  }
}

if (problems.length > 0) {
  console.error('Release metadata problems:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`Release metadata is consistent for ${version}.`);
