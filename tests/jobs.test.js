import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { normalizeAshbyJob } from '../src/jobs/boards/ashby.js'
import { normalizeGreenhouseJob } from '../src/jobs/boards/greenhouse.js'
import { normalizeLeverPosting } from '../src/jobs/boards/lever.js'
import { screenPostings, selectCandidates } from '../src/jobs/discover.js'
import { findRejectionReason } from '../src/jobs/filters.js'
import { externalPostingSchema } from '../src/jobs/posting.js'
import { escapedHtmlToPlainText, inferWorkMode } from '../src/jobs/text.js'
import { preferencesSchema } from '../src/preferences.js'
import { EMPTY_STATE, addApplication, markSeen } from '../src/tracker/operations.js'
import { applicationInputSchema } from '../src/tracker/schema.js'

const NOW = '2026-03-10T09:00:00.000Z'
const LAST_WEEK = '2026-03-03T09:00:00.000Z'
const YESTERDAY = '2026-03-09T09:00:00.000Z'
const LAST_YEAR = '2025-03-10T09:00:00.000Z'

const toPreferences = (overrides = {}) =>
  preferencesSchema.parse({
    roles: { titlesInclude: ['backend engineer', 'software engineer'], titlesExclude: ['intern', 'staff'] },
    locations: { accept: ['Austin', 'New York'], remoteOk: true },
    companies: { blocklist: ['Initech'] },
    ...overrides,
  })

const toPosting = (overrides = {}) => ({
  source: 'greenhouse',
  externalId: '1',
  company: 'Northwind',
  title: 'Senior Backend Engineer',
  location: 'Austin, TX',
  workMode: 'unknown',
  url: 'https://jobs.example.com/northwind/1',
  applyUrl: 'https://jobs.example.com/northwind/1',
  postedAt: LAST_WEEK,
  salary: '',
  description: null,
  ...overrides,
})

const toTrackerInput = ({ company, title, url, source, location }) => ({ company, title, url, source, location })

const trackPosting = (posting) =>
  addApplication(EMPTY_STATE, applicationInputSchema.parse(toTrackerInput(posting)), { now: LAST_WEEK })

const toRepost = () => toPosting({ externalId: '9', url: 'https://boards.example.org/northwind/9' })

describe('findRejectionReason', () => {
  const preferences = toPreferences()
  const reasonFor = (overrides) => findRejectionReason(toPosting(overrides), preferences, NOW)

  it('accepts a posting that matches the title and the location', () => {
    assert.equal(reasonFor({}), null)
  })

  it('rejects a blocked company with or without a legal suffix', () => {
    assert.equal(reasonFor({ company: 'Initech, Inc.' }), 'companyBlocked')
  })

  it('rejects a title that has none of the wanted phrases', () => {
    assert.equal(reasonFor({ title: 'Account Executive' }), 'titleNotIncluded')
  })

  it('rejects an excluded title only on a whole word', () => {
    assert.equal(reasonFor({ title: 'Software Engineer Intern' }), 'titleExcluded')
    assert.equal(reasonFor({ title: 'Software Engineer, Internal Tools' }), null)
  })

  it('accepts remote work when remote is permitted and rejects other cities', () => {
    assert.equal(reasonFor({ location: 'Remote - US' }), null)
    assert.equal(reasonFor({ location: 'Berlin', workMode: 'remote' }), null)
    assert.equal(reasonFor({ location: 'Berlin' }), 'locationNotAccepted')
  })

  it('rejects remote work when remote is not permitted and no city matches', () => {
    const officeOnly = toPreferences({ locations: { accept: ['Austin'], remoteOk: false } })

    assert.equal(findRejectionReason(toPosting({ location: 'Remote' }), officeOnly, NOW), 'locationNotAccepted')
    assert.equal(findRejectionReason(toPosting(), officeOnly, NOW), null)
  })

  it('rejects an old posting and keeps a posting with no date', () => {
    assert.equal(reasonFor({ postedAt: LAST_YEAR }), 'tooOld')
    assert.equal(reasonFor({ postedAt: null }), null)
  })
})

describe('selectCandidates', () => {
  const select = (postings, { preferences = toPreferences(), trackerState = EMPTY_STATE } = {}) =>
    selectCandidates(postings, { preferences, trackerState, now: NOW })

  it('counts each rejection reason', () => {
    const { selected, counts } = select([
      toPosting(),
      toPosting({ externalId: '2', url: 'https://jobs.example.com/northwind/2', title: 'Recruiter' }),
      toPosting({ externalId: '3', url: 'https://jobs.example.com/northwind/3', location: 'Berlin' }),
    ])

    assert.equal(selected.length, 1)
    assert.equal(counts.fetched, 3)
    assert.deepEqual(counts.rejected, { titleNotIncluded: 1, locationNotAccepted: 1 })
    assert.equal(counts.candidates, 1)
  })

  it('drops a posting that the tracker knows', () => {
    const posting = toPosting()
    const { state } = trackPosting(posting)
    const { selected, counts } = select([posting], { trackerState: state })

    assert.equal(selected.length, 0)
    assert.equal(counts.alreadyKnown, 1)
  })

  it('keeps a repost of a tracked role and names the tracked application', () => {
    const { state, application } = trackPosting(toPosting())
    const { selected, counts } = select([toRepost()], { trackerState: state })

    assert.deepEqual(
      selected.map((posting) => posting.similarTo),
      [application.id],
    )
    assert.equal(counts.alreadyKnown, 0)
  })

  it('drops a repost that was dismissed', () => {
    const tracked = trackPosting(toPosting())
    const dismissal = { ...toTrackerInput(toRepost()), reason: 'repost' }
    const { state } = markSeen(tracked.state, [dismissal], { now: LAST_WEEK })
    const { selected, counts } = select([toRepost()], { trackerState: state })

    assert.equal(selected.length, 0)
    assert.equal(counts.alreadyKnown, 1)
  })

  it('keeps one copy of a posting that two sources list', () => {
    const { selected } = select([
      toPosting(),
      toPosting({ url: 'https://jobs.example.com/northwind/1?utm_source=alert' }),
    ])

    assert.equal(selected.length, 1)
  })

  it('keeps the newest postings when there are more than the limit', () => {
    const preferences = toPreferences({ limits: { maxCandidatesPerRun: 1 } })
    const { selected, counts } = select(
      [
        toPosting({ postedAt: LAST_WEEK }),
        toPosting({
          externalId: '2',
          title: 'Backend Engineer II',
          url: 'https://jobs.example.com/northwind/2',
          postedAt: YESTERDAY,
        }),
      ],
      { preferences },
    )

    assert.deepEqual(
      selected.map((posting) => posting.externalId),
      ['2'],
    )
    assert.equal(counts.overLimit, 1)
  })
})

describe('screenPostings', () => {
  it('screens postings from a connector and returns tracker input', () => {
    const postings = [
      { source: 'indeed', company: 'Northwind', title: 'Backend Engineer', url: 'https://www.indeed.com/viewjob?jk=1', location: 'Remote' },
      { source: 'indeed', company: 'Initech', title: 'Backend Engineer', url: 'https://www.indeed.com/viewjob?jk=2' },
    ].map((posting) => externalPostingSchema.parse(posting))
    const { counts, candidates } = screenPostings(postings, {
      preferences: toPreferences(),
      trackerState: EMPTY_STATE,
      now: NOW,
    })

    assert.deepEqual(counts.rejected, { companyBlocked: 1 })
    assert.deepEqual(candidates, [
      {
        postedAt: null,
        similarTo: null,
        application: {
          company: 'Northwind',
          title: 'Backend Engineer',
          url: 'https://www.indeed.com/viewjob?jk=1',
          applyUrl: '',
          source: 'indeed',
          location: 'Remote',
          workMode: 'unknown',
          salary: '',
        },
      },
    ])
  })
})

describe('board adapters', () => {
  it('normalizes a Greenhouse job', () => {
    const posting = normalizeGreenhouseJob(
      {
        id: 42,
        title: ' Backend Engineer ',
        absolute_url: 'https://boards.greenhouse.io/northwind/jobs/42',
        location: { name: 'Remote - US ' },
        first_published: '2026-03-01T10:00:00-05:00',
        company_name: 'Northwind Payments',
      },
      { board: 'northwind' },
    )

    assert.equal(posting.externalId, '42')
    assert.equal(posting.company, 'Northwind Payments')
    assert.equal(posting.title, 'Backend Engineer')
    assert.equal(posting.location, 'Remote - US')
    assert.equal(posting.workMode, 'remote')
    assert.equal(posting.description, null)
  })

  it('normalizes a Lever posting', () => {
    const posting = normalizeLeverPosting(
      {
        id: 'abc',
        text: 'Platform Engineer',
        hostedUrl: 'https://jobs.lever.co/northwind/abc',
        applyUrl: 'https://jobs.lever.co/northwind/abc/apply',
        createdAt: 1772532000000,
        workplaceType: 'hybrid',
        categories: { location: 'Austin, TX', allLocations: ['Austin, TX', 'New York, NY'] },
        descriptionPlain: 'Build the platform.',
      },
      { board: 'northwind', company: 'Northwind' },
    )

    assert.equal(posting.company, 'Northwind')
    assert.equal(posting.workMode, 'hybrid')
    assert.equal(posting.applyUrl, 'https://jobs.lever.co/northwind/abc/apply')
    assert.ok(posting.location.includes('New York, NY'))
    assert.ok(posting.description.includes('Build the platform.'))
  })

  it('normalizes an Ashby job', () => {
    const posting = normalizeAshbyJob(
      {
        id: 'xyz',
        title: 'Product Engineer',
        location: 'Remote',
        isRemote: true,
        jobUrl: 'https://jobs.ashbyhq.com/northwind/xyz',
        applyUrl: 'https://jobs.ashbyhq.com/northwind/xyz/application',
        publishedAt: '2026-03-05T00:00:00.000+00:00',
        descriptionPlain: 'Ship product.',
        compensation: { compensationTierSummary: '$150K – $190K' },
      },
      { board: 'northwind' },
    )

    assert.equal(posting.company, 'northwind')
    assert.equal(posting.workMode, 'remote')
    assert.equal(posting.salary, '$150K – $190K')
  })
})

describe('posting text', () => {
  it('turns escaped HTML into plain text', () => {
    assert.equal(
      escapedHtmlToPlainText('&lt;p&gt;Build &lt;strong&gt;APIs&lt;/strong&gt; &amp;amp; tools&lt;/p&gt;'),
      'Build APIs & tools',
    )
  })

  it('finds the work mode in free text', () => {
    assert.equal(inferWorkMode('On-site'), 'onsite')
    assert.equal(inferWorkMode('Hybrid (3 days)'), 'hybrid')
    assert.equal(inferWorkMode('Austin, TX'), 'unknown')
  })
})
