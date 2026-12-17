import { describe, expect, it } from 'vitest';
import { loadResume, ResumeSchema } from '../src/data.js';
import { findPrivateFields } from '../src/private.js';
import { createMatcher, getProfile, searchExperience } from '../src/resume.js';
import { findUnknownSkillRefs, normalize } from '../src/skill-refs.js';
import { fixtureResume } from './helpers.js';

const fixture = ResumeSchema.parse({
  basics: { name: 'Test Person' },
  work: [
    {
      name: 'Acme',
      position: 'Engineer',
      startDate: '2020-01',
      highlights: ['Wrote JavaScript services', 'Ported a C++ library to Rust'],
      skills: ['node'],
    },
    {
      name: 'Globex',
      position: 'Java Developer',
      startDate: '2015-01',
      endDate: '2019-12',
      highlights: ['Maintained Spring services'],
    },
  ],
  skills: [{ id: 'node', name: 'Node.js', keywords: ['nodejs'] }],
});

const companies = (query: string, since?: number) =>
  searchExperience(fixture, query, since).roles.map((role) => role.company);

describe('normalize', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalize('Node.js')).toBe('nodejs');
    expect(normalize('Résumé')).toBe('resume');
    expect(normalize('C++')).toBe('c++');
  });
});

describe('findUnknownSkillRefs', () => {
  it('reports each reference that is not a skill id or name, with where it is', () => {
    const found = findUnknownSkillRefs({
      skills: [{ id: 'postgres', name: 'PostgreSQL' }],
      work: [{ skills: ['Postgres', 'postgress'] }],
      projects: [{ skills: ['PostgreSQL'] }, { skills: ['redis'] }],
    });
    expect(found.map(({ path, ref }) => ({ path, ref }))).toEqual([
      { path: ['work', 0, 'skills', 1], ref: 'postgress' },
      { path: ['projects', 1, 'skills', 0], ref: 'redis' },
    ]);
  });

  it('skips raw JSON that is the wrong shape instead of throwing', () => {
    expect(findUnknownSkillRefs({ skills: 'none', work: [null, { skills: [42] }] })).toEqual([]);
  });
});

describe('createMatcher', () => {
  it('matches whole phrases only', () => {
    const java = createMatcher('java');
    expect(java('Java Developer')).toBe(true);
    expect(java('JavaScript')).toBe(false);
  });

  it('matches terms that differ only in punctuation', () => {
    expect(createMatcher('nodejs')('Node.js')).toBe(true);
    expect(createMatcher('react native')('React  Native')).toBe(true);
  });

  it('tells C from C++ and C#', () => {
    const c = createMatcher('C');
    expect(c('Ported a C++ library')).toBe(false);
    expect(c('Wrote C# services')).toBe(false);
    expect(c('Wrote firmware in C.')).toBe(true);
    expect(createMatcher('C#')('Wrote C# services')).toBe(true);
  });

  it('matches plurals, but not for short words', () => {
    expect(createMatcher('REST API')('Built REST APIs in Node.js')).toBe(true);
    expect(createMatcher('CS')('HTML and CSS')).toBe(false);
    expect(createMatcher('IO')('an iOS app')).toBe(false);
  });

  it('treats hyphens and spaces alike', () => {
    expect(createMatcher('full stack')('Full-Stack Engineer')).toBe(true);
    expect(createMatcher('react-native')('Shipped a React Native app')).toBe(true);
    expect(createMatcher('-')('end-to-end')).toBe(false);
  });

  it('copes with regex characters in the query', () => {
    expect(createMatcher('C++')('Ported a C++ library')).toBe(true);
    expect(createMatcher('(')('anything')).toBe(false);
  });
});

describe('searchExperience', () => {
  it('finds roles through their skills', () => {
    expect(companies('nodejs')).toEqual(['Acme']);
  });

  it('does not confuse Java with JavaScript', () => {
    expect(companies('Java')).toEqual(['Globex']);
  });

  it('filters by end year, treating ongoing roles as current', () => {
    expect(companies('services', 2020)).toEqual(['Acme']);
    expect(companies('services')).toEqual(['Acme', 'Globex']);
  });
});

describe('searchExperience evidence', () => {
  const search = (query: string, since?: number) => searchExperience(fixtureResume, query, since);
  const bullets = (query: string, company: string) =>
    search(query).roles.find((role) => role.company === company)?.highlights;

  it('finds bullets that use the full name of a matched skill', () => {
    expect(bullets('Postgres', 'Fabrikam Studios')).toEqual([
      expect.stringContaining('PostgreSQL'),
    ]);
  });

  it('shows no bullets when only the skills list matched', () => {
    expect(bullets('Postgres', 'Northwind Health')).toEqual([]);
  });

  it('shows every bullet when the job title matches', () => {
    expect(bullets('mobile', 'Northwind Health')).toEqual(fixtureResume.work[0]?.highlights);
  });

  it('covers education', () => {
    expect(search('Computer Science').education).toHaveLength(1);
    expect(getProfile(fixtureResume).education).toHaveLength(1);
  });

  it('points to older entries when `since` hides every match', () => {
    const result = search('JavaScript', 2020);
    expect(result.roles).toEqual([]);
    expect(result.hint).toContain('Contoso Logistics');
  });
});

describe('findPrivateFields', () => {
  it.each([
    '503-555-0100',
    '(503) 555-0100',
    'Text me at 5035550100.',
    '1.503.555.0100',
    '+1 503 555 0100',
    '+44 (0)20 7946 0958',
    '020 7946 0958',
    '07700 900123',
    '06 12 34 56 78',
  ])('spots the phone number in "%s"', (text) => {
    expect(findPrivateFields({ basics: { custom: { preferredContact: text } } })).toEqual([
      'basics.custom.preferredContact',
    ]);
  });

  it.each([
    '2016-06',
    '2016-06-01 to 2018-12-31',
    'Led a team of 12 (2019-2022)',
    'C++11 (2014-2018)',
    'Grew revenue from $1,200,000 to $3,500,000',
    'Served 1000000000 requests a day',
    'ISBN 978-3-16-148410-0',
    'https://example.com/posts/5035550100',
  ])('leaves "%s" alone', (text) => {
    expect(findPrivateFields({ work: [{ highlights: [text] }] })).toEqual([]);
  });

  it('spots private fields at any depth', () => {
    const raw = { basics: { location: { postalCode: '97201' } }, work: [{ address: '1 Main St' }] };
    expect(findPrivateFields(raw)).toEqual(['basics.location.postalCode', 'work[0].address']);
  });
});

describe('loadResume', () => {
  it('refuses a phone number or street address', () => {
    expect(() => loadResume({ basics: { name: 'X', phone: '555-0100' } })).toThrow(/basics\.phone/);
    expect(() => loadResume({ basics: { name: 'X', location: { address: '1 Main St' } } })).toThrow(
      /basics\.location\.address/,
    );
  });

  it('rejects a skill reference that is not in the skills list', () => {
    const withSkill = (ref: string) => ({
      basics: { name: 'X' },
      work: [{ name: 'A', position: 'B', startDate: '2020', skills: [ref] }],
      skills: [{ id: 'postgres', name: 'PostgreSQL' }],
    });
    expect(() => loadResume(withSkill('postgress'))).toThrow(/postgress/);
    expect(() => loadResume(withSkill('postgres'))).not.toThrow();
    expect(() => loadResume(withSkill('PostgreSQL'))).not.toThrow();
  });

  it('rejects malformed dates', () => {
    expect(() =>
      loadResume({
        basics: { name: 'X' },
        work: [{ name: 'A', position: 'B', startDate: 'March 2020' }],
      }),
    ).toThrow();
  });
});
