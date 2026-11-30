import fs from 'node:fs/promises'
import { YAMLParseError, parse } from 'yaml'
import { z } from 'zod'
import { AgentError } from './errors.js'
import { webUrlSchema } from './webUrl.js'

export const ATS_NAMES = ['greenhouse', 'lever', 'ashby']
export const PAPER_SIZES = ['letter', 'a4']
export const COVER_LETTER_MODES = ['never', 'whenRequested', 'always']
export const NOTIFICATION_EVENTS = ['assessment', 'interview', 'offer', 'rejected', 'needsAction', 'dailySummary']

const DEFAULT_MINIMUM_FIT_SCORE = 70
const MAX_FIT_SCORE = 100
const DEFAULT_MAX_POSTING_AGE_DAYS = 30
const DEFAULT_MAX_CANDIDATES_PER_RUN = 25
const DEFAULT_MAX_PREPARED_PER_DAY = 5
const DEFAULT_MAX_APPLICATIONS_PER_DAY = 10
const DEFAULT_FOLLOW_UP_AFTER_DAYS = 10
const DEFAULT_LINKEDIN_SEARCHES_PER_RUN = 3
const DEFAULT_LINKEDIN_RESULTS_PER_SEARCH = 25
const DEFAULT_MAX_RESUME_PAGES = 2
const DEFAULT_DAILY_RUN_CRON = '0 9 * * 1-5'
const DEFAULT_INBOX_CHECK_CRON = '0 13,17 * * *'

const textSchema = z.string().default('')
const phraseListSchema = z.array(z.string().min(1)).default([])
const countSchema = z.number().int().positive()
const cronSchema = z.string().regex(/^(\S+\s+){4}\S+$/, 'Use a cron expression with 5 fields, in local time')

const companyBoardSchema = z.strictObject({
  ats: z.enum(ATS_NAMES),
  board: z.string().min(1),
  company: z.string().min(1).optional(),
})

export const preferencesSchema = z.strictObject({
  roles: z
    .strictObject({
      titlesInclude: phraseListSchema,
      titlesExclude: phraseListSchema,
      seniority: phraseListSchema,
      summary: textSchema,
    })
    .prefault({}),
  locations: z
    .strictObject({
      accept: phraseListSchema,
      remoteOk: z.boolean().default(true),
      remoteRegions: textSchema,
    })
    .prefault({}),
  compensation: z
    .strictObject({
      currency: z.string().default('USD'),
      minimumAnnual: z.number().min(0).default(0),
    })
    .prefault({}),
  dealBreakers: phraseListSchema,
  niceToHave: phraseListSchema,
  companies: z
    .strictObject({
      blocklist: phraseListSchema,
    })
    .prefault({}),
  fit: z
    .strictObject({
      minimumScore: z.number().int().min(0).max(MAX_FIT_SCORE).default(DEFAULT_MINIMUM_FIT_SCORE),
    })
    .prefault({}),
  limits: z
    .strictObject({
      maxPostingAgeDays: countSchema.default(DEFAULT_MAX_POSTING_AGE_DAYS),
      maxCandidatesPerRun: countSchema.default(DEFAULT_MAX_CANDIDATES_PER_RUN),
      maxPreparedPerDay: countSchema.default(DEFAULT_MAX_PREPARED_PER_DAY),
      maxApplicationsPerDay: countSchema.default(DEFAULT_MAX_APPLICATIONS_PER_DAY),
      followUpAfterDays: countSchema.default(DEFAULT_FOLLOW_UP_AFTER_DAYS),
    })
    .prefault({}),
  sources: z
    .strictObject({
      indeedConnector: z.boolean().default(true),
      zipRecruiterConnector: z.boolean().default(false),
      jobAlertEmails: z.boolean().default(true),
      companyBoards: z.array(companyBoardSchema).default([]),
      searchPages: z.array(webUrlSchema).default([]),
      linkedinSearch: z
        .strictObject({
          enabled: z.boolean().default(false),
          maxSearchesPerRun: countSchema.default(DEFAULT_LINKEDIN_SEARCHES_PER_RUN),
          maxResultsPerSearch: countSchema.default(DEFAULT_LINKEDIN_RESULTS_PER_SEARCH),
        })
        .prefault({}),
    })
    .prefault({}),
  resume: z
    .strictObject({
      paperSize: z.enum(PAPER_SIZES).default('letter'),
      maxPages: countSchema.default(DEFAULT_MAX_RESUME_PAGES),
      coverLetter: z.enum(COVER_LETTER_MODES).default('whenRequested'),
    })
    .prefault({}),
  notifications: z
    .strictObject({
      notifyOn: z.array(z.enum(NOTIFICATION_EVENTS)).default(['assessment', 'interview', 'offer', 'rejected', 'needsAction']),
    })
    .prefault({}),
  schedule: z
    .strictObject({
      dailyRun: cronSchema.default(DEFAULT_DAILY_RUN_CRON),
      inboxCheck: cronSchema.default(DEFAULT_INBOX_CHECK_CRON),
    })
    .prefault({}),
  confirmEachSubmission: z.boolean().default(true),
  useQuickApply: z.boolean().default(false),
})

const readPreferencesText = async (file) => {
  try {
    return await fs.readFile(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') throw new AgentError('missing_preferences', `${file} not found. Run the setup first.`)
    throw error
  }
}

const parseYaml = (text, file) => {
  try {
    return parse(text) ?? {}
  } catch (error) {
    if (error instanceof YAMLParseError) {
      throw new AgentError('invalid_input', `${file} is not valid YAML. ${error.message}`)
    }
    throw error
  }
}

export const loadPreferences = async (file) => preferencesSchema.parse(parseYaml(await readPreferencesText(file), file))
