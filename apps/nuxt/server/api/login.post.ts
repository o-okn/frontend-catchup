export default defineEventHandler(async (event) => {
  const body = await readBody<{ email?: unknown; password?: unknown }>(event)
  if (typeof body?.email !== 'string' || typeof body?.password !== 'string') {
    throw createError({ statusCode: 400, message: 'メールアドレスとパスワードを入れてください' })
  }
  const res = await fetch(new URL('/api/auth/sign-in/email', apiUrlOf(event)), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...requestOrigin(event) },
    body: JSON.stringify({ email: body.email, password: body.password }),
  })
  if (res.status === 401) {
    throw createError({ statusCode: 401, message: 'メールアドレスかパスワードが違います' })
  }
  if (!res.ok) {
    throw createError({ statusCode: res.status, message: `ログインできませんでした（${res.status}）` })
  }
  copySetCookie(event, res)
  return { ok: true }
})
