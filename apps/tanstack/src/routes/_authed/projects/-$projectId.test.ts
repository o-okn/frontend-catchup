import { expect, test, vi } from 'vitest'

vi.mock('#/server/projects', () => ({ getProject: vi.fn() }))

const { Route } = await import('./$projectId')

test('URL の projectId は正の整数だけを受け、number にする', () => {
  const parse = Route.options.params?.parse
  if (!parse) throw new Error('params.parse がない')
  expect(parse({ projectId: '12' })).toEqual({ projectId: 12 })
  // false はこのルートに合わないという意味。どこにも合わなければ notFoundComponent が出る
  for (const bad of ['0', '-1', 'abc', '01']) {
    expect(parse({ projectId: bad })).toBe(false)
  }
})
