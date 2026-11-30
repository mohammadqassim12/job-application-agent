import { DateTime } from 'luxon'
import { z } from 'zod'
import { fetchJson } from '../http.js'
import { htmlToPlainText, inferWorkMode } from '../text.js'

const API_BASE = 'https://api.lever.co/v0/postings'
const LOCATION_SEPARATOR = ' | '
const SECTION_SEPARATOR = '\n\n'

const postingSchema = z.object({
  id: z.string(),
  text: z.string(),
  hostedUrl: z.url(),
  applyUrl: z.url().nullish(),
  createdAt: z.number().nullish(),
  workplaceType: z.string().nullish(),
  categories: z
    .object({
      location: z.string().nullish(),
      allLocations: z.array(z.string()).nullish(),
    })
    .nullish(),
  descriptionPlain: z.string().nullish(),
  additionalPlain: z.string().nullish(),
  salaryDescriptionPlain: z.string().nullish(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
})

const toLocation = (categories) => {
  const locations = categories?.allLocations ?? []
  const names = locations.length > 0 ? locations : [categories?.location ?? '']
  return names.map((name) => name.trim()).join(LOCATION_SEPARATOR)
}

const toDescription = (posting) =>
  [
    posting.descriptionPlain,
    ...(posting.lists ?? []).map((list) => `${list.text}\n${htmlToPlainText(list.content)}`),
    posting.additionalPlain,
  ]
    .filter(Boolean)
    .map((section) => section.trim())
    .join(SECTION_SEPARATOR)

export const normalizeLeverPosting = (posting, { board, company }) => ({
  source: 'lever',
  externalId: posting.id,
  company: company ?? board,
  title: posting.text.trim(),
  location: toLocation(posting.categories),
  workMode: inferWorkMode(posting.workplaceType),
  url: posting.hostedUrl,
  applyUrl: posting.applyUrl ?? posting.hostedUrl,
  postedAt: posting.createdAt ? DateTime.fromMillis(posting.createdAt).toUTC().toISO() : null,
  salary: posting.salaryDescriptionPlain?.trim() ?? '',
  description: toDescription(posting),
})

export const lever = {
  listPostings: async (boardConfig) => {
    const postings = z
      .array(postingSchema)
      .parse(await fetchJson(`${API_BASE}/${encodeURIComponent(boardConfig.board)}?mode=json`))
    return postings.map((posting) => normalizeLeverPosting(posting, boardConfig))
  },
  describePosting: async (_boardConfig, posting) => posting.description,
}
