import { z } from 'zod'
import { optionalWebUrlSchema, webUrlSchema } from '../webUrl.js'

export const STATUSES = [
  'shortlisted',
  'ready',
  'approved',
  'blocked',
  'applied',
  'assessment',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
  'skipped',
  'expired',
]

export const RESPONSE_STATUSES = ['assessment', 'interview', 'offer', 'rejected']

export const ALLOWED_TRANSITIONS = {
  shortlisted: ['ready', 'blocked', 'skipped', 'expired'],
  ready: ['approved', 'shortlisted', 'blocked', 'skipped', 'expired'],
  approved: ['applied', 'ready', 'blocked', 'skipped', 'expired'],
  blocked: ['shortlisted', 'ready', 'approved', 'skipped', 'expired'],
  applied: ['assessment', 'interview', 'offer', 'rejected', 'withdrawn'],
  assessment: ['interview', 'offer', 'rejected', 'withdrawn'],
  interview: ['assessment', 'offer', 'rejected', 'withdrawn'],
  offer: ['rejected', 'withdrawn'],
  rejected: [],
  withdrawn: [],
  skipped: ['shortlisted'],
  expired: [],
}

export const WORK_MODES = ['remote', 'hybrid', 'onsite', 'unknown']

const MAX_FIT_SCORE = 100

const statusSchema = z.enum(STATUSES)
const fitScoreSchema = z.number().int().min(0).max(MAX_FIT_SCORE).nullable()
const dueDateSchema = z.union([z.iso.date(), z.literal('')])

const editableFields = {
  applyUrl: optionalWebUrlSchema,
  location: z.string().trim(),
  workMode: z.enum(WORK_MODES),
  salary: z.string(),
  fitScore: fitScoreSchema,
  fitSummary: z.string(),
  notes: z.string(),
  resumePath: z.string(),
  contact: z.string(),
  nextAction: z.string(),
  nextActionDue: dueDateSchema,
}

export const applicationInputSchema = z.strictObject({
  company: z.string().trim().min(1),
  title: z.string().trim().min(1),
  url: webUrlSchema,
  source: z.string().min(1),
  descriptionFile: z.string().optional(),
  applyUrl: editableFields.applyUrl.default(''),
  location: editableFields.location.default(''),
  workMode: editableFields.workMode.default('unknown'),
  salary: editableFields.salary.default(''),
  fitScore: fitScoreSchema.default(null),
  fitSummary: editableFields.fitSummary.default(''),
  notes: editableFields.notes.default(''),
  resumePath: editableFields.resumePath.default(''),
  contact: editableFields.contact.default(''),
  nextAction: editableFields.nextAction.default(''),
  nextActionDue: dueDateSchema.default(''),
})

export const applicationPatchSchema = z
  .strictObject({
    status: statusSchema,
    addEmailThreadId: z.string().min(1),
    ...editableFields,
  })
  .partial()

export const seenInputSchema = z.strictObject({
  url: webUrlSchema,
  company: z.string().min(1),
  title: z.string().min(1),
  location: z.string().default(''),
  reason: z.string().min(1),
})

export const knownQuerySchema = z.strictObject({
  url: webUrlSchema,
  company: z.string().optional(),
  title: z.string().optional(),
  location: z.string().optional(),
})

const historyEntrySchema = z.object({
  at: z.string(),
  status: statusSchema,
  note: z.string(),
})

const applicationSchema = z.object({
  id: z.string(),
  urlKey: z.string(),
  roleKey: z.string(),
  folder: z.string(),
  company: z.string(),
  title: z.string(),
  url: z.string(),
  source: z.string(),
  status: statusSchema,
  ...editableFields,
  emailThreadIds: z.array(z.string()),
  discoveredAt: z.string(),
  appliedAt: z.string().nullable(),
  updatedAt: z.string(),
  syncedAt: z.string().nullable(),
  history: z.array(historyEntrySchema),
})

const seenEntrySchema = z.object({
  roleKey: z.string(),
  company: z.string(),
  title: z.string(),
  reason: z.string(),
  at: z.string(),
})

export const trackerStateSchema = z.object({
  version: z.literal(1),
  applications: z.array(applicationSchema),
  seen: z.record(z.string(), seenEntrySchema),
})
