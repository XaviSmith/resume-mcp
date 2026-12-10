import { z } from 'zod';
import resumeJson from '../resume.json' with { type: 'json' };
import { findPrivateFields } from './private.js';
import { normalize } from './resume.js';

// The subset of the JSON Resume schema (https://jsonresume.org/schema) the tools read.
// Unknown keys are dropped here; resume://json still serves the whole file.

const isoDate = z
  .string()
  .regex(
    /^[12]\d{3}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/,
    'Use YYYY, YYYY-MM or YYYY-MM-DD',
  );

const LocationSchema = z.object({
  city: z.string().optional(),
  region: z.string().optional(),
  countryCode: z.string().optional(),
});

const ProfileSchema = z.object({
  network: z.string(),
  username: z.string().optional(),
  url: z.url().optional(),
});

const BasicsSchema = z.object({
  name: z.string().min(1),
  label: z.string().optional(),
  email: z.email().optional(),
  url: z.url().optional(),
  summary: z.string().optional(),
  location: LocationSchema.optional(),
  profiles: z.array(ProfileSchema).default([]),
  custom: z
    .object({
      preferredContact: z.string().optional(),
      availability: z.string().optional(),
    })
    .optional(),
});

/** A skill reference: a skill's `id` or `name` from the top-level skills list. */
const SkillRef = z.string().min(1);

const WorkSchema = z.object({
  name: z.string().min(1),
  position: z.string().min(1),
  location: z.string().optional(),
  url: z.url().optional(),
  startDate: isoDate,
  endDate: isoDate.optional(),
  summary: z.string().optional(),
  highlights: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  skills: z.array(SkillRef).default([]),
});

const ProjectSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  url: z.url().optional(),
  roles: z.array(z.string()).default([]),
  highlights: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  skills: z.array(SkillRef).default([]),
});

const EducationSchema = z.object({
  institution: z.string().min(1),
  area: z.string().optional(),
  studyType: z.string().optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  score: z.string().optional(),
  courses: z.array(z.string()).default([]),
});

const SkillSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  level: z.string().optional(),
  keywords: z.array(z.string()).default([]),
  custom: z.object({ category: z.string().optional() }).optional(),
});

export const ResumeSchema = z
  .object({
    basics: BasicsSchema,
    work: z.array(WorkSchema).default([]),
    projects: z.array(ProjectSchema).default([]),
    education: z.array(EducationSchema).default([]),
    skills: z.array(SkillSchema).default([]),
  })
  .superRefine((resume, ctx) => {
    // A mistyped reference would silently drop the role from list_skills and some searches.
    const known = new Set(
      resume.skills.flatMap((skill) => [skill.id ?? skill.name, skill.name].map(normalize)),
    );
    for (const section of ['work', 'projects'] as const) {
      resume[section].forEach((entry, index) => {
        entry.skills.forEach((ref, position) => {
          if (known.has(normalize(ref))) return;
          ctx.addIssue({
            code: 'custom',
            path: [section, index, 'skills', position],
            message: `"${ref}" is not the id or name of anything in the skills list`,
          });
        });
      });
    }
  });

export type Resume = z.infer<typeof ResumeSchema>;
export type WorkEntry = Resume['work'][number];
export type ProjectEntry = Resume['projects'][number];
export type EducationEntry = Resume['education'][number];
export type SkillEntry = Resume['skills'][number];

export function loadResume(raw: unknown): Resume {
  const privateFields = findPrivateFields(raw);
  if (privateFields.length > 0) {
    throw new Error(
      'resume.json must not include a phone number, street address or postal code, because this ' +
        `server shares the file publicly. Remove: ${privateFields.join(', ')}`,
    );
  }
  return ResumeSchema.parse(raw);
}

export const resume: Resume = loadResume(resumeJson);
export const resumeText = `${JSON.stringify(resumeJson, null, 2)}\n`;
