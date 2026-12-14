import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import * as schema from './schema.js'

export const createDb = (url: string) => {
  const client = createClient({ url })
  return drizzle({ client, schema })
}

export type Db = ReturnType<typeof createDb>
