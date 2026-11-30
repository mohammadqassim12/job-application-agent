import { z } from 'zod'
import { fetchJson } from '../http.js'
import { inferWorkMode } from '../text.js'

const API_BASE = 'https://api.ashbyhq.com/posting-api/job-board'
const LOCATION_SEPARATOR = ' | '

const jobSchema = z.object({
  id: z.string(),
  title: z.string(),
  jobUrl: z.url(),
  applyUrl: z.url().nullish(),
  location: z.string().nullish(),
  secondaryLocations: z.array(z.object({ location: z.string() })).nullish(),
  publishedAt: z.string().nullish(),
  isListed: z.boolean().nullish(),
  isRemote: z.boolean().nullish(),
  workplaceType: z.string().nullish(),
  descriptionPlain: z.string().nullish(),
  compensation: z.object({ compensationTierSummary: z.string().nullish() }).nullish(),
})

const boardSchema = z.object({ jobs: z.array(jobSchema) })

const toLocation = (job) =>
  [job.location, ...(job.secondaryLocations ?? []).map((secondary) => secondary.location)]
    .filter(Boolean)
    .map((name) => name.trim())
    .join(LOCATION_SEPARATOR)

const toWorkMode = (job) => {
  const workMode = inferWorkMode(job.workplaceType)
  if (workMode !== 'unknown') return workMode
  return job.isRemote ? 'remote' : 'unknown'
}

export const normalizeAshbyJob = (job, { board, company }) => ({
  source: 'ashby',
  externalId: job.id,
  company: company ?? board,
  title: job.title.trim(),
  location: toLocation(job),
  workMode: toWorkMode(job),
  url: job.jobUrl,
  applyUrl: job.applyUrl ?? job.jobUrl,
  postedAt: job.publishedAt ?? null,
  salary: job.compensation?.compensationTierSummary ?? '',
  description: job.descriptionPlain?.trim() ?? '',
})

export const ashby = {
  listPostings: async (boardConfig) => {
    const { jobs } = boardSchema.parse(
      await fetchJson(`${API_BASE}/${encodeURIComponent(boardConfig.board)}?includeCompensation=true`),
    )
    return jobs.filter((job) => job.isListed !== false).map((job) => normalizeAshbyJob(job, boardConfig))
  },
  describePosting: async (_boardConfig, posting) => posting.description,
}
