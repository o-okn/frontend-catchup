export default defineEventHandler(async (event) => {
  const res = await fetch(new URL('/api/auth/sign-out', apiUrlOf(event)), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      cookie: requestCookie(event),
      ...requestOrigin(event),
    },
    body: '{}',
  })
  if (!res.ok) {
    throw createError({ statusCode: res.status, message: `ログアウトできませんでした（${res.status}）` })
  }
  copySetCookie(event, res)
  return { ok: true }
})
