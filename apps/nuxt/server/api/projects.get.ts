import { createClient } from 'api/client'

export default defineEventHandler(async (event) => {
  const { apiUrl } = useRuntimeConfig(event)
  const client = createClient(apiUrl, {
    headers: { cookie: await devSessionCookie(apiUrl, getRequestURL(event).origin) },
  })
  const res = await client.api.projects.$get()
  if (res.status !== 200) {
    const body = await res.json()
    throw createError({ statusCode: res.status, statusMessage: body.error.message })
  }
  return await res.json()
})
