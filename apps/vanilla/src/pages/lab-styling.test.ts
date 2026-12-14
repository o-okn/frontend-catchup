import { afterEach, describe, expect, it } from 'vitest'
import { labStylingPage } from './lab-styling.ts'

const mount = () => {
  const root = document.createElement('div')
  document.body.append(root)
  labStylingPage({
    root,
    params: {},
    query: new URLSearchParams(),
    navigate: () => {},
    signal: new AbortController().signal,
  })
  const all = (testId: string) => [...root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`)]
  return { all, one: (testId: string) => all(testId)[0]! }
}

afterEach(() => {
  document.body.replaceChildren()
})

describe('スタイリングの実験', () => {
  it('見出しとカード 3 枚を描き、カード 1 が選択中', () => {
    const { all, one } = mount()
    expect(one('page-title').textContent).toBe('スタイリングの実験（vanilla）')
    expect(all('card-title').map((el) => el.textContent)).toEqual(['カード 1', 'カード 2', 'カード 3'])
    expect(all('card').map((el) => el.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    expect(one('card').classList.contains('lab-card--selected')).toBe(true)
  })

  it('カードを押すと選択が移り、強調の色はスタイルで当たる', () => {
    const { all, one } = mount()
    all('card')[1]!.click()
    expect(all('card').map((el) => el.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    expect(all('card')[0]!.classList.contains('lab-card--selected')).toBe(false)
    expect(all('card')[1]!.style.borderColor).toBe('#b45309')

    one('accent').click()
    expect(one('accent').textContent).toContain('紫')
    expect(all('card')[1]!.style.borderColor).toBe('#7c3aed')
    expect(all('card')[0]!.style.borderColor).toBe('')
  })
})
