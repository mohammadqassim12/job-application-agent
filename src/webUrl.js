import { z } from 'zod'

export const webUrlSchema = z.url({
  protocol: /^https?$/,
  error: 'Use a full web address that starts with https:// or http://',
})

export const optionalWebUrlSchema = z.union([webUrlSchema, z.literal('')])
