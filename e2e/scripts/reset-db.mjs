// E2E 用の DB を作り直す。playwright.config.ts の webServer（API）が、API を立てる前に packages/api で呼ぶ。
// シナリオはタスクとコメントを書き込むので、実行ごとに同じ状態（シードだけ）から始める。
import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'

const url = process.env.DATABASE_URL
if (!url?.startsWith('file:') || !url.includes('e2e')) {
  // 開発の local.db を消さないための確かめ
  throw new Error(`E2E の DB ではない DATABASE_URL: ${url}`)
}
const file = url.slice('file:'.length)
for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(file + suffix, { force: true })

for (const script of ['db:migrate', 'db:seed']) {
  const result = spawnSync('pnpm', ['run', '--silent', script], { stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
