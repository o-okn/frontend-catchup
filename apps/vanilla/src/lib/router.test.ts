import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRouter, matchPath, type PageContext } from './router.ts'

describe('matchPath', () => {
  it.each([
    ['/projects', '/projects', {}],
    ['/projects/:projectId', '/projects/12', { projectId: '12' }],
    ['/projects/:projectId', '/projects/12/', { projectId: '12' }],
    ['/projects/:projectId', '/projects', null],
    ['/projects', '/tasks', null],
  ])('%s と %s', (pattern, pathname, expected) => {
    expect(matchPath(pattern, pathname)).toEqual(expected)
  })
})

describe('createRouter', () => {
  let stop = () => {}
  afterEach(() => {
    stop()
    document.body.replaceChildren()
    window.history.replaceState(null, '', '/')
  })

  const setup = (path: string) => {
    window.history.replaceState(null, '', path)
    const root = document.createElement('div')
    document.body.append(root)
    const contexts: { name: string; ctx: PageContext }[] = []
    const page = (name: string) => (ctx: PageContext) => {
      contexts.push({ name, ctx })
      const link = document.createElement('a')
      link.href = '/projects/7?status=todo'
      link.textContent = 'link'
      const external = document.createElement('a')
      external.href = 'https://example.com/'
      external.textContent = 'external'
      ctx.root.replaceChildren(link, external)
    }
    const router = createRouter({
      root,
      routes: [
        { path: '/projects', page: page('projects') },
        { path: '/projects/:projectId', page: page('tasks') },
      ],
      notFound: page('notFound'),
    })
    router.start()
    stop = router.stop
    return { root, contexts, router }
  }

  it('今の URL に合うページを描く', () => {
    const { contexts } = setup('/projects')
    expect(contexts.map((c) => c.name)).toEqual(['projects'])
  })

  it('合うルートがなければ notFound', () => {
    const { contexts } = setup('/nope')
    expect(contexts.map((c) => c.name)).toEqual(['notFound'])
  })

  it('リンクのクリックを横取りして pushState し、前のページの signal を abort する', () => {
    const { root, contexts } = setup('/projects')
    root.querySelector<HTMLAnchorElement>('a[href^="/projects/7"]')?.click()
    expect(window.location.pathname).toBe('/projects/7')
    expect(contexts.map((c) => c.name)).toEqual(['projects', 'tasks'])
    expect(contexts[0]?.ctx.signal.aborted).toBe(true)
    expect(contexts[1]?.ctx.params).toEqual({ projectId: '7' })
    expect(contexts[1]?.ctx.query.get('status')).toBe('todo')
  })

  it('別 Origin のリンクは横取りしない', () => {
    const { root, contexts } = setup('/projects')
    const listener = vi.fn((event: MouseEvent) => event.preventDefault())
    document.addEventListener('click', listener)
    root.querySelector<HTMLAnchorElement>('a[href^="https"]')?.click()
    document.removeEventListener('click', listener)
    expect(contexts).toHaveLength(1)
    expect(window.location.pathname).toBe('/projects')
  })

  it('戻る（popstate）で描き直す', () => {
    const { router, contexts } = setup('/projects')
    router.navigate('/projects/3')
    window.history.replaceState(null, '', '/projects')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(contexts.map((c) => c.name)).toEqual(['projects', 'tasks', 'projects'])
  })
})
