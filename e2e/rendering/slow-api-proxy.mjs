// 一部の API だけを遅くする中継（docs/10-rendering.md のストリーミングの実験）。依存なし。
// API の API_DELAY_MS はすべてを同じだけ遅らせるので、「遅い部分だけを後から流す」が見えにくい。
// これはパスが SLOW_PATH（正規表現）に合うリクエストだけを SLOW_MS 遅らせて API に渡す。
//
// 使い方:
//   node e2e/rendering/slow-api-proxy.mjs                          # :8788 → :8787、コメントだけ 3 秒遅らせる
//   SLOW_PATH='/tasks(\?|$)' SLOW_MS=2000 node e2e/rendering/slow-api-proxy.mjs
// アプリのサーバーの API の URL をこちらに向ける（Nuxt は NUXT_API_URL、vanilla は VITE_API_URL で再ビルド、他は API_URL）。
//   API_URL=http://localhost:8788 PORT=3005 node apps/solid/.output/server/index.mjs

import { createServer } from 'node:http'

const TARGET = process.env.TARGET_URL ?? 'http://localhost:8787'
const PORT = Number(process.env.PROXY_PORT ?? 8788)
const SLOW_PATH = new RegExp(process.env.SLOW_PATH ?? '/comments')
const SLOW_MS = Number(process.env.SLOW_MS ?? 3000)

const server = createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (SLOW_PATH.test(req.url)) await new Promise((r) => setTimeout(r, SLOW_MS))
  const headers = { ...req.headers }
  delete headers.host
  delete headers.connection
  try {
    const upstream = await fetch(new URL(req.url, TARGET), {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
      redirect: 'manual',
    })
    const out = {}
    upstream.headers.forEach((value, key) => {
      // fetch は本文を展開済みなので、長さと圧縮のヘッダーは付け直させる
      if (!['content-encoding', 'content-length', 'transfer-encoding', 'set-cookie'].includes(key)) out[key] = value
    })
    const cookies = upstream.headers.getSetCookie()
    if (cookies.length > 0) out['set-cookie'] = cookies
    res.writeHead(upstream.status, out)
    res.end(Buffer.from(await upstream.arrayBuffer()))
  } catch (error) {
    res.writeHead(502).end(String(error))
  }
})

server.listen(PORT, () => {
  console.log(`:${PORT} → ${TARGET}（${SLOW_PATH} に合うものだけ ${SLOW_MS}ms 遅らせる）`)
})
