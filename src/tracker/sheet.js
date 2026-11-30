import { DateTime } from 'luxon'

const HEADER_ROW = 1
const FIRST_DATA_ROW = 2
const ALPHABET_LENGTH = 26
const CHAR_CODE_A = 65
const SHEET_DATE_FORMAT = 'yyyy-MM-dd'
const FORMULA_START = /^[=+\-@\t\r]/
const TEXT_CELL_PREFIX = "'"
const EMPTY_CELL = ''

export const USER_NOTES_HEADER = 'My notes'

const toSheetDate = (iso) => (iso ? DateTime.fromISO(iso).toLocal().toFormat(SHEET_DATE_FORMAT) : '')

export const SHEET_COLUMNS = [
  { header: 'ID', toCell: (application) => application.id },
  { header: 'Status', toCell: (application) => application.status },
  { header: 'Company', toCell: (application) => application.company },
  { header: 'Title', toCell: (application) => application.title },
  { header: 'Location', toCell: (application) => application.location },
  { header: 'Work mode', toCell: (application) => application.workMode },
  { header: 'Salary', toCell: (application) => application.salary },
  { header: 'Fit score', toCell: (application) => application.fitScore ?? '' },
  { header: 'Fit summary', toCell: (application) => application.fitSummary },
  { header: 'Source', toCell: (application) => application.source },
  { header: 'Posting URL', toCell: (application) => application.url },
  { header: 'Found', toCell: (application) => toSheetDate(application.discoveredAt) },
  { header: 'Applied', toCell: (application) => toSheetDate(application.appliedAt) },
  { header: 'Last update', toCell: (application) => toSheetDate(application.updatedAt) },
  { header: 'Next action', toCell: (application) => application.nextAction },
  { header: 'Due', toCell: (application) => application.nextActionDue },
  { header: 'Contact', toCell: (application) => application.contact },
  { header: 'Resume file', toCell: (application) => application.resumePath },
  { header: 'Agent notes', toCell: (application) => application.notes },
]

export const toColumnLetter = (index) => {
  const letter = String.fromCharCode(CHAR_CODE_A + (index % ALPHABET_LENGTH))
  const prefixIndex = Math.floor(index / ALPHABET_LENGTH) - 1
  return prefixIndex < 0 ? letter : `${toColumnLetter(prefixIndex)}${letter}`
}

const toRange = (sheetName, firstRow, lastRow, columnCount) =>
  `'${sheetName}'!A${firstRow}:${toColumnLetter(columnCount - 1)}${lastRow}`

const toTextCell = (value) =>
  typeof value === 'string' && FORMULA_START.test(value) ? `${TEXT_CELL_PREFIX}${value}` : value

export const toSheetRow = (application) => SHEET_COLUMNS.map((column) => toTextCell(column.toCell(application)))

const isPendingSync = (application) => !application.syncedAt || application.syncedAt < application.updatedAt

const groupContiguousRows = (rows) =>
  rows.reduce((groups, row) => {
    const lastGroup = groups.at(-1)
    const isContiguous = lastGroup && lastGroup.at(-1).rowNumber + 1 === row.rowNumber
    return isContiguous ? [...groups.slice(0, -1), [...lastGroup, row]] : [...groups, [row]]
  }, [])

const toHeaderUpdate = (sheetName) => {
  const headers = [...SHEET_COLUMNS.map((column) => column.header), USER_NOTES_HEADER]
  return { range: toRange(sheetName, HEADER_ROW, HEADER_ROW, headers.length), values: [headers] }
}

export const buildSheetUpdates = (state, { sheetName, isFullRewrite, now }) => {
  const rows = state.applications
    .map((application, index) => ({ application, rowNumber: index + FIRST_DATA_ROW }))
    .filter(({ application }) => isFullRewrite || isPendingSync(application))

  const rowUpdates = groupContiguousRows(rows).map((group) => ({
    range: toRange(sheetName, group[0].rowNumber, group.at(-1).rowNumber, SHEET_COLUMNS.length),
    values: group.map(({ application }) => toSheetRow(application)),
  }))

  return {
    syncToken: now,
    rowCount: rows.length,
    updates: isFullRewrite ? [toHeaderUpdate(sheetName), ...rowUpdates] : rowUpdates,
  }
}

const countSyncedRows = (applications) => applications.findLastIndex((application) => application.syncedAt) + 1

const padWithEmptyRows = (sheetIds, rowCount) => [
  ...sheetIds,
  ...Array(Math.max(0, rowCount - sheetIds.length)).fill(EMPTY_CELL),
]

export const checkSheetOrder = (state, sheetIds) => {
  const trackerIds = state.applications.map((application) => application.id)
  const expectedRows = padWithEmptyRows(sheetIds, countSyncedRows(state.applications))
  const mismatchIndex = expectedRows.findIndex((id, index) => id !== trackerIds[index])
  if (mismatchIndex < 0) return { isAligned: true, sheetRows: sheetIds.length, trackerRows: trackerIds.length }
  return {
    isAligned: false,
    row: mismatchIndex + FIRST_DATA_ROW,
    foundId: expectedRows[mismatchIndex],
    expectedId: trackerIds[mismatchIndex] ?? null,
  }
}

export const markSynced = (state, syncToken) => {
  const applications = state.applications.map((application) =>
    application.updatedAt <= syncToken ? { ...application, syncedAt: syncToken } : application,
  )
  return { state: { ...state, applications } }
}

export const toCsvRecords = (state) => [
  SHEET_COLUMNS.map((column) => column.header),
  ...state.applications.map(toSheetRow),
]
