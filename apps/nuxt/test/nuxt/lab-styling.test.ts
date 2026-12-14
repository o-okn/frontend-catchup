import { describe, expect, it } from 'vitest'
import { renderSuspended } from '@nuxt/test-utils/runtime'
import { fireEvent, screen } from '@testing-library/vue'
import LabPage from '~/pages/lab/styling.vue'

describe('スタイリングの実験', () => {
  it('見出しとカード 3 枚を描き、押したカードに選択が移る', async () => {
    await renderSuspended(LabPage, { route: '/lab/styling' })
    expect(screen.getByTestId('page-title').textContent?.trim()).toBe('スタイリングの実験（Nuxt）')
    const cards = screen.getAllByTestId('card')
    expect(cards).toHaveLength(3)
    expect(cards.map(card => card.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    expect(cards[0]!.classList.contains('selected')).toBe(true)

    await fireEvent.click(cards[1]!)
    expect(cards.map(card => card.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    expect(cards[1]!.classList.contains('selected')).toBe(true)
    expect(cards[0]!.classList.contains('selected')).toBe(false)
  })

  // v-bind() の CSS 変数は確かめない。テストが読む Vue の Node 向けのビルド（runtime-dom.cjs.js）では useCssVars が何もしないため。
  // 枠の色はブラウザで観察する（docs/14-styling.md）
  it('強調の色のボタンで、表示が橙と紫を行き来する', async () => {
    await renderSuspended(LabPage, { route: '/lab/styling' })
    const button = screen.getByTestId('accent')
    expect(button.textContent).toContain('今: 橙')
    await fireEvent.click(button)
    expect(button.textContent).toContain('今: 紫')
    await fireEvent.click(button)
    expect(button.textContent).toContain('今: 橙')
  })
})
