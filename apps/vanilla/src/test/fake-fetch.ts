export type Call = {
  method: string
  url: URL
  body: unknown
  credentials: RequestCredentials | undefined
}

type Handler = (call: Call) => Response | Promise<Response>

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const abortError = () => new DOMException('The operation was aborted.', 'AbortError')

/** API の代わりに応答を返す `fetch`。呼ばれた内容を `calls` に残し、`signal` の中断にも従う */
export const createFakeFetch = (handler: Handler) => {
  const calls: Call[] = []
  const fetchFn: typeof fetch = (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const call: Call = {
      method: (init.method ?? 'GET').toUpperCase(),
      url,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      credentials: init.credentials,
    }
    calls.push(call)
    const signal = init.signal
    if (signal?.aborted) return Promise.reject(abortError())
    return new Promise<Response>((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(abortError()))
      Promise.resolve(handler(call)).then(resolve, reject)
    })
  }
  return { fetchFn, calls }
}

/** 後から `resolve` できる Promise。ローディング中の画面を確かめるのに使う */
export const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}
