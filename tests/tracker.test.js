import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EMPTY_STATE,
  addApplication,
  computeStats,
  findKnown,
  listApplications,
  markSeen,
  updateApplication,
} from '../src/tracker/operations.js'
import { applicationInputSchema } from '../src/tracker/schema.js'
import {
  buildSheetUpdates,
  checkSheetOrder,
  markSynced,
  toColumnLetter,
  toCsvRecords,
  toSheetRow,
} from '../src/tracker/sheet.js'

const MORNING = '2026-03-02T09:00:00.000Z'
const NOON = '2026-03-02T12:00:00.000Z'
const NEXT_WEEK = '2026-03-09T09:00:00.000Z'

const BASE_INPUT = {
  company: 'Northwind Inc.',
  title: 'Backend Engineer',
  url: 'https://jobs.example.com/northwind/123?utm_source=newsletter',
  source: 'greenhouse',
  location: 'Austin, TX',
}
const SECOND_POSTING = { title: 'Platform Engineer', url: 'https://jobs.example.com/northwind/456' }
const REPOST = { company: 'Northwind', url: 'https://boards.example.org/northwind/999' }

const toInput = (overrides = {}) => applicationInputSchema.parse({ ...BASE_INPUT, ...overrides })

const isAcceptedInput = (overrides) => applicationInputSchema.safeParse({ ...BASE_INPUT, ...overrides }).success

const addAt = (state, overrides, now = MORNING, isForced = false) =>
  addApplication(state, toInput(overrides), { now, isForced })

const hasErrorCode = (code) => (error) => error.code === code

describe('addApplication', () => {
  it('adds a shortlisted application without changing the input state', () => {
    const { state, application } = addAt(EMPTY_STATE)

    assert.equal(EMPTY_STATE.applications.length, 0)
    assert.equal(state.applications.length, 1)
    assert.equal(application.status, 'shortlisted')
    assert.equal(application.folder, `applications/${application.id}`)
    assert.deepEqual(application.history, [{ at: MORNING, status: 'shortlisted', note: 'added' }])
  })

  it('rejects the same posting when only tracking parameters are different', () => {
    const { state } = addAt(EMPTY_STATE)

    assert.throws(
      () => addAt(state, { url: 'https://www.jobs.example.com/northwind/123/?ref=linkedin' }, NOON, true),
      hasErrorCode('duplicate'),
    )
  })

  it('rejects the same role from a different URL unless it is forced', () => {
    const { state } = addAt(EMPTY_STATE)

    assert.throws(() => addAt(state, REPOST), hasErrorCode('duplicate'))
    assert.equal(addAt(state, REPOST, NOON, true).state.applications.length, 2)
  })

  it('rejects a posting that was dismissed earlier unless it is forced', () => {
    const input = toInput()
    const { state } = markSeen(EMPTY_STATE, [{ ...input, reason: 'low fit' }], { now: MORNING })

    assert.throws(() => addApplication(state, input, { now: NOON }), hasErrorCode('previously_dismissed'))
    assert.equal(addApplication(state, input, { now: NOON, isForced: true }).state.applications.length, 1)
  })

  it('starts each new application as shortlisted, also when it is forced', () => {
    const { application } = addAt(EMPTY_STATE, {}, MORNING, true)

    assert.equal(application.status, 'shortlisted')
    assert.equal(application.appliedAt, null)
    assert.equal(isAcceptedInput({ status: 'applied' }), false)
  })

  it('rejects a link that is not a web address', () => {
    assert.equal(isAcceptedInput({ url: 'javascript:alert(1)' }), false)
    assert.equal(isAcceptedInput({ url: 'file:///etc/passwd' }), false)
    assert.equal(isAcceptedInput({ url: 'jobs.example.com/northwind/123' }), false)
    assert.equal(isAcceptedInput({ applyUrl: 'javascript:alert(1)' }), false)
    assert.equal(isAcceptedInput({ applyUrl: '' }), true)
  })

  it('gives a posting in a script that is not Latin an id and its own role key', () => {
    const first = addAt(EMPTY_STATE, { company: '北風商事', title: 'バックエンドエンジニア', location: '東京' })
    const second = addAt(first.state, {
      company: '北風商事',
      title: 'データアナリスト',
      location: '東京',
      url: 'https://jobs.example.com/northwind/456',
    })

    assert.match(first.application.id, /^application-[0-9a-f]{6}$/)
    assert.notEqual(first.application.roleKey, second.application.roleKey)
  })
})

describe('findKnown', () => {
  it('reports how a tracked application was matched', () => {
    const { state, application } = addAt(EMPTY_STATE)

    assert.deepEqual(findKnown(state, { url: 'https://jobs.example.com/northwind/123' }), {
      known: true,
      where: 'applications',
      matchedBy: 'url',
      id: application.id,
      status: 'shortlisted',
    })
    assert.equal(
      findKnown(state, {
        url: 'https://other.example.com/1',
        company: 'northwind',
        title: 'Backend Engineer',
        location: 'Austin, TX',
      }).matchedBy,
      'role',
    )
  })

  it('keeps a route in the hash and ignores a plain anchor', () => {
    const plain = addAt(EMPTY_STATE)
    const routed = addAt(EMPTY_STATE, { url: 'https://careers.example.com/#/job/123' })

    assert.equal(findKnown(plain.state, { url: 'https://jobs.example.com/northwind/123#apply' }).known, true)
    assert.equal(findKnown(routed.state, { url: 'https://careers.example.com/#/job/123' }).known, true)
    assert.equal(findKnown(routed.state, { url: 'https://careers.example.com/#/job/456' }).known, false)
  })

  it('reports a dismissed repost as dismissed when its role is tracked', () => {
    const { state } = addAt(EMPTY_STATE)
    const repost = toInput(REPOST)
    const dismissed = markSeen(state, [{ ...repost, reason: 'repost' }], { now: NOON })

    assert.deepEqual(findKnown(dismissed.state, repost), { known: true, where: 'seen', reason: 'repost' })
  })

  it('lists similar roles at the same company in other locations', () => {
    const { state, application } = addAt(EMPTY_STATE)
    const result = findKnown(state, {
      url: 'https://other.example.com/2',
      company: 'Northwind',
      title: 'Backend Engineer',
      location: 'Remote',
    })

    assert.equal(result.known, false)
    assert.deepEqual(
      result.similar.map((similar) => similar.id),
      [application.id],
    )
  })
})

describe('updateApplication', () => {
  it('follows the pipeline and records each status in the history', () => {
    const added = addAt(EMPTY_STATE)
    const { id } = added.application
    const ready = updateApplication(added.state, id, { status: 'ready' }, { now: NOON, note: 'resume tailored' })
    const approved = updateApplication(ready.state, id, { status: 'approved' }, { now: NOON })
    const applied = updateApplication(approved.state, id, { status: 'applied' }, { now: NEXT_WEEK })

    assert.equal(applied.application.appliedAt, NEXT_WEEK)
    assert.deepEqual(
      applied.application.history.map((entry) => entry.status),
      ['shortlisted', 'ready', 'approved', 'applied'],
    )
    assert.equal(added.application.status, 'shortlisted')
  })

  it('rejects a jump from shortlisted to applied unless it is forced', () => {
    const { state, application } = addAt(EMPTY_STATE)

    assert.throws(
      () => updateApplication(state, application.id, { status: 'applied' }, { now: NOON }),
      hasErrorCode('invalid_transition'),
    )
    const forced = updateApplication(state, application.id, { status: 'applied' }, { now: NOON, isForced: true })
    assert.equal(forced.application.status, 'applied')
  })

  it('keeps each email thread id one time only', () => {
    const { state, application } = addAt(EMPTY_STATE)
    const first = updateApplication(state, application.id, { addEmailThreadId: 't1' }, { now: NOON })
    const second = updateApplication(first.state, application.id, { addEmailThreadId: 't1' }, { now: NOON })

    assert.deepEqual(second.application.emailThreadIds, ['t1'])
  })

  it('reports an unknown id', () => {
    assert.throws(
      () => updateApplication(EMPTY_STATE, 'missing', { status: 'ready' }, { now: NOON }),
      hasErrorCode('not_found'),
    )
  })
})

describe('listApplications and computeStats', () => {
  const buildPipeline = () => {
    const first = addAt(EMPTY_STATE)
    const second = addAt(first.state, SECOND_POSTING)
    const applied = updateApplication(
      second.state,
      first.application.id,
      { status: 'applied' },
      { now: NOON, isForced: true },
    )
    const interview = updateApplication(
      applied.state,
      first.application.id,
      { status: 'interview' },
      { now: NEXT_WEEK },
    )
    return { state: interview.state, appliedId: first.application.id, waitingId: second.application.id }
  }

  it('filters by status and by time without an update', () => {
    const { state, waitingId } = buildPipeline()

    assert.deepEqual(
      listApplications(state, { statuses: ['shortlisted'], now: NEXT_WEEK }).map((application) => application.id),
      [waitingId],
    )
    assert.deepEqual(
      listApplications(state, { staleDays: 5, now: NEXT_WEEK }).map((application) => application.id),
      [waitingId],
    )
  })

  it('counts a response for each submitted application that got one', () => {
    const { state } = buildPipeline()
    const stats = computeStats(state, { now: NEXT_WEEK })

    assert.equal(stats.total, 2)
    assert.equal(stats.byStatus.interview, 1)
    assert.equal(stats.submitted, 1)
    assert.equal(stats.responded, 1)
    assert.equal(stats.responseRatePercent, 100)
  })

  it('counts the shortlisted applications that have no score', () => {
    const first = addAt(EMPTY_STATE)
    const second = addAt(first.state, { ...SECOND_POSTING, fitScore: 82 })

    assert.equal(computeStats(second.state, { now: NOON }).shortlistedWithoutScore, 1)
  })

  it('counts an application only on the day that it entered the status', () => {
    const { state, application } = addAt(EMPTY_STATE)
    const applied = updateApplication(state, application.id, { status: 'applied' }, { now: NOON, isForced: true })
    const noted = updateApplication(
      applied.state,
      application.id,
      { status: 'applied' },
      { now: NEXT_WEEK, note: 'confirmation email arrived' },
    )

    assert.equal(computeStats(applied.state, { now: NOON }).appliedToday, 1)
    assert.equal(computeStats(noted.state, { now: NEXT_WEEK }).appliedToday, 0)
  })
})

describe('sheet mirror', () => {
  it('sends the header and all rows on a full rewrite', () => {
    const { state } = addAt(EMPTY_STATE)
    const { updates, rowCount, syncToken } = buildSheetUpdates(state, {
      sheetName: 'Applications',
      isFullRewrite: true,
      now: NOON,
    })

    assert.equal(syncToken, NOON)
    assert.equal(rowCount, 1)
    assert.equal(updates[0].range, "'Applications'!A1:T1")
    assert.equal(updates[0].values[0].at(-1), 'My notes')
    assert.equal(updates[1].range, "'Applications'!A2:S2")
  })

  it('sends only the rows that changed after the last sync', () => {
    const first = addAt(EMPTY_STATE)
    const second = addAt(first.state, SECOND_POSTING)
    const synced = markSynced(second.state, NOON)
    const changed = updateApplication(
      synced.state,
      second.application.id,
      { notes: 'Recruiter replied' },
      { now: NEXT_WEEK },
    )
    const { updates, rowCount } = buildSheetUpdates(changed.state, {
      sheetName: 'Applications',
      isFullRewrite: false,
      now: NEXT_WEEK,
    })

    assert.equal(rowCount, 1)
    assert.deepEqual(
      updates.map((update) => update.range),
      ["'Applications'!A3:S3"],
    )
  })

  it('groups adjacent rows into one range', () => {
    const first = addAt(EMPTY_STATE)
    const second = addAt(first.state, SECOND_POSTING)
    const { updates } = buildSheetUpdates(second.state, {
      sheetName: 'Applications',
      isFullRewrite: false,
      now: NOON,
    })

    assert.equal(updates.length, 1)
    assert.equal(updates[0].range, "'Applications'!A2:S3")
  })

  it('accepts a sheet that has the tracker order and fewer rows', () => {
    const first = addAt(EMPTY_STATE)
    const second = addAt(first.state, SECOND_POSTING)

    assert.deepEqual(checkSheetOrder(second.state, [first.application.id]), {
      isAligned: true,
      sheetRows: 1,
      trackerRows: 2,
    })
  })

  it('reports a synced row that the sheet does not have', () => {
    const first = addAt(EMPTY_STATE)
    const second = addAt(first.state, SECOND_POSTING)
    const synced = markSynced(second.state, NOON)

    assert.deepEqual(checkSheetOrder(synced.state, [first.application.id]), {
      isAligned: false,
      row: 3,
      foundId: '',
      expectedId: second.application.id,
    })
  })

  it('reports the first row that is out of order', () => {
    const first = addAt(EMPTY_STATE)
    const second = addAt(first.state, SECOND_POSTING)

    assert.deepEqual(checkSheetOrder(second.state, [second.application.id, first.application.id]), {
      isAligned: false,
      row: 2,
      foundId: second.application.id,
      expectedId: first.application.id,
    })
    assert.equal(checkSheetOrder(first.state, [first.application.id, '']).expectedId, null)
  })

  it('keeps posting text that starts like a formula as text', () => {
    const { application } = addAt(EMPTY_STATE, { title: '=IMPORTXML("https://example.com")', salary: '-' })
    const row = toSheetRow(application)

    assert.equal(row[3], `'=IMPORTXML("https://example.com")`)
    assert.equal(row[6], "'-")
    assert.equal(row[2], 'Northwind Inc.')
  })

  it('exports a header row and one row for each application', () => {
    const { state } = addAt(EMPTY_STATE)
    const [header, row] = toCsvRecords(state)

    assert.equal(header[0], 'ID')
    assert.equal(row[2], 'Northwind Inc.')
  })

  it('converts column indexes to letters', () => {
    assert.equal(toColumnLetter(0), 'A')
    assert.equal(toColumnLetter(25), 'Z')
    assert.equal(toColumnLetter(26), 'AA')
  })
})
