// ログイン中のユーザー。ログインしていなければ null
export default defineEventHandler(async (event): Promise<User | null> => {
  const res = await fetch(new URL('/api/auth/get-session', apiUrlOf(event)), {
    headers: { cookie: requestCookie(event) },
  })
  if (!res.ok) {
    throw createError({ statusCode: 502, message: `ログインの状態を確かめられませんでした（${res.status}）` })
  }
  const body = (await res.json()) as { user: User } | null
  if (!body) return null
  const { id, name, email } = body.user
  return { id, name, email }
})
