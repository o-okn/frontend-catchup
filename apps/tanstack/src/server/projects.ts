import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { createClient } from 'api/client'
import { apiUrl } from '#/lib/api'

export const getProjects = createServerFn({ method: 'GET' }).handler(
  async () => {
    const client = createClient(apiUrl(), {
      // ブラウザから来たリクエストの Cookie ヘッダーを、そのまま API に転送する
      headers: { cookie: getRequestHeader('cookie') ?? '' },
    })
    const res = await client.api.projects.$get()
    if (res.status === 401) {
      throw redirect({ to: '/login' })
    }
    if (res.status !== 200) {
      return { ok: false as const, status: res.status }
    }
    const { items } = await res.json()
    return { ok: true as const, items }
  },
)
