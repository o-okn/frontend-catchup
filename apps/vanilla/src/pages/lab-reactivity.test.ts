import { afterEach, describe, expect, it } from 'vitest'
import { labReactivityPage } from './lab-reactivity.ts'

const mount = () => {
  const root = document.createElement('div')
  document.body.append(root)
  const controller = new AbortController()
  labReactivityPage({
    root,
    params: {},
    query: new URLSearchParams(),
    navigate: () => {},
    signal: controller.signal,
  })
  const q = (selector: string) => {
    const el = root.querySelector<HTMLElement>(selector)
    if (!el) throw new Error(`${selector} がありません`)
    return el
  }
  return { root, q }
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('リアクティビティの実験', () => {
  it('100 件を描き、完了数とタイトルを出す', () => {
    const { root, q } = mount()
    expect(root.querySelectorAll('li')).toHaveLength(100)
    expect(q('[data-testid="completed"]').textContent).toBe('完了 33 / 100')
    expect(document.title).toBe('完了 33 件 | リアクティビティ')
    expect(q('#lab-counts').textContent).toContain('page=1 rows=100 derived=1 effect=1')
  })

  it('1 件を切り替えると、直すのはその行だけ', () => {
    const { root, q } = mount()
    const first = root.querySelector('li')
    q('#toggle').click()
    expect(q('[data-testid="completed"]').textContent).toBe('完了 34 / 100')
    expect(document.title).toBe('完了 34 件 | リアクティビティ')
    expect(root.querySelector('li')).toBe(first)
    expect(root.querySelector<HTMLInputElement>('li input')?.checked).toBe(true)
    expect(q('#lab-counts').textContent).toContain('page=1 rows=1 derived=1 effect=1')
  })

  it('関係ないカウンターでは、行も完了数も動かない', () => {
    const { q } = mount()
    q('#increment').click()
    expect(q('#increment').textContent).toBe('関係ないカウンター: 1')
    expect(q('#lab-counts').textContent).toContain('page=1 rows=0 derived=0 effect=0')
  })
})
