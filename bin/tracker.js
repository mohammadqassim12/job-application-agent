#!/usr/bin/env node
import fs from 'node:fs/promises'
import path from 'node:path'
import { stringify } from 'csv-stringify/sync'
import { DateTime } from 'luxon'
import { z } from 'zod'
import { nowUtc, readJsonInput, requireArgument, runCli } from '../src/cli.js'
import { AgentError } from '../src/errors.js'
import { privatePath } from '../src/paths.js'
import {
  addApplication,
  computeStats,
  findKnown,
  getApplication,
  listApplications,
  markSeen,
  updateApplication,
} from '../src/tracker/operations.js'
import {
  applicationInputSchema,
  applicationPatchSchema,
  knownQuerySchema,
  seenInputSchema,
} from '../src/tracker/schema.js'
import { buildSheetUpdates, checkSheetOrder, markSynced, toCsvRecords } from '../src/tracker/sheet.js'
import { readState, updateState } from '../src/tracker/store.js'

const TRACKER_FILE = privatePath('tracker.json')
const DEFAULT_CSV_FILE = privatePath('tracker.csv')
const POSTING_FILE_NAME = 'job.md'
const SUMMARY_FIELDS = [
  'id',
  'status',
  'company',
  'title',
  'location',
  'fitScore',
  'nextAction',
  'nextActionDue',
  'updatedAt',
]

const OPTIONS = {
  file: { type: 'string' },
  status: { type: 'string' },
  note: { type: 'string' },
  force: { type: 'boolean', default: false },
  full: { type: 'boolean', default: false },
  all: { type: 'boolean', default: false },
  'stale-days': { type: 'string' },
  url: { type: 'string' },
  company: { type: 'string' },
  title: { type: 'string' },
  location: { type: 'string' },
  sheet: { type: 'string', default: 'Applications' },
  token: { type: 'string' },
  out: { type: 'string' },
}

const toSummary = (application) => Object.fromEntries(SUMMARY_FIELDS.map((field) => [field, application[field]]))

const withAbsoluteFolder = (application) => ({ ...application, folder: privatePath(application.folder) })

const savePosting = async (application, descriptionFile) => {
  const folder = privatePath(application.folder)
  await fs.mkdir(folder, { recursive: true })
  if (descriptionFile) await fs.copyFile(descriptionFile, path.join(folder, POSTING_FILE_NAME))
  return folder
}

const add = async ({ values }) => {
  const input = applicationInputSchema.parse(await readJsonInput(values.file))
  if (input.descriptionFile) await fs.access(input.descriptionFile)
  const { application } = await updateState(TRACKER_FILE, (state) =>
    addApplication(state, input, { now: nowUtc(), isForced: values.force }),
  )
  const folder = await savePosting(application, input.descriptionFile)
  return { id: application.id, status: application.status, folder }
}

const update = async ({ values, args: [id] }) => {
  requireArgument(id, 'application id')
  const filePatch = values.file ? await readJsonInput(values.file) : {}
  const statusPatch = values.status ? { status: values.status } : {}
  const patch = applicationPatchSchema.parse({ ...filePatch, ...statusPatch })
  const { application } = await updateState(TRACKER_FILE, (state) =>
    updateApplication(state, id, patch, { now: nowUtc(), note: values.note, isForced: values.force }),
  )
  return { application: toSummary(application) }
}

const get = async ({ args: [id] }) => {
  requireArgument(id, 'application id')
  const application = withAbsoluteFolder(getApplication(await readState(TRACKER_FILE), id))
  return { application, folder: application.folder }
}

const list = async ({ values }) => {
  const statuses = values.status ? values.status.split(',') : []
  const staleDays = values['stale-days'] ? z.coerce.number().int().min(0).parse(values['stale-days']) : null
  const applications = listApplications(await readState(TRACKER_FILE), { statuses, staleDays, now: nowUtc() })
  return {
    count: applications.length,
    applications: applications.map(values.full ? withAbsoluteFolder : toSummary),
  }
}

const known = async ({ values: { url, company, title, location } }) => {
  const query = knownQuerySchema.parse({ url, company, title, location })
  return findKnown(await readState(TRACKER_FILE), query)
}

const seen = async ({ values }) => {
  const entries = z.array(seenInputSchema).parse([await readJsonInput(values.file)].flat())
  const { marked } = await updateState(TRACKER_FILE, (state) => markSeen(state, entries, { now: nowUtc() }))
  return { marked }
}

const stats = async () => computeStats(await readState(TRACKER_FILE), { now: nowUtc() })

const sheetUpdates = async ({ values }) =>
  buildSheetUpdates(await readState(TRACKER_FILE), {
    sheetName: values.sheet,
    isFullRewrite: values.all,
    now: nowUtc(),
  })

const sheetIdColumnSchema = z.array(
  z.union([z.string(), z.array(z.string()).transform((row) => row[0] ?? '')]),
)

const sheetCheck = async ({ values }) => {
  const sheetIds = sheetIdColumnSchema.parse(await readJsonInput(values.file))
  return checkSheetOrder(await readState(TRACKER_FILE), sheetIds)
}

const syncTokenSchema = z.iso.datetime().transform((value) => DateTime.fromISO(value).toUTC().toISO())

const sheetSynced = async ({ values }) => {
  const syncToken = syncTokenSchema.parse(requireArgument(values.token, '--token <syncToken>'))
  if (syncToken > nowUtc()) {
    throw new AgentError('invalid_token', 'This token is later than the current time. Use the syncToken from sheet-updates.')
  }
  await updateState(TRACKER_FILE, (state) => markSynced(state, syncToken))
  return { syncedThrough: syncToken }
}

const exportCsv = async ({ values }) => {
  const file = values.out ?? DEFAULT_CSV_FILE
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, stringify(toCsvRecords(await readState(TRACKER_FILE))))
  return { file }
}

await runCli({
  options: OPTIONS,
  commands: {
    add,
    update,
    get,
    list,
    known,
    seen,
    stats,
    'sheet-check': sheetCheck,
    'sheet-updates': sheetUpdates,
    'sheet-synced': sheetSynced,
    'export-csv': exportCsv,
  },
})
