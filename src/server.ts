import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { resume, resumeText, type Resume } from './data.js';
import {
  assessFitPrompt,
  getContact,
  getProfile,
  getProject,
  getRole,
  listSkills,
  searchExperience,
  type Outcome,
} from './resume.js';
import { VERSION } from './version.js';

// Every tool only reads resume.json, which is bundled with the server.
const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

function text(value: string) {
  return { type: 'text' as const, text: value };
}

// Structured content for clients that use it, plus the same JSON as text for those that don't.
function ok(data: object) {
  return {
    content: [text(JSON.stringify(data, null, 2))],
    structuredContent: data as Record<string, unknown>,
  };
}

function fail(message: string) {
  return { content: [text(message)], isError: true };
}

function reply(outcome: Outcome<object>) {
  return outcome.ok ? ok(outcome.data) : fail(outcome.message);
}

/**
 * Builds a fresh server for this repo's resume.json. Both entry points call this: stdio once
 * per process, and the Worker's stateless handler once per request, so nothing is shared
 * between callers. It takes no parameters because the SDK passes its own context argument.
 */
export function createServer(): McpServer {
  return buildServer(resume, resumeText);
}

/** Defines every tool, the prompt and the resource. Tests call this with a fixture résumé. */
export function buildServer(resume: Resume, resumeText: string): McpServer {
  const person = resume.basics.name;
  const server = new McpServer({
    name: 'resume-mcp',
    title: `${person}'s résumé`,
    version: VERSION,
    description: `Read-only tools for questions about ${person}'s experience, skills and projects.`,
    websiteUrl: resume.basics.url,
  });

  server.registerTool(
    'get_profile',
    {
      title: 'Get profile',
      description: `${person}'s name, headline, summary, location, education and links. A good first call.`,
      annotations: READ_ONLY,
    },
    async () => ok(getProfile(resume)),
  );

  server.registerTool(
    'search_experience',
    {
      title: 'Search experience',
      description:
        `Search ${person}'s roles, projects and education for a skill, technology or keyword ` +
        '(for example "React Native", "Postgres" or "mobile"). Returns matching entries with ' +
        'dates and the bullet points that mention the query or a skill it matched. When the ' +
        'query matches a job title, company or project name, every bullet point is included.',
      inputSchema: z.object({
        query: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .describe('A skill, technology or keyword, for example "React Native"'),
        since: z
          .number()
          .int()
          .min(1950)
          .max(2100)
          .optional()
          .describe('Only include entries that were still going on in or after this year'),
      }),
      annotations: READ_ONLY,
    },
    async ({ query, since }) => ok(searchExperience(resume, query, since)),
  );

  server.registerTool(
    'get_role',
    {
      title: 'Get role',
      description: `The full entry for ${person}'s job at one company: dates, summary, every bullet point and the skills used.`,
      inputSchema: z.object({
        company: z.string().trim().min(1).max(100).describe('Company name, or part of it'),
      }),
      annotations: READ_ONLY,
    },
    async ({ company }) => reply(getRole(resume, company)),
  );

  server.registerTool(
    'list_skills',
    {
      title: 'List skills',
      description: `${person}'s skills grouped by category, with the roles and projects where each was used.`,
      inputSchema: z.object({
        category: z
          .string()
          .trim()
          .min(1)
          .max(50)
          .optional()
          .describe('Only this category, for example "Mobile"'),
      }),
      annotations: READ_ONLY,
    },
    async ({ category }) => reply(listSkills(resume, category)),
  );

  server.registerTool(
    'get_project',
    {
      title: 'Get project',
      description: `Details and links for one of ${person}'s projects.`,
      inputSchema: z.object({
        name: z.string().trim().min(1).max(100).describe('Project name, or part of it'),
      }),
      annotations: READ_ONLY,
    },
    async ({ name }) => reply(getProject(resume, name)),
  );

  server.registerTool(
    'get_contact',
    {
      title: 'Get contact details',
      description: `How to reach ${person}: email, links, preferred contact method and availability.`,
      annotations: READ_ONLY,
    },
    async () => ok(getContact(resume)),
  );

  server.registerPrompt(
    'assess-fit',
    {
      title: 'Assess fit for a job',
      description: `Compare a job description with ${person}'s résumé, using this server's tools for evidence.`,
      argsSchema: z.object({
        job_description: z
          .string()
          .min(1)
          .max(20_000)
          .describe('The full text of the job description'),
      }),
    },
    ({ job_description }) => ({
      messages: [
        { role: 'user' as const, content: text(assessFitPrompt(person, job_description)) },
      ],
    }),
  );

  server.registerResource(
    'resume',
    'resume://json',
    {
      title: `${person}'s résumé (JSON Resume)`,
      description: 'The whole resume.json this server answers from, in JSON Resume format.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'application/json', text: resumeText }],
    }),
  );

  return server;
}
