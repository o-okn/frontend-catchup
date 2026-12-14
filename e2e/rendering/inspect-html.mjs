// 8 つのアプリのタスク一覧ページについて、サーバーが返す HTML を調べる（docs/10-rendering.md）。
// 依存を足さずに Node の fetch だけで動く。ブラウザでの観察（JS を切った表示・ハイドレーションのリクエスト）はしない。
//
// 使い方（API と 8 つのアプリを本番のビルドで立てておく。ポートは README）:
//   node e2e/rendering/inspect-html.mjs                  # 8 つ全部、/projects/1
//   node e2e/rendering/inspect-html.mjs next nuxt        # 指定したアプリだけ
//   MARKERS='トップページのワイヤーフレームを作る' PAGE_PATH=/projects/1/tasks/1 node e2e/rendering/inspect-html.mjs
//
// 環境変数: API_URL（既定 http://localhost:8787）、PAGE_PATH（既定 /projects/1）、
//           LOGIN_EMAIL・LOGIN_PASSWORD（既定はシードの aoi@example.com / password1234）、
//           MARKERS（探す文字列をカンマ区切りで。既定は API から取った 1 ページ目の 10 件のタイトル。
//                    指定すると、それぞれがマークアップに届いた時刻を出す）、
//           SHOW_CHUNKS=1（本文のかたまりが届いた時刻とバイト数も出す。ストリーミングを見る）

const API_URL = process.env.API_URL ?? 'http://localhost:8787'
const PAGE_PATH = process.env.PAGE_PATH ?? '/projects/1'
const EMAIL = process.env.LOGIN_EMAIL ?? 'aoi@example.com'
const PASSWORD = process.env.LOGIN_PASSWORD ?? 'password1234'

const APPS = {
  vanilla: 3000,
  next: 3001,
  tanstack: 3002,
  'react-router': 3003,
  nuxt: 3004,
  solid: 3005,
  svelte: 3006,
  angular: 3007,
}

// ハイドレーションのためにサーバーが HTML に入れるデータの目印（インラインの <script> の中身で見分ける）
const PAYLOADS = [
  ['Next.js の RSC Payload', /self\.__next_f\.push/],
  ['React Router の turbo-stream', /streamController\.enqueue/],
  ['React Router のルートの情報', /window\.__reactRouterContext =|window\.__reactRouterManifest/],
  ['TanStack Router の dehydrate', /\$_TSR/],
  ['Nuxt のペイロード', /^\s*\[/, (attrs) => /id="__NUXT_DATA__"/.test(attrs)],
  ['Nuxt の設定', /window\.__NUXT__/],
  ['Solid の sharedConfig', /_\$HY\.r\[/],
  ['SvelteKit の load の結果', /__sveltekit_|kit\.start/],
  ['Angular の転送キャッシュ', /./, (attrs) => /id="ng-state"/.test(attrs)],
]

const signIn = async () => {
  const res = await fetch(`${API_URL}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  })
  if (!res.ok) throw new Error(`ログインに失敗: ${res.status}`)
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
  return cookie
}

const expectedTitles = async (cookie) => {
  // 既定で探せるのは一覧のページ（/projects/:id）だけ。ほかのページは MARKERS で探すものを指定する
  const projectId = PAGE_PATH.match(/^\/projects\/(\d+)\/?$/)?.[1]
  if (!projectId) throw new Error(`${PAGE_PATH} は一覧のページではないので、MARKERS で探す文字列を指定する`)
  // ページの既定の 1 ページ目（10 件）と同じ並び
  const res = await fetch(`${API_URL}/api/projects/${projectId}/tasks?perPage=10`, { headers: { Cookie: cookie } })
  if (!res.ok) throw new Error(`タスクの取得に失敗: ${res.status}`)
  const body = await res.json()
  return body.items.map((t) => t.title)
}

const escapeHtml = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** 本文を少しずつ読み、届いた時刻（リクエストからの ms）を記録する */
const fetchTimed = async (url, cookie) => {
  const start = performance.now()
  // 圧縮させない。vite preview などの圧縮のミドルウェアが本文をためて、ストリーミングが見えなくなるため
  const headers = { Cookie: cookie, Accept: 'text/html', 'Accept-Encoding': 'identity' }
  const res = await fetch(url, { headers, redirect: 'manual' })
  const headersAt = performance.now() - start
  const chunks = []
  const decoder = new TextDecoder()
  let html = ''
  for await (const chunk of res.body) {
    const text = decoder.decode(chunk, { stream: true })
    html += text
    chunks.push({ at: performance.now() - start, bytes: chunk.byteLength, text })
  }
  return { res, headersAt, chunks, html, totalAt: performance.now() - start }
}

const analyze = (html, titles) => {
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map((m) => ({
    attrs: m[1],
    body: m[2],
  }))
  const markup = html.replace(/<script[^>]*>[\s\S]*?<\/script>/g, '')
  const inline = scripts.filter((s) => !/\ssrc=/.test(s.attrs) && s.body.trim() !== '')
  const external = scripts.filter((s) => /\ssrc=/.test(s.attrs)).length
  const preloads = [...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*>/g)].length
  const inScript = (title) => {
    const json = JSON.stringify(title).slice(1, -1)
    return inline.some((s) => s.body.includes(title) || s.body.includes(json))
  }
  const payloads = []
  for (const [name, bodyRe, attrsTest] of PAYLOADS) {
    const hit = inline.filter((s) => (attrsTest ? attrsTest(s.attrs) : true) && bodyRe.test(s.body))
    if (hit.length > 0) {
      const bytes = hit.reduce((n, s) => n + Buffer.byteLength(s.body), 0)
      payloads.push(`${name}（${hit.length} 個・${bytes} B）`)
    }
  }
  return {
    bytes: Buffer.byteLength(html),
    titlesInMarkup: titles.filter((t) => markup.includes(escapeHtml(t))).length,
    titlesInScript: titles.filter(inScript).length,
    hiddenStreamed: [...markup.matchAll(/<div hidden id="S:\d+"/g)].length,
    templates: [...markup.matchAll(/<template\b/g)].length,
    inlineScripts: inline.length,
    inlineScriptBytes: inline.reduce((n, s) => n + Buffer.byteLength(s.body), 0),
    externalScripts: external,
    modulepreloads: preloads,
    payloads,
  }
}

/** 探す文字列のどれかがマークアップに届いたのは何番目のかたまりで、何 ms か */
const firstTitleAt = (chunks, titles) => {
  let acc = ''
  for (const [i, c] of chunks.entries()) {
    acc += c.text
    const markup = acc.replace(/<script[^>]*>[\s\S]*?<\/script>/g, '')
    if (titles.some((t) => markup.includes(escapeHtml(t)))) return { index: i + 1, at: c.at }
  }
  return undefined
}

const timelines = []

const main = async () => {
  const names = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(APPS)
  const cookie = await signIn()
  const markers = process.env.MARKERS?.split(',').filter(Boolean)
  const titles = markers ?? (await expectedTitles(cookie))
  console.log(
    markers
      ? `# ${PAGE_PATH}（${EMAIL} でログイン、${markers.map((m) => `「${m}」`).join('・')}を探す）\n`
      : `# ${PAGE_PATH}（${EMAIL} でログイン、1 ページ目の ${titles.length} 件のタイトルを探す）\n`,
  )
  console.log(
    '| アプリ | ステータス | HTML | ヘッダーまで | 全部届くまで | かたまり | 届いた（何個目・時刻） | 見つかった数（マークアップ / script） | インラインの script | 外部の script・modulepreload | ハイドレーションのデータ |',
  )
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const name of names) {
    const port = APPS[name]
    if (!port) throw new Error(`知らないアプリ: ${name}`)
    const r = await fetchTimed(`http://localhost:${port}${PAGE_PATH}`, cookie)
    const a = analyze(r.html, titles)
    const first = firstTitleAt(r.chunks, titles)
    const hidden = a.hiddenStreamed > 0 ? `（\`<div hidden>\` ${a.hiddenStreamed} 個）` : ''
    console.log(
      [
        name,
        `${r.res.status}${r.res.status >= 300 && r.res.status < 400 ? ` → ${r.res.headers.get('location')}` : ''}`,
        `${(a.bytes / 1024).toFixed(1)} KB`,
        `${r.headersAt.toFixed(0)}ms`,
        `${r.totalAt.toFixed(0)}ms`,
        r.chunks.length,
        markers
          ? markers
              .map((m) => {
                const at = firstTitleAt(r.chunks, [m])
                return at ? `${at.index} 個目・${at.at.toFixed(0)}ms` : '—'
              })
              .join(' / ') + hidden
          : first
            ? `${first.index} 個目・${first.at.toFixed(0)}ms${hidden}`
            : '—',
        `${a.titlesInMarkup} / ${a.titlesInScript}`,
        `${a.inlineScripts} 個・${(a.inlineScriptBytes / 1024).toFixed(1)} KB`,
        `${a.externalScripts}・${a.modulepreloads}`,
        a.payloads.join('、') || '—',
      ].join(' | ').replace(/^/, '| ').replace(/$/, ' |'),
    )
    timelines.push(`- ${name}: ${r.chunks.map((c) => `${c.at.toFixed(0)}ms ${c.bytes}B`).join(' → ')}`)
  }
  if (process.env.SHOW_CHUNKS === '1') console.log(`\n本文のかたまり（リクエストからの時刻・バイト数）\n\n${timelines.join('\n')}`)
}

await main()
