export type Navigate = (to: string, options?: { replace?: boolean }) => void

export type PageContext = {
  /** ページが描画してよい要素 */
  root: HTMLElement
  params: Record<string, string>
  query: URLSearchParams
  navigate: Navigate
  /** ページを離れると abort される。イベントリスナーと fetch の後片付けに使う */
  signal: AbortSignal
}

export type Page = (ctx: PageContext) => void

export type Route = { path: string; page: Page }

/** `/projects/:projectId` のようなパターンと pathname を比べ、合えばパラメータを返す */
export const matchPath = (
  pattern: string,
  pathname: string,
): Record<string, string> | null => {
  const want = pattern.split('/').filter(Boolean)
  const got = pathname.split('/').filter(Boolean)
  if (want.length !== got.length) return null
  const params: Record<string, string> = {}
  for (const [i, part] of want.entries()) {
    const value = got[i] ?? ''
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(value)
    else if (part !== value) return null
  }
  return params
}

type RouterOptions = {
  root: HTMLElement
  routes: Route[]
  notFound: Page
}

/**
 * History API でのルーティング。
 * - `<a href="/...">` のクリックを横取りして `pushState` し、ページを描き直す
 * - 戻る・進むは `popstate` で拾う
 * - ページを切り替えるとき、前のページの `signal` を abort して後片付けさせる
 */
export const createRouter = ({ root, routes, notFound }: RouterOptions) => {
  let current: AbortController | null = null
  const lifetime = new AbortController()

  const render = () => {
    current?.abort()
    current = new AbortController()
    const { pathname, search } = window.location
    let page = notFound
    let params: Record<string, string> = {}
    for (const route of routes) {
      const matched = matchPath(route.path, pathname)
      if (matched) {
        page = route.page
        params = matched
        break
      }
    }
    root.replaceChildren()
    page({
      root,
      params,
      query: new URLSearchParams(search),
      navigate,
      signal: current.signal,
    })
  }

  const navigate: Navigate = (to, options = {}) => {
    if (options.replace) window.history.replaceState(null, '', to)
    else window.history.pushState(null, '', to)
    render()
  }

  const onClick = (event: MouseEvent) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    const target = event.target
    if (!(target instanceof Element)) return
    const anchor = target.closest('a')
    if (!anchor || anchor.target || anchor.hasAttribute('download')) return
    const url = new URL(anchor.href, window.location.href)
    if (url.origin !== window.location.origin) return
    event.preventDefault()
    navigate(url.pathname + url.search + url.hash)
  }

  return {
    navigate,
    start: () => {
      window.addEventListener('popstate', render, { signal: lifetime.signal })
      document.addEventListener('click', onClick, { signal: lifetime.signal })
      render()
    },
    stop: () => {
      lifetime.abort()
      current?.abort()
    },
  }
}
