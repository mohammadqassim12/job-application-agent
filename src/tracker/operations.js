import path from 'node:path'
import { DateTime } from 'luxon'
import { AgentError } from '../errors.js'
import { toApplicationId, toCompanyKey, toRoleKey, toTitleKey, toUrlKey } from './keys.js'
import { ALLOWED_TRANSITIONS, RESPONSE_STATUSES, STATUSES } from './schema.js'

export const EMPTY_STATE = { version: 1, applications: [], seen: {} }

const INITIAL_STATUS = 'shortlisted'
const PERCENT = 100

const hasRole = ({ company, title }) => Boolean(company && title)

const isSameDay = (iso, now) => DateTime.fromISO(iso).toLocal().hasSame(DateTime.fromISO(now).toLocal(), 'day')

const findApplication = (state, id) => {
  const application = state.applications.find((candidate) => candidate.id === id)
  if (!application) throw new AgentError('not_found', `No application with id ${id}`)
  return application
}

const findSimilar = (state, { company, title }) =>
  state.applications
    .filter(
      (application) =>
        toCompanyKey(application.company) === toCompanyKey(company) &&
        toTitleKey(application.title) === toTitleKey(title),
    )
    .map(({ id, title: similarTitle, location, status }) => ({ id, title: similarTitle, location, status }))

const toTrackedMatch = (application, matchedBy) => ({
  known: true,
  where: 'applications',
  matchedBy,
  id: application.id,
  status: application.status,
})

const toDismissedMatch = (seenEntry) => ({ known: true, where: 'seen', reason: seenEntry.reason })

export const findKnown = (state, query) => {
  const urlKey = toUrlKey(query.url)
  const roleKey = hasRole(query) ? toRoleKey(query) : null

  const samePosting = state.applications.find((application) => application.urlKey === urlKey)
  if (samePosting) return toTrackedMatch(samePosting, 'url')

  const dismissedPosting = state.seen[urlKey]
  if (dismissedPosting) return toDismissedMatch(dismissedPosting)

  const sameRole = roleKey && state.applications.find((application) => application.roleKey === roleKey)
  if (sameRole) return toTrackedMatch(sameRole, 'role')

  const dismissedRole = roleKey && Object.values(state.seen).find((entry) => entry.roleKey === roleKey)
  if (dismissedRole) return toDismissedMatch(dismissedRole)

  return { known: false, similar: hasRole(query) ? findSimilar(state, query) : [] }
}

const assertCanAdd = (state, input, isForced) => {
  const known = findKnown(state, input)
  const isSamePosting = known.where === 'applications' && known.matchedBy === 'url'
  const isSameRole = known.where === 'applications' && known.matchedBy === 'role'
  if (isSamePosting || (isSameRole && !isForced)) {
    throw new AgentError('duplicate', `Already tracked as ${known.id} (same ${known.matchedBy})`, {
      existingId: known.id,
      matchedBy: known.matchedBy,
    })
  }
  if (known.where === 'seen' && !isForced) {
    throw new AgentError('previously_dismissed', `Dismissed earlier: ${known.reason}`, { reason: known.reason })
  }
}

export const addApplication = (state, input, { now, isForced = false }) => {
  assertCanAdd(state, input, isForced)

  const { descriptionFile, ...fields } = input
  const id = toApplicationId(input)
  const application = {
    id,
    urlKey: toUrlKey(input.url),
    roleKey: toRoleKey(input),
    folder: path.posix.join('applications', id),
    ...fields,
    status: INITIAL_STATUS,
    emailThreadIds: [],
    discoveredAt: now,
    appliedAt: null,
    updatedAt: now,
    syncedAt: null,
    history: [{ at: now, status: INITIAL_STATUS, note: 'added' }],
  }

  return { state: { ...state, applications: [...state.applications, application] }, application }
}

const assertCanTransition = (from, to, isForced) => {
  if (isForced || from === to) return
  const allowed = ALLOWED_TRANSITIONS[from]
  if (allowed.includes(to)) return
  throw new AgentError('invalid_transition', `Cannot move from ${from} to ${to}`, { from, to, allowed })
}

export const updateApplication = (state, id, patch, { now, note = '', isForced = false }) => {
  const current = findApplication(state, id)
  const { addEmailThreadId, ...fields } = patch
  const status = fields.status ?? current.status
  assertCanTransition(current.status, status, isForced)

  const hasStatusChange = status !== current.status
  const emailThreadIds = addEmailThreadId
    ? [...new Set([...current.emailThreadIds, addEmailThreadId])]
    : current.emailThreadIds
  const history = hasStatusChange || note ? [...current.history, { at: now, status, note }] : current.history

  const application = {
    ...current,
    ...fields,
    emailThreadIds,
    appliedAt: status === 'applied' && !current.appliedAt ? now : current.appliedAt,
    updatedAt: now,
    history,
  }

  return {
    state: {
      ...state,
      applications: state.applications.map((candidate) => (candidate.id === id ? application : candidate)),
    },
    application,
  }
}

export const markSeen = (state, entries, { now }) => {
  const additions = Object.fromEntries(
    entries.map(({ url, company, title, location, reason }) => [
      toUrlKey(url),
      { roleKey: toRoleKey({ company, title, location }), company, title, reason, at: now },
    ]),
  )
  return { state: { ...state, seen: { ...state.seen, ...additions } }, marked: entries.length }
}

export const getApplication = findApplication

export const listApplications = (state, { statuses = [], staleDays = null, now }) => {
  const staleBefore = staleDays === null ? null : DateTime.fromISO(now).minus({ days: staleDays }).toUTC().toISO()
  return state.applications
    .filter((application) => statuses.length === 0 || statuses.includes(application.status))
    .filter((application) => staleBefore === null || application.updatedAt <= staleBefore)
}

const hasEnteredStatusToday = ({ history }, status, now) =>
  history.some(
    (entry, index) => entry.status === status && history[index - 1]?.status !== status && isSameDay(entry.at, now),
  )

const countEnteredToday = (applications, status, now) =>
  applications.filter((application) => hasEnteredStatusToday(application, status, now)).length

const isShortlistedWithoutScore = ({ status, fitScore }) => status === INITIAL_STATUS && fitScore === null

export const computeStats = (state, { now }) => {
  const { applications } = state
  const byStatus = Object.fromEntries(
    STATUSES.map((status) => [status, applications.filter((application) => application.status === status).length]),
  )
  const submitted = applications.filter((application) => application.appliedAt)
  const responded = submitted.filter((application) =>
    application.history.some((entry) => RESPONSE_STATUSES.includes(entry.status)),
  )

  return {
    total: applications.length,
    dismissed: Object.keys(state.seen).length,
    byStatus,
    shortlistedWithoutScore: applications.filter(isShortlistedWithoutScore).length,
    preparedToday: countEnteredToday(applications, 'ready', now),
    appliedToday: countEnteredToday(applications, 'applied', now),
    submitted: submitted.length,
    responded: responded.length,
    responseRatePercent: submitted.length === 0 ? null : Math.round((responded.length / submitted.length) * PERCENT),
  }
}
