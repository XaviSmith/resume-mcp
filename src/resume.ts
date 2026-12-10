import type { EducationEntry, ProjectEntry, Resume, SkillEntry, WorkEntry } from './data.js';

// Pure lookups over a parsed résumé. No MCP types here, so these are easy to unit test.

export type Outcome<T> = { ok: true; data: T } | { ok: false; message: string };

export type MatchField =
  | 'position'
  | 'company'
  | 'name'
  | 'summary'
  | 'description'
  | 'highlights'
  | 'keywords'
  | 'skills'
  | 'institution'
  | 'area'
  | 'studyType'
  | 'courses';

const PRESENT = 'present';
const LETTER_OR_DIGIT = '[\\p{L}\\p{N}]';

/** Lowercase, strip accents and keep only letters, digits, + and #, so "Node.js" equals "nodejs". */
export function normalize(term: string): string {
  return term
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]/gu, '');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a matcher for a search query. A term matches when its normalized form equals the
 * query's, or when the query appears in it as a whole phrase. "java" does not match
 * "JavaScript" and "C" does not match "C++" or "C#", but "REST API" matches "REST APIs" and
 * "full stack" matches "Full-Stack".
 */
export function createMatcher(query: string): (text: string | undefined) => boolean {
  const normalizedQuery = normalize(query);
  const words = query.split(/[\s-]+/).filter(Boolean);
  if (words.length === 0) return () => false;
  // Short words get no plural, or "CS" would match "CSS" and "IO" would match "iOS".
  const plural = /\p{L}{3}$/u.test(query.trim()) ? 's?' : '';
  const phrase = new RegExp(
    `(?<!${LETTER_OR_DIGIT})${words.map(escapeRegExp).join('[\\s-]+')}${plural}(?!${LETTER_OR_DIGIT}|#|\\+\\+)`,
    'iu',
  );
  return (text) => {
    if (!text) return false;
    if (normalizedQuery.length > 0 && normalize(text) === normalizedQuery) return true;
    return phrase.test(text);
  };
}

function skillKeys(skill: SkillEntry): string[] {
  return [skill.id, skill.name].filter((key): key is string => Boolean(key)).map(normalize);
}

function findSkill(resume: Resume, ref: string): SkillEntry | undefined {
  const key = normalize(ref);
  return resume.skills.find((skill) => skillKeys(skill).includes(key));
}

function skillNames(resume: Resume, refs: string[]): string[] {
  return refs.map((ref) => findSkill(resume, ref)?.name ?? ref);
}

function endYear(endDate: string | undefined): number {
  if (!endDate || endDate === PRESENT) return Number.POSITIVE_INFINITY;
  return Number(endDate.slice(0, 4));
}

function byStartDateDesc(a: { startDate?: string }, b: { startDate?: string }): number {
  return (b.startDate ?? '').localeCompare(a.startDate ?? '');
}

function formatLocation(location: Resume['basics']['location']): string | undefined {
  if (!location) return undefined;
  const parts = [location.city, location.region, location.countryCode].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

function roleSummary(work: WorkEntry) {
  return {
    company: work.name,
    position: work.position,
    startDate: work.startDate,
    endDate: work.endDate ?? PRESENT,
  };
}

function fullRole(resume: Resume, work: WorkEntry) {
  return {
    ...roleSummary(work),
    location: work.location,
    url: work.url,
    summary: work.summary,
    highlights: work.highlights,
    keywords: work.keywords,
    skills: skillNames(resume, work.skills),
  };
}

function fullProject(resume: Resume, project: ProjectEntry) {
  return {
    name: project.name,
    description: project.description,
    startDate: project.startDate,
    endDate: project.endDate ?? (project.startDate ? PRESENT : undefined),
    url: project.url,
    roles: project.roles,
    highlights: project.highlights,
    keywords: project.keywords,
    skills: skillNames(resume, project.skills),
  };
}

function fullEducation(education: EducationEntry) {
  return {
    institution: education.institution,
    area: education.area,
    studyType: education.studyType,
    startDate: education.startDate,
    endDate: education.endDate ?? (education.startDate ? PRESENT : undefined),
    score: education.score,
    courses: education.courses,
  };
}

function uniqueList(values: string[]): string {
  return [...new Set(values)].join(', ');
}

export function getProfile(resume: Resume) {
  const { basics } = resume;
  return {
    name: basics.name,
    headline: basics.label,
    summary: basics.summary,
    location: formatLocation(basics.location),
    website: basics.url,
    education: resume.education.map(fullEducation),
    links: basics.profiles.map((profile) => ({
      network: profile.network,
      username: profile.username,
      url: profile.url,
    })),
  };
}

export function getContact(resume: Resume) {
  const { basics } = resume;
  return {
    name: basics.name,
    email: basics.email,
    website: basics.url,
    profiles: basics.profiles.map((profile) => ({ network: profile.network, url: profile.url })),
    preferredContact: basics.custom?.preferredContact,
    availability: basics.custom?.availability,
  };
}

/** Every role, project and education entry that matches the query, newest first. */
function findMatches(resume: Resume, query: string) {
  const matches = createMatcher(query);
  const skills = resume.skills.filter((skill) =>
    [skill.name, skill.id, ...skill.keywords].some(matches),
  );
  const matchedKeys = new Set(skills.flatMap(skillKeys));
  // A search for "Postgres" should also find the bullets that say "PostgreSQL".
  const bulletMatchers = [matches, ...skills.map((skill) => createMatcher(skill.name))];

  /** `titles` name the whole entry, so a match there makes every bullet relevant. */
  const matchEntry = (
    entry: WorkEntry | ProjectEntry,
    titles: [MatchField, string][],
    about: [MatchField, string | undefined],
  ) => {
    const titleFields = titles.filter(([, text]) => matches(text)).map(([field]) => field);
    const bullets = entry.highlights.filter((line) => bulletMatchers.some((match) => match(line)));
    const skillRefs = entry.skills.filter((ref) => matchedKeys.has(normalize(ref)) || matches(ref));
    const matchedOn: MatchField[] = [...titleFields];
    if (matches(about[1])) matchedOn.push(about[0]);
    if (bullets.length > 0) matchedOn.push('highlights');
    if (entry.keywords.some(matches)) matchedOn.push('keywords');
    if (skillRefs.length > 0) matchedOn.push('skills');
    return {
      matchedOn,
      matchedSkills: skillRefs.length > 0 ? skillNames(resume, skillRefs) : undefined,
      highlights: titleFields.length > 0 ? entry.highlights : bullets,
    };
  };

  const matched = (entry: { matchedOn: MatchField[] }) => entry.matchedOn.length > 0;

  const roles = resume.work
    .map((work) => ({
      ...roleSummary(work),
      summary: work.summary,
      ...matchEntry(
        work,
        [
          ['position', work.position],
          ['company', work.name],
        ],
        ['summary', work.summary],
      ),
    }))
    .filter(matched)
    .sort(byStartDateDesc);

  const projects = resume.projects
    .map((project) => ({
      name: project.name,
      description: project.description,
      startDate: project.startDate,
      endDate: project.endDate ?? (project.startDate ? PRESENT : undefined),
      url: project.url,
      ...matchEntry(project, [['name', project.name]], ['description', project.description]),
    }))
    .filter(matched)
    .sort(byStartDateDesc);

  const education = resume.education
    .map((entry) => {
      const matchedOn: MatchField[] = [];
      if (matches(entry.institution)) matchedOn.push('institution');
      if (matches(entry.area)) matchedOn.push('area');
      if (matches(entry.studyType)) matchedOn.push('studyType');
      if (entry.courses.some(matches)) matchedOn.push('courses');
      return { ...fullEducation(entry), matchedOn };
    })
    .filter(matched)
    .sort(byStartDateDesc);

  return { roles, projects, education };
}

export function searchExperience(resume: Resume, query: string, since?: number) {
  const all = findMatches(resume, query);
  const isRecent = (entry: { endDate?: string }) =>
    since === undefined || endYear(entry.endDate) >= since;
  const roles = all.roles.filter(isRecent);
  const projects = all.projects.filter(isRecent);
  const education = all.education.filter(isRecent);

  let hint: string | undefined;
  if (roles.length + projects.length + education.length === 0) {
    const older = [
      ...all.roles.map((role) => role.company),
      ...all.projects.map((project) => project.name),
      ...all.education.map((entry) => entry.institution),
    ];
    hint =
      older.length > 0
        ? `Nothing since ${since} matches "${query}", but older entries do: ${uniqueList(older)}. Search again without "since" to see them.`
        : `No role, project or education entry matches "${query}". Try a broader term, or call list_skills and get_profile to see what this résumé covers.`;
  }
  return { query, since, roles, projects, education, hint };
}

export function getRole(resume: Resume, company: string): Outcome<object> {
  const key = normalize(company);
  const roles = key ? resume.work.filter((work) => normalize(work.name).includes(key)) : [];
  if (roles.length === 0) {
    return {
      ok: false,
      message: `No role at "${company}". Companies on this résumé: ${uniqueList(resume.work.map((work) => work.name))}.`,
    };
  }
  return { ok: true, data: { roles: roles.map((work) => fullRole(resume, work)) } };
}

export function getProject(resume: Resume, name: string): Outcome<object> {
  const key = normalize(name);
  const projects = key
    ? resume.projects.filter((project) => normalize(project.name).includes(key))
    : [];
  if (projects.length === 0) {
    return {
      ok: false,
      message: `No project called "${name}". Projects on this résumé: ${uniqueList(resume.projects.map((project) => project.name))}.`,
    };
  }
  return { ok: true, data: { projects: projects.map((project) => fullProject(resume, project)) } };
}

export function listSkills(resume: Resume, category?: string): Outcome<object> {
  const groups = new Map<string, { category: string; skills: object[] }>();
  for (const skill of resume.skills) {
    const group = skill.custom?.category ?? 'Other';
    if (category !== undefined && normalize(group) !== normalize(category)) continue;
    const keys = new Set(skillKeys(skill));
    const uses = (refs: string[]) => refs.some((ref) => keys.has(normalize(ref)));
    const entry = groups.get(group) ?? { category: group, skills: [] };
    entry.skills.push({
      name: skill.name,
      level: skill.level,
      keywords: skill.keywords,
      usedIn: resume.work.filter((work) => uses(work.skills)).map(roleSummary),
      projects: resume.projects
        .filter((project) => uses(project.skills))
        .map((project) => project.name),
    });
    groups.set(group, entry);
  }
  if (category !== undefined && groups.size === 0) {
    const categories = resume.skills.map((skill) => skill.custom?.category ?? 'Other');
    return {
      ok: false,
      message: `No skill category "${category}". Categories on this résumé: ${uniqueList(categories)}.`,
    };
  }
  return { ok: true, data: { categories: [...groups.values()] } };
}

export function assessFitPrompt(name: string, jobDescription: string): string {
  return [
    `Assess how well ${name} fits the job description below.`,
    '',
    "Gather evidence with this server's tools before you judge: start with get_profile, use",
    'search_experience for each key requirement, and use get_role or get_project for detail.',
    'Base every claim on tool results, with dates. Do not guess.',
    '',
    'Reply with:',
    '1. A two-sentence summary of the fit.',
    '2. A table: requirement, evidence from the résumé (role or project, with dates), and strong / partial / missing.',
    '3. Gaps, stated plainly.',
    '4. Three questions worth asking the candidate in an interview.',
    '',
    'Job description:',
    '"""',
    jobDescription.trim(),
    '"""',
  ].join('\n');
}
