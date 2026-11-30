import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { describe, it } from 'node:test'
import { preferencesSchema } from '../src/preferences.js'
import { findFactViolations } from '../src/resume/factGuard.js'
import { letterSchema, resumeSchema } from '../src/resume/schema.js'

const master = resumeSchema.parse(
  JSON.parse(await fs.readFile(new URL('./fixtures/resume.json', import.meta.url), 'utf8')),
)

const rulesFor = (tailored) => findFactViolations(master, tailored).map((violation) => violation.rule)

const valuesFor = (tailored) => findFactViolations(master, tailored).map((violation) => violation.value)

const withFirstJob = (changes) => ({
  ...master,
  work: master.work.map((job, index) => (index === 0 ? { ...job, ...changes } : job)),
})

const withBasics = (changes) => ({ ...master, basics: { ...master.basics, ...changes } })

describe('findFactViolations', () => {
  it('accepts the master resume itself', () => {
    assert.deepEqual(findFactViolations(master, master), [])
  })

  it('accepts new order, removed items, and regrouped skills', () => {
    const tailored = {
      ...withFirstJob({ highlights: [...master.work[0].highlights].reverse().slice(0, 2) }),
      skills: [{ name: 'Languages', keywords: ['Go', 'PostgreSQL', 'GitHub Actions'] }],
      projects: [],
      languages: [],
    }

    assert.deepEqual(findFactViolations(master, tailored), [])
  })

  it('reports a changed identity', () => {
    assert.deepEqual(rulesFor(withBasics({ name: 'J. Example', email: 'other@example.com' })), [
      'nameChanged',
      'emailChanged',
    ])
  })

  it('accepts a phone number in a different format', () => {
    assert.deepEqual(rulesFor(withBasics({ phone: '+1 (555) 010-0199' })), [])
  })

  it('accepts a headline that is one of the job titles and reports an invented one', () => {
    assert.deepEqual(rulesFor(withBasics({ label: 'Senior Software Engineer' })), [])
    assert.deepEqual(rulesFor(withBasics({ label: '' })), [])
    assert.deepEqual(rulesFor(withBasics({ label: 'Chief Technology Officer' })), ['labelChanged'])
  })

  it('reports a changed location and changed links', () => {
    const tailored = {
      ...withBasics({
        url: 'https://another-person.example.net',
        location: { ...master.basics.location, city: 'Seattle' },
        profiles: [{ ...master.basics.profiles[0], url: 'https://www.linkedin.com/in/another-person' }],
      }),
      projects: [{ ...master.projects[0], url: 'https://github.com/another-person/ledger-lint' }],
    }

    assert.deepEqual(findFactViolations(master, tailored), [
      { rule: 'linkChanged', where: 'basics.url', value: 'https://another-person.example.net' },
      { rule: 'locationChanged', where: 'basics.location.city', value: 'Seattle' },
      { rule: 'linkChanged', where: 'basics.profiles[0]', value: 'https://www.linkedin.com/in/another-person' },
      { rule: 'linkChanged', where: 'projects[0]', value: 'https://github.com/another-person/ledger-lint' },
    ])
  })

  it('accepts removed links and a removed location', () => {
    const tailored = {
      ...withBasics({
        url: '',
        location: { ...master.basics.location, city: '', region: '', countryCode: '' },
        profiles: [],
      }),
      projects: [{ ...master.projects[0], url: '' }],
    }

    assert.deepEqual(findFactViolations(master, tailored), [])
  })

  it('reports a changed job title, changed dates, and an invented employer', () => {
    assert.deepEqual(rulesFor(withFirstJob({ position: 'Staff Software Engineer' })), ['jobTitleChanged'])
    assert.deepEqual(rulesFor(withFirstJob({ endDate: '2025-01' })), ['jobDatesChanged'])
    assert.deepEqual(rulesFor(withFirstJob({ name: 'Globex' })), ['unknownJob'])
    assert.deepEqual(rulesFor(withFirstJob({ startDate: '2020-03' })), ['unknownJob'])
  })

  it('reports a skill that the master resume does not contain', () => {
    const tailored = { ...master, skills: [{ name: 'Languages', keywords: ['Go', 'Rust', 'Java'] }] }

    assert.deepEqual(valuesFor(tailored), ['Rust', 'Java'])
  })

  it('reports a skill group that the master resume does not have', () => {
    const tailored = { ...master, skills: [{ name: 'Machine Learning', keywords: ['Python'] }] }

    assert.deepEqual(findFactViolations(master, tailored), [
      { rule: 'unknownSkillGroup', where: 'skills[0]', value: 'Machine Learning' },
    ])
  })

  it('reports a named term that the master resume does not contain', () => {
    const tailored = withBasics({ summary: 'Backend engineer with a PhD. Built payment services in Rust and C++.' })

    assert.deepEqual(findFactViolations(master, tailored), [
      { rule: 'unknownTerm', where: 'summary or highlights', value: 'PhD' },
      { rule: 'unknownTerm', where: 'summary or highlights', value: 'Rust' },
      { rule: 'unknownTerm', where: 'summary or highlights', value: 'C++' },
    ])
  })

  it('accepts a known term in the plural, at a sentence start, and after the pronoun I', () => {
    const tailored = withBasics({ summary: 'Engineer who builds APIs. Services that I own run on Kubernetes.' })

    assert.deepEqual(findFactViolations(master, tailored), [])
  })

  it('reports a number that the master resume does not contain', () => {
    const tailored = withFirstJob({ highlights: ['Reduced p99 API latency from 900 ms to 95 ms.'] })

    assert.deepEqual(findFactViolations(master, tailored), [
      { rule: 'unknownNumber', where: 'summary or highlights', value: '95' },
    ])
  })

  it('does not take digits from the phone number or from inside a word as known numbers', () => {
    const tailored = withFirstJob({ highlights: ['Kept 99% uptime for 555 customers.'] })

    assert.deepEqual(valuesFor(tailored), ['99', '555'])
  })

  it('reports changed education, certificates, languages, and projects', () => {
    const tailored = {
      ...master,
      education: [{ ...master.education[0], studyType: 'MSc' }],
      certificates: [{ ...master.certificates[0], name: 'AWS Certified Solutions Architect - Professional' }],
      languages: [{ language: 'Spanish', fluency: 'Native' }],
      projects: [{ ...master.projects[0], name: 'ledger-pro' }],
    }

    assert.deepEqual(rulesFor(tailored), [
      'educationChanged',
      'certificateChanged',
      'languageChanged',
      'unknownProject',
    ])
  })
})

describe('schemas', () => {
  it('rejects a resume date that is not a year, a month, or a day', () => {
    const broken = withFirstJob({ startDate: 'March 2022' })

    assert.equal(resumeSchema.safeParse(broken).success, false)
  })

  it('rejects a resume link that is not a web address', () => {
    assert.equal(resumeSchema.safeParse(withBasics({ url: 'javascript:alert(1)' })).success, false)
    assert.equal(resumeSchema.safeParse(withBasics({ url: '' })).success, true)
  })

  it('fills the letter closing and requires one paragraph', () => {
    assert.equal(letterSchema.parse({ greeting: 'Dear team,', paragraphs: ['Hello.'] }).closing, 'Sincerely,')
    assert.equal(letterSchema.safeParse({ greeting: 'Dear team,', paragraphs: [] }).success, false)
  })

  it('gives safe defaults for empty preferences', () => {
    const preferences = preferencesSchema.parse({})

    assert.equal(preferences.confirmEachSubmission, true)
    assert.equal(preferences.fit.minimumScore, 70)
    assert.equal(preferences.sources.companyBoards.length, 0)
    assert.equal(preferences.useQuickApply, false)
    assert.deepEqual(preferences.sources.linkedinSearch, { enabled: false, maxSearchesPerRun: 3, maxResultsPerSearch: 25 })
  })

  it('accepts the LinkedIn search settings and rejects a limit of zero', () => {
    const preferences = preferencesSchema.parse({ sources: { linkedinSearch: { enabled: true, maxSearchesPerRun: 2 } } })

    assert.deepEqual(preferences.sources.linkedinSearch, { enabled: true, maxSearchesPerRun: 2, maxResultsPerSearch: 25 })
    assert.equal(preferencesSchema.safeParse({ sources: { linkedinSearch: { maxResultsPerSearch: 0 } } }).success, false)
  })

  it('rejects an unknown preference key and a bad schedule', () => {
    assert.equal(preferencesSchema.safeParse({ fit: { minimumScor: 80 } }).success, false)
    assert.equal(preferencesSchema.safeParse({ schedule: { dailyRun: 'every morning' } }).success, false)
  })
})
