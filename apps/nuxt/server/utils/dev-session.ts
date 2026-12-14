// 仮: 認証を作るまで（#7）、シードの 1 人目としてログインした Cookie を使う。#7 で消す
const devUser = { email: 'aoi@example.com', password: 'password1234' }

export const devSessionCookie = async (apiUrl: string, origin: string): Promise<string> => {
  const res = await fetch(new URL('/api/auth/sign-in/email', apiUrl), {
    method: 'POST',
    // Node.js の fetch は Sec-Fetch-Mode を付けるので、Better Auth は Origin を求める
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(devUser),
  })
  if (!res.ok) throw new Error(`シードのユーザーでログインできません: ${res.status}`)
  return res.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}
