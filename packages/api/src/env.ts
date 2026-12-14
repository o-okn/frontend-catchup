import * as z from 'zod'

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  DATABASE_URL: z.string().min(1).default('file:local.db'),
  API_DELAY_MS: z.coerce.number().int().min(0).default(0),
  API_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
})

export type Env = z.infer<typeof envSchema>

export const loadEnv = (source: Record<string, string | undefined> = process.env): Env =>
  envSchema.parse(source)
