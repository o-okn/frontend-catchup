import { createDb } from '../db/client.js'
import { seed } from '../db/seed.js'
import { loadEnv } from '../env.js'

const env = loadEnv()
const db = createDb(env.DATABASE_URL)
await seed(db)
db.$client.close()
console.log(`シードを ${env.DATABASE_URL} に入れました`)
