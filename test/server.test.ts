import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, expectRejected, textOf, type Era, type Session } from './helpers.js';

const TOOLS = [
  'get_contact',
  'get_profile',
  'get_project',
  'get_role',
  'list_skills',
  'search_experience',
];

const SNAPSHOT_CALLS: [string, Record<string, unknown>][] = [
  ['get_profile', {}],
  ['get_contact', {}],
  ['search_experience', { query: 'React Native' }],
  ['search_experience', { query: 'Postgres', since: 2021 }],
  ['search_experience', { query: 'Computer Science' }],
  ['get_role', { company: 'northwind' }],
  ['list_skills', {}],
  ['list_skills', { category: 'Mobile' }],
  ['get_project', { name: 'recital' }],
];

// Run everything against both protocol eras the server supports.
describe.each<Era>(['legacy', 'auto'])('with a %s client', (era) => {
  let session: Session;
  beforeAll(async () => {
    session = await connect(era);
  });
  afterAll(async () => {
    await session.close();
  });

  it('negotiates the expected protocol era', () => {
    expect(session.client.getProtocolEra()).toBe(era === 'auto' ? 'modern' : 'legacy');
  });

  it('lists six read-only tools', async () => {
    const { tools } = await session.client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(TOOLS);
    for (const tool of tools) expect(tool.annotations?.readOnlyHint).toBe(true);
  });

  it.each(SNAPSHOT_CALLS)('%s %j matches its snapshot', async (name, args) => {
    const result = await session.client.callTool({ name, arguments: args });
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(textOf(result))).toEqual(result.structuredContent);
    expect(result.structuredContent).toMatchSnapshot();
  });

  it('serves the whole resume.json as a resource', async () => {
    const { resources } = await session.client.listResources();
    expect(resources.map((resource) => resource.uri)).toContain('resume://json');

    const { contents } = await session.client.readResource({ uri: 'resume://json' });
    const file = JSON.parse(
      await readFile(new URL('./fixtures/resume.json', import.meta.url), 'utf8'),
    );
    const first = contents[0];
    expect(first && 'text' in first ? JSON.parse(first.text) : undefined).toEqual(file);
  });

  it('builds the assess-fit prompt around the job description', async () => {
    const job = 'Senior mobile engineer. Must have shipped React Native apps to production.';
    const { messages } = await session.client.getPrompt({
      name: 'assess-fit',
      arguments: { job_description: job },
    });
    expect(messages).toHaveLength(1);
    expect(messages[0]?.role).toBe('user');
    const content = messages[0]?.content;
    const prompt = content && 'text' in content ? content.text : '';
    expect(prompt).toContain(job);
    expect(prompt).toContain('search_experience');
  });
});

describe.each<Era>(['legacy', 'auto'])('tool behavior with a %s client', (era) => {
  let session: Session;
  beforeAll(async () => {
    session = await connect(era);
  });
  afterAll(async () => {
    await session.close();
  });

  const call = (name: string, args: Record<string, unknown> = {}) =>
    session.client.callTool({ name, arguments: args });

  it('answers the exit-check question: shipped React Native to production?', async () => {
    const result = await call('search_experience', { query: 'React Native' });
    const { roles } = result.structuredContent as {
      roles: { company: string; matchedOn: string[]; highlights: string[] }[];
    };
    const northwind = roles.find((role) => role.company === 'Northwind Health');
    expect(northwind?.matchedOn).toContain('skills');
    expect(northwind?.highlights.some((line) => line.includes('App Store'))).toBe(true);
  });

  it('drops work that ended before `since`', async () => {
    const result = await call('search_experience', { query: 'Node.js', since: 2020 });
    const { roles } = result.structuredContent as { roles: { company: string }[] };
    expect(roles.map((role) => role.company)).toEqual(['Northwind Health', 'Fabrikam Studios']);
  });

  it('returns a hint instead of an error when nothing matches', async () => {
    const result = await call('search_experience', { query: 'COBOL' });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({ roles: [], projects: [] });
    expect(textOf(result)).toContain('list_skills');
  });

  it('lists the companies when a role is not found', async () => {
    const result = await call('get_role', { company: 'Initech' });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('Northwind Health');
  });

  it('lists the projects when a project is not found', async () => {
    const result = await call('get_project', { name: 'Skynet' });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('Recital Planner');
  });

  it('lists the categories when a skill category is not found', async () => {
    const result = await call('list_skills', { category: 'Cooking' });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('Mobile');
  });

  it('rejects bad input', async () => {
    await expectRejected(call('search_experience', { query: '' }));
    await expectRejected(call('search_experience', { query: 'React', since: 'last year' }));
    await expectRejected(call('search_experience', { query: 'x'.repeat(101) }));
    await expectRejected(call('get_role', {}));
    await expectRejected(call('get_project', { name: 42 }));
    await expect(session.client.getPrompt({ name: 'assess-fit', arguments: {} })).rejects.toThrow();
  });
});
