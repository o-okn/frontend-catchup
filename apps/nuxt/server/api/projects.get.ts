import { createClient } from 'api/client'

export default defineEventHandler(async (event) => {
  const client = createClient(apiUrlOf(event), {
    headers: { cookie: requestCookie(event) },
  })
  const res = await client.api.projects.$get()
  if (res.status !== 200) {
    const body = await res.json()
    throw createError({ statusCode: res.status, message: body.error.message })
  }
  return await res.json()
})
