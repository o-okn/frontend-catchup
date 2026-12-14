import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { apiPort } from '../apps.ts'

export const apiUrl = `http://localhost:${apiPort}`

/** 測るページ。どちらも「そのページを最初に開いた」とき（前のページからの遷移ではない） */
export const pages = [
  { path: '/login', auth: false },
  // ログインした佐藤 葵で、プロジェクト 1 のタスク一覧（docs/10 と同じページ）
  { path: '/projects/1', auth: true },
] as const

/**
 * API にログインして、ブラウザに入れる Cookie を返す。Origin はアプリのもの（API の WEB_ORIGINS に入っている）。
 * Cookie はポートを区別しないので、domain を localhost にすれば API にもアプリにも付く
 */
export const signInCookies = async (appPort: number) => {
  const res = await fetch(`${apiUrl}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: `http://localhost:${appPort}` },
    body: JSON.stringify({ email: 'aoi@example.com', password: 'password1234' }),
  })
  if (!res.ok) throw new Error(`ログインに失敗: ${res.status}`)
  return res.headers.getSetCookie().map((c) => {
    const pair = c.split(';')[0] ?? ''
    const i = pair.indexOf('=')
    return { name: pair.slice(0, i), value: pair.slice(i + 1), domain: 'localhost', path: '/' }
  })
}

export const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`

/** 結果を e2e/perf-results/<name>.json に書く（.gitignore 済み） */
export const writeResult = (name: string, data: unknown) => {
  const file = path.join(import.meta.dirname, '..', 'perf-results', `${name}.json`)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(data, null, 2))
}
