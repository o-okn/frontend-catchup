import type { AuthSession } from './auth/auth.js'
import type { Db } from './db/client.js'

export type AppEnv = {
  Variables: {
    db: Db
    user: AuthSession['user']
    session: AuthSession['session']
  }
}
