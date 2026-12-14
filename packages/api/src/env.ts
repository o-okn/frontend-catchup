import * as z from 'zod'

export const defaultWebOrigins = Array.from(
  { length: 8 },
  (_, i) => `http://localhost:${3000 + i}`,
)

const origins = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  )
  .pipe(z.array(z.url({ protocol: /^https?$/ })).min(1))
  // ブラウザの Origin ヘッダーは末尾の / やパスを持たないので、比べられる形に揃える
  .transform((urls) => urls.map((url) => new URL(url).origin))

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  DATABASE_URL: z.string().min(1).default('file:local.db'),
  API_DELAY_MS: z.coerce.number().int().min(0).default(0),
  API_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  BETTER_AUTH_URL: z.url().default('http://localhost:8787'),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  WEB_ORIGINS: origins.default(defaultWebOrigins),
})

export type Env = z.infer<typeof envSchema>

export const loadEnv = (source: Record<string, string | undefined> = process.env): Env =>
  envSchema.parse(source)
