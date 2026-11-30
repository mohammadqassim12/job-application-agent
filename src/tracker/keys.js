import { createHash } from 'node:crypto'
import normalizeUrl from 'normalize-url'
import slugify from 'slugify'

const TRACKING_PARAMETERS = [
  /^utm_\w+/i,
  'ref',
  'refId',
  'trackingId',
  'trk',
  'src',
  'source',
  'from',
  'gh_src',
  'lever-source',
  'lever-origin',
  'fbclid',
  'gclid',
]
const COMPANY_SUFFIXES = ['inc', 'llc', 'ltd', 'limited', 'corp', 'corporation', 'co', 'gmbh', 'plc']
const ID_SLUG_MAX_LENGTH = 60
const ID_HASH_LENGTH = 6
const ID_FALLBACK_SLUG = 'application'
const COMBINING_DIACRITICS = /[\u0300-\u036f]/g
const WORD_SEPARATORS = /[^\p{L}\p{N}\p{M}]+/gu
const ROUTE_HASH = /^#[/!]/

const toTokens = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(COMBINING_DIACRITICS, '')
    .replace(WORD_SEPARATORS, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)

const hasRouteHash = (url) => ROUTE_HASH.test(new URL(url).hash)

export const toUrlKey = (url) =>
  normalizeUrl(url, {
    forceHttps: true,
    stripHash: !hasRouteHash(url),
    stripWWW: true,
    removeTrailingSlash: true,
    sortQueryParameters: true,
    removeQueryParameters: TRACKING_PARAMETERS,
  })

export const toCompanyKey = (company) =>
  toTokens(company)
    .filter((token) => !COMPANY_SUFFIXES.includes(token))
    .join(' ')

export const toTitleKey = (title) => toTokens(title).join(' ')

export const toRoleKey = ({ company, title, location = '' }) =>
  [toCompanyKey(company), toTitleKey(title), toTitleKey(location)].join('|')

export const toApplicationId = ({ company, title, url }) => {
  const slug = slugify(`${company} ${title}`, { lower: true, strict: true }).slice(0, ID_SLUG_MAX_LENGTH)
  const hash = createHash('sha1').update(toUrlKey(url)).digest('hex').slice(0, ID_HASH_LENGTH)
  return `${slug || ID_FALLBACK_SLUG}-${hash}`
}
