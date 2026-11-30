import fs from 'node:fs/promises'
import path from 'node:path'
import { DateTime } from 'luxon'
import slugify from 'slugify'
import { findKnown } from '../tracker/operations.js'
import { toUrlKey } from '../tracker/keys.js'
import { ashby } from './boards/ashby.js'
import { greenhouse } from './boards/greenhouse.js'
import { lever } from './boards/lever.js'
import { findRejectionReason } from './filters.js'
import { HTTP_NOT_FOUND } from './http.js'
import { toApplicationInput } from './posting.js'

export const BOARD_ADAPTERS = { greenhouse, lever, ashby }

const toUtcIso = (value) => {
  const date = DateTime.fromISO(value ?? '')
  return date.isValid ? date.toUTC().toISO() : null
}

const listBoard = async (boardConfig) => {
  try {
    const postings = await BOARD_ADAPTERS[boardConfig.ats].listPostings(boardConfig)
    return { postings: postings.map((posting) => ({ ...posting, postedAt: toUtcIso(posting.postedAt), boardConfig })) }
  } catch (error) {
    return { postings: [], failure: { ats: boardConfig.ats, board: boardConfig.board, message: error.message } }
  }
}

const countBy = (values) =>
  values.reduce((counts, value) => ({ ...counts, [value]: (counts[value] ?? 0) + 1 }), {})

const dropRepeatedUrls = (postings) => [
  ...new Map(postings.map((posting) => [toUrlKey(posting.url), posting])).values(),
]

const byNewestFirst = (first, second) => (second.postedAt ?? '').localeCompare(first.postedAt ?? '')

const isTrackedRole = (known) => known.where === 'applications' && known.matchedBy === 'role'

const toPostingDocument = (posting, description) =>
  [
    `# ${posting.title}`,
    '',
    `- Company: ${posting.company}`,
    `- Location: ${posting.location || 'not stated'}`,
    `- Work mode: ${posting.workMode}`,
    `- Salary: ${posting.salary || 'not stated'}`,
    `- Posted: ${posting.postedAt ?? 'not stated'}`,
    `- URL: ${posting.url}`,
    '',
    description,
    '',
  ].join('\n')

const savePostingDocument = async (posting, cacheDir) => {
  const description = await BOARD_ADAPTERS[posting.source].describePosting(posting.boardConfig, posting)
  const fileName = `${slugify(`${posting.source} ${posting.boardConfig.board} ${posting.externalId}`, { strict: true })}.md`
  const file = path.join(cacheDir, fileName)
  await fs.writeFile(file, toPostingDocument(posting, description))
  return file
}

const toCandidate = async (posting, cacheDir) => {
  try {
    return {
      candidate: {
        postedAt: posting.postedAt,
        similarTo: posting.similarTo,
        application: {
          ...toApplicationInput(posting),
          descriptionFile: await savePostingDocument(posting, cacheDir),
        },
      },
    }
  } catch (error) {
    return { failure: { ats: posting.source, board: posting.boardConfig.board, url: posting.url, message: error.message } }
  }
}

export const selectCandidates = (postings, { preferences, trackerState, now }) => {
  const reviewed = postings.map((posting) => ({
    posting,
    rejection: findRejectionReason(posting, preferences, now),
  }))
  const matching = reviewed.filter(({ rejection }) => !rejection).map(({ posting }) => posting)
  const open = dropRepeatedUrls(matching)
    .map((posting) => ({ posting, known: findKnown(trackerState, posting) }))
    .filter(({ known }) => !known.known || isTrackedRole(known))
    .map(({ posting, known }) => ({ ...posting, similarTo: isTrackedRole(known) ? known.id : null }))
  const selected = open.toSorted(byNewestFirst).slice(0, preferences.limits.maxCandidatesPerRun)

  return {
    selected,
    counts: {
      fetched: postings.length,
      rejected: countBy(reviewed.filter(({ rejection }) => rejection).map(({ rejection }) => rejection)),
      alreadyKnown: matching.length - open.length,
      overLimit: open.length - selected.length,
      candidates: selected.length,
    },
  }
}

export const discoverBoardPostings = async ({ preferences, trackerState, now, cacheDir }) => {
  const boards = await Promise.all(preferences.sources.companyBoards.map(listBoard))
  const postings = boards.flatMap((board) => board.postings)
  const { selected, counts } = selectCandidates(postings, { preferences, trackerState, now })

  await fs.mkdir(cacheDir, { recursive: true })
  const outcomes = [...boards, ...(await Promise.all(selected.map((posting) => toCandidate(posting, cacheDir))))]

  return {
    counts,
    failures: outcomes.flatMap((outcome) => (outcome.failure ? [outcome.failure] : [])),
    candidates: outcomes.flatMap((outcome) => (outcome.candidate ? [outcome.candidate] : [])),
  }
}

export const screenPostings = (postings, { preferences, trackerState, now }) => {
  const dated = postings.map((posting) => ({ ...posting, postedAt: toUtcIso(posting.postedAt) }))
  const { selected, counts } = selectCandidates(dated, { preferences, trackerState, now })
  return {
    counts,
    candidates: selected.map((posting) => ({
      postedAt: posting.postedAt,
      similarTo: posting.similarTo,
      application: toApplicationInput(posting),
    })),
  }
}

const toBoardGuesses = (companyName) => {
  const words = companyName.toLowerCase().match(/[a-z0-9]+/g) ?? []
  return [...new Set([words.join(''), words.join('-')])].filter(Boolean)
}

const probeBoard = async (ats, board) => {
  try {
    const postings = await BOARD_ADAPTERS[ats].listPostings({ ats, board })
    return { ats, board, isFound: true, openPostings: postings.length }
  } catch (error) {
    if (error.details?.httpStatus === HTTP_NOT_FOUND) return { ats, board, isFound: false }
    return { ats, board, isFound: false, message: error.message }
  }
}

export const probeCompany = async (companyName) => {
  const attempts = Object.keys(BOARD_ADAPTERS).flatMap((ats) =>
    toBoardGuesses(companyName).map((board) => probeBoard(ats, board)),
  )
  const results = await Promise.all(attempts)
  return {
    found: results.filter((result) => result.isFound),
    errors: results.filter((result) => result.message),
  }
}
