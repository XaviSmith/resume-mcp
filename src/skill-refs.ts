// Roles and projects name the skills they used, by a skill's id or name. A reference that matches
// nothing would silently drop the entry from list_skills and from skill-based search, so the
// server refuses to start and `pnpm validate:resume` reports it. scripts/validate-resume.mjs runs
// this file directly with Node's type stripping, so keep it free of imports and of
// TypeScript-only runtime syntax.

/** Lowercase, strip accents and keep only letters, digits, + and #, so "Node.js" equals "nodejs". */
export function normalize(term: string): string {
  return term
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]/gu, '');
}

export interface UnknownSkillRef {
  /** Where the reference is, as path segments: ['work', 0, 'skills', 3]. */
  path: [section: 'work' | 'projects', index: number, field: 'skills', position: number];
  ref: string;
  message: string;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

/**
 * Finds every skill reference in work and projects that is neither the id nor the name of a
 * skill in the skills list. Accepts raw JSON too, skipping anything that isn't the right shape.
 */
export function findUnknownSkillRefs(resume: {
  skills?: unknown;
  work?: unknown;
  projects?: unknown;
}): UnknownSkillRef[] {
  const known = new Set(
    list(resume.skills)
      .flatMap((skill) => [field(skill, 'id'), field(skill, 'name')])
      .filter((key): key is string => typeof key === 'string' && key !== '')
      .map(normalize),
  );
  const unknown: UnknownSkillRef[] = [];
  for (const section of ['work', 'projects'] as const) {
    list(resume[section]).forEach((entry, index) => {
      list(field(entry, 'skills')).forEach((ref, position) => {
        if (typeof ref !== 'string' || known.has(normalize(ref))) return;
        unknown.push({
          path: [section, index, 'skills', position],
          ref,
          message: `"${ref}" is not the id or name of anything in the skills list`,
        });
      });
    });
  }
  return unknown;
}
