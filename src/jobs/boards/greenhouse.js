import { z } from 'zod'
import { fetchJson } from '../http.js'
import { escapedHtmlToPlainText, inferWorkMode } from '../text.js'

const API_BASE = 'https://boards-api.greenhouse.io/v1/boards'

const jobSchema = z.object({
  id: z.number(),
  title: z.string(),
  absolute_url: z.url(),
  location: z.object({ name: z.string() }).nullish(),
  first_published: z.string().nullish(),
  updated_at: z.string().nullish(),
  company_name: z.string().nullish(),
})

const listSchema = z.object({ jobs: z.array(jobSchema) })
const detailSchema = z.object({ content: z.string() })

const toBoardUrl = (board) => `${API_BASE}/${encodeURIComponent(board)}/jobs`

export const normalizeGreenhouseJob = (job, { board, company }) => {
  const location = job.location?.name.trim() ?? ''
  return {
    source: 'greenhouse',
    externalId: String(job.id),
    company: company ?? job.company_name ?? board,
    title: job.title.trim(),
    location,
    workMode: inferWorkMode(location),
    url: job.absolute_url,
    applyUrl: job.absolute_url,
    postedAt: job.first_published ?? job.updated_at ?? null,
    salary: '',
    description: null,
  }
}

export const greenhouse = {
  listPostings: async (boardConfig) => {
    const { jobs } = listSchema.parse(await fetchJson(toBoardUrl(boardConfig.board)))
    return jobs.map((job) => normalizeGreenhouseJob(job, boardConfig))
  },
  describePosting: async ({ board }, posting) => {
    const { content } = detailSchema.parse(await fetchJson(`${toBoardUrl(board)}/${posting.externalId}`))
    return escapedHtmlToPlainText(content)
  },
}
