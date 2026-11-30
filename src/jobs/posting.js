import { z } from 'zod'
import { WORK_MODES } from '../tracker/schema.js'
import { optionalWebUrlSchema, webUrlSchema } from '../webUrl.js'

export const externalPostingSchema = z.strictObject({
  source: z.string().min(1),
  company: z.string().trim().min(1),
  title: z.string().trim().min(1),
  url: webUrlSchema,
  applyUrl: optionalWebUrlSchema.default(''),
  location: z.string().trim().default(''),
  workMode: z.enum(WORK_MODES).default('unknown'),
  postedAt: z.string().nullable().default(null),
  salary: z.string().default(''),
})

export const toApplicationInput = ({ company, title, url, applyUrl, source, location, workMode, salary }) => ({
  company,
  title,
  url,
  applyUrl,
  source,
  location,
  workMode,
  salary,
})
