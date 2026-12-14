import { type BrowserContext, chromium, test } from '@playwright/test'
import lighthouse from 'lighthouse'
import desktopConfig from 'lighthouse/core/config/desktop-config.js'
import { apps } from '../apps.ts'
import { pages, signInCookies, writeResult } from './shared.ts'

// docs/13 の Lighthouse。js-size.spec.ts と同じページを、Lighthouse の Node の API で測る。
// Chromium は Playwright が入れたものを、リモートデバッグのポートを開けて立て、そのポートを Lighthouse に渡す
// （Lighthouse の Node の API は Chrome を立てず、`port` の Chrome につなぐ）。
// - 既定は Lighthouse の既定（モバイルの画面・遅い 4G と CPU 4 倍遅くする、をシミュレーション）。LH_PRESET=desktop でデスクトップ、
//   LH_THROTTLING=devtools で計算の見積もりではなく実際に遅くして測る
// - ログインは、ブラウザに localhost の Cookie を入れておく。Lighthouse が測る前に消すのはキャッシュと一部のストレージ
//   （`clearStorageTypes` の既定。Cookie は入っていない）なので、Cookie は残る。`extraHeaders` で Cookie を渡すと
//   外部のオリジン（React Router の雛形の Google Fonts）へのリクエストにも付くので使わない
// - LH_RUNS 回（既定 3）測って、パフォーマンスのスコアの中央値の回を採る。採った回の結果は e2e/perf-results/lighthouse-<preset>-<throttling>/ に JSON で残す

const RUNS = Number(process.env.LH_RUNS ?? 3)
const PORT = Number(process.env.LH_PORT ?? 9333)
const preset = process.env.LH_PRESET === 'desktop' ? 'desktop' : 'mobile'
// simulate（既定）: 遅くせずに測り、遅い回線・CPU での時間を計算で見積もる。devtools: ブラウザを実際に遅くして測る
const throttlingMethod = process.env.LH_THROTTLING === 'devtools' ? 'devtools' : 'simulate'
const label = `${preset}-${throttlingMethod}`

type Row = {
  app: string
  page: string
  score: number
  fcp: number
  lcp: number
  tbt: number
  cls: number
  si: number
  bootup: number
  totalBytes: number
  scores: number[]
}

const rows: Row[] = []
let context: BrowserContext

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  // channel: 'chromium' は新しいヘッドレス（ふつうの Chromium をヘッドレスで動かす）。既定の headless shell ではない。
  // Lighthouse はブラウザの既定のコンテキストにタブを開くので、既定のコンテキストを持つ launchPersistentContext で立てる
  // （userDataDir が '' なら一時ディレクトリ）
  context = await chromium.launchPersistentContext('', { channel: 'chromium', args: [`--remote-debugging-port=${PORT}`] })
})

test.afterAll(async () => {
  await context?.close()
  const ms = (n: number) => `${Math.round(n)} ms`
  const lines = [
    `Lighthouse ${preset}・${throttlingMethod}（${RUNS} 回のうちスコアが中央値の回）`,
    '',
    '| アプリ | ページ | スコア | FCP | LCP | TBT | CLS | Speed Index | JS の実行（bootup-time） | 転送の合計 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const r of rows) {
    lines.push(
      `| ${r.app} | \`${r.page}\` | ${r.score}（${r.scores.join('・')}） | ${ms(r.fcp)} | ${ms(r.lcp)} | ${ms(r.tbt)} | ${r.cls.toFixed(3)} | ${ms(r.si)} | ${ms(r.bootup)} | ${(r.totalBytes / 1024).toFixed(1)} KB |`,
    )
  }
  console.log(`\n${lines.join('\n')}\n`)
  writeResult(`lighthouse-${label}`, rows)
})

for (const app of apps) {
  for (const target of pages) {
    test(`${app.name} ${target.path}`, async () => {
      await context.clearCookies()
      if (target.auth) await context.addCookies(await signInCookies(app.port))
      const runs: (Omit<Row, 'scores'> & { lhr: unknown })[] = []
      for (let i = 0; i < RUNS; i++) {
        const result = await lighthouse(
          `http://localhost:${app.port}${target.path}`,
          { port: PORT, logLevel: 'error', onlyCategories: ['performance'], throttlingMethod },
          preset === 'desktop' ? desktopConfig : undefined,
        )
        if (!result) throw new Error('Lighthouse の結果がない')
        const { lhr } = result
        if (lhr.runtimeError) throw new Error(`${lhr.runtimeError.code}: ${lhr.runtimeError.message}`)
        // ログインのページに送られていない（Cookie が効いている）こと
        const finalPath = new URL(lhr.finalDisplayedUrl).pathname
        if (finalPath !== target.path) throw new Error(`${target.path} を開いたら ${finalPath} になった`)
        const audit = (id: string) => lhr.audits[id]?.numericValue ?? Number.NaN
        runs.push({
          app: app.name,
          page: target.path,
          score: Math.round((lhr.categories.performance?.score ?? 0) * 100),
          fcp: audit('first-contentful-paint'),
          lcp: audit('largest-contentful-paint'),
          tbt: audit('total-blocking-time'),
          cls: audit('cumulative-layout-shift'),
          si: audit('speed-index'),
          bootup: audit('bootup-time'),
          totalBytes: audit('total-byte-weight'),
          lhr,
        })
      }
      const scores = runs.map((r) => r.score)
      const median = [...runs].sort((a, b) => a.score - b.score)[Math.floor(runs.length / 2)]
      if (!median) throw new Error(`${target.path} の計測の結果がない`)
      const { lhr, ...picked } = median
      rows.push({ ...picked, scores })
      // 採った回の結果を丸ごと残す（Lighthouse Viewer で開ける。どの資源が遅いかなどの詳しい内訳）
      writeResult(`lighthouse-${label}/${app.name}${target.path.replaceAll('/', '_')}`, lhr)
    })
  }
}
