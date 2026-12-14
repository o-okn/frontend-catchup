import { gzipSync } from 'node:zlib'
import { expect, test } from '@playwright/test'
import { apps } from '../apps.ts'
import { kb, pages, signIn, writeResult } from './shared.ts'

// docs/13 の「ブラウザに送られる JS の量」。各アプリの 2 つのページを最初に開いたときに読んだ JS のファイルを数える。
// - 展開後: 応答の本文の長さ（ブラウザが解析・実行する量）
// - gzip: 展開後を Node の zlib（既定の圧縮レベル）で圧縮した長さ。サーバーの圧縮の有無に関係なく同じ条件で比べるため
// - 転送: 実際に受け取った本文の長さ（サーバーが圧縮していれば圧縮後）
// - load まで / networkidle まで: load のイベントまでに届いたもの / その後の先読みなどを含めたもの
// HTML の中のインラインの <script>（ハイドレーションのデータなど）は数えない（docs/10 の観察 1）

type Script = { url: string; raw: number; gzip: number; transfer: number; encoding: string; afterLoad: boolean }
type Row = { app: string; page: string; scripts: Script[] }

const rows: Row[] = []

test.describe.configure({ mode: 'serial' })

for (const app of apps) {
  for (const target of pages) {
    test(`${app.name} ${target.path}`, async ({ browser }) => {
      const context = await browser.newContext({ baseURL: `http://localhost:${app.port}` })
      if (target.auth) {
        const cookie = await signIn(app.port)
        await context.addCookies(
          cookie.split('; ').map((pair) => {
            const i = pair.indexOf('=')
            return { name: pair.slice(0, i), value: pair.slice(i + 1), domain: 'localhost', path: '/' }
          }),
        )
      }
      const page = await context.newPage()
      let loaded = false
      const pending: Promise<Script>[] = []
      page.on('response', (res) => {
        if (res.request().resourceType() !== 'script') return
        const afterLoad = loaded
        pending.push(
          (async () => {
            const body = await res.body()
            const sizes = await res.request().sizes()
            return {
              url: new URL(res.url()).pathname,
              raw: body.length,
              gzip: gzipSync(body).length,
              transfer: sizes.responseBodySize,
              encoding: res.headers()['content-encoding'] ?? '',
              afterLoad,
            }
          })(),
        )
      })

      await page.goto(target.path, { waitUntil: 'load' })
      loaded = true
      await page.waitForLoadState('networkidle')
      // ログインのページに送られていない（Cookie が効いている）こと
      expect(new URL(page.url()).pathname).toBe(target.path)

      rows.push({ app: app.name, page: target.path, scripts: await Promise.all(pending) })
      await context.close()
    })
  }
}

test.afterAll(() => {
  const sum = (xs: Script[], key: 'raw' | 'gzip' | 'transfer') => xs.reduce((n, s) => n + s[key], 0)
  const lines = [
    '| アプリ | ページ | load まで（ファイル数・展開後・gzip） | networkidle まで（ファイル数・展開後・gzip） | 転送（networkidle まで） | 圧縮 |',
    '| --- | --- | --- | --- | --- | --- |',
  ]
  for (const r of rows) {
    const atLoad = r.scripts.filter((s) => !s.afterLoad)
    const encodings = [...new Set(r.scripts.map((s) => s.encoding || 'なし'))].join('・')
    lines.push(
      `| ${r.app} | \`${r.page}\` | ${atLoad.length}・${kb(sum(atLoad, 'raw'))}・${kb(sum(atLoad, 'gzip'))} | ${r.scripts.length}・${kb(sum(r.scripts, 'raw'))}・${kb(sum(r.scripts, 'gzip'))} | ${kb(sum(r.scripts, 'transfer'))} | ${encodings} |`,
    )
  }
  console.log(`\n${lines.join('\n')}\n`)
  writeResult('js-size', rows)
})
