import { createServerFn } from '@tanstack/react-start'
import { createClient } from 'api/client'
import { apiUrl } from '#/lib/api'
import { devSessionCookie } from '#/lib/dev-session'

export const getProjects = createServerFn({ method: 'GET' }).handler(
  async () => {
    const client = createClient(apiUrl(), {
      headers: { cookie: await devSessionCookie() },
    })
    const res = await client.api.projects.$get()
    if (res.status !== 200) {
      return { ok: false as const, status: res.status }
    }
    const { items } = await res.json()
    return { ok: true as const, items }
  },
)
