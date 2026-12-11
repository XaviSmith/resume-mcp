// PostToolUse hook: run Prettier on the file Claude just edited, so CI's format check stays green.
import { execFileSync } from 'node:child_process';
import { isAbsolute, relative } from 'node:path';

let input = '';
for await (const chunk of process.stdin) input += chunk;

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
// Leave files in other repos alone.
const inProject = (path) => {
  const fromRoot = relative(root, path);
  return !fromRoot.startsWith('..') && !isAbsolute(fromRoot);
};

const file = JSON.parse(input || '{}').tool_input?.file_path;
if (
  typeof file === 'string' &&
  inProject(file) &&
  /\.(ts|mts|mjs|js|json|jsonc|md|ya?ml)$/.test(file)
) {
  try {
    // .prettierignore still applies to explicit paths.
    execFileSync('pnpm', ['exec', 'prettier', '--write', '--ignore-unknown', file], {
      cwd: root,
      stdio: 'ignore',
    });
  } catch {
    // Formatting is best effort; CI's format check is the backstop.
  }
}
