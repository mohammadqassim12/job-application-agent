import { z } from 'zod'
import { optionalWebUrlSchema } from '../webUrl.js'

const textSchema = z.string().default('')
const textListSchema = z.array(z.string()).default([])
const linkSchema = optionalWebUrlSchema.default('')
const partialDateSchema = z
  .string()
  .regex(/^(\d{4}(-\d{2}(-\d{2})?)?)?$/, 'Use YYYY, YYYY-MM, or YYYY-MM-DD. Leave empty for "present".')
  .default('')

const basicsSchema = z.looseObject({
  name: z.string().min(1),
  label: textSchema,
  email: z.email(),
  phone: textSchema,
  url: linkSchema,
  summary: textSchema,
  location: z.looseObject({ city: textSchema, region: textSchema, countryCode: textSchema }).prefault({}),
  profiles: z.array(z.looseObject({ network: z.string().min(1), url: linkSchema })).default([]),
})

const workSchema = z.looseObject({
  name: z.string().min(1),
  position: z.string().min(1),
  location: textSchema,
  startDate: partialDateSchema,
  endDate: partialDateSchema,
  summary: textSchema,
  highlights: textListSchema,
})

const educationSchema = z.looseObject({
  institution: z.string().min(1),
  area: textSchema,
  studyType: textSchema,
  startDate: partialDateSchema,
  endDate: partialDateSchema,
  score: textSchema,
})

const projectSchema = z.looseObject({
  name: z.string().min(1),
  description: textSchema,
  url: linkSchema,
  highlights: textListSchema,
})

export const resumeSchema = z.looseObject({
  basics: basicsSchema,
  work: z.array(workSchema).default([]),
  education: z.array(educationSchema).default([]),
  skills: z.array(z.looseObject({ name: z.string().min(1), keywords: textListSchema })).default([]),
  projects: z.array(projectSchema).default([]),
  certificates: z
    .array(z.looseObject({ name: z.string().min(1), issuer: textSchema, date: partialDateSchema }))
    .default([]),
  languages: z.array(z.looseObject({ language: z.string().min(1), fluency: textSchema })).default([]),
})

export const letterSchema = z.strictObject({
  recipientLines: textListSchema,
  greeting: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(1),
  closing: z.string().default('Sincerely,'),
})
