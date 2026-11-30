import { DateTime } from 'luxon'
import { hasPhrase } from '../phrases.js'
import { toCompanyKey } from '../tracker/keys.js'

const isBlockedCompany = (company, blocklist) =>
  blocklist.some((blocked) => toCompanyKey(blocked) === toCompanyKey(company))

const isRemote = ({ workMode, location }) => workMode === 'remote' || hasPhrase(location, ['remote'])

const isAcceptedLocation = (posting, { accept, remoteOk }) => {
  if (remoteOk && isRemote(posting)) return true
  if (accept.length === 0) return remoteOk || !isRemote(posting)
  if (!posting.location) return true
  return hasPhrase(posting.location, accept)
}

const isTooOld = (postedAt, maxAgeDays, now) => {
  const posted = DateTime.fromISO(postedAt ?? '')
  if (!posted.isValid) return false
  return posted < DateTime.fromISO(now).minus({ days: maxAgeDays })
}

export const findRejectionReason = (posting, preferences, now) => {
  const { roles, locations, companies, limits } = preferences
  if (isBlockedCompany(posting.company, companies.blocklist)) return 'companyBlocked'
  if (roles.titlesInclude.length > 0 && !hasPhrase(posting.title, roles.titlesInclude)) return 'titleNotIncluded'
  if (hasPhrase(posting.title, roles.titlesExclude)) return 'titleExcluded'
  if (!isAcceptedLocation(posting, locations)) return 'locationNotAccepted'
  if (isTooOld(posting.postedAt, limits.maxPostingAgeDays, now)) return 'tooOld'
  return null
}
