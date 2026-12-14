import { describe, expect, it, vi } from 'vitest'
import { h } from './dom.ts'

describe('h', () => {
  it('文字列の子は HTML として解釈しない（XSS にならない）', () => {
    const el = h('p', null, '<img src=x onerror="alert(1)">')
    expect(el.querySelector('img')).toBeNull()
    expect(el.textContent).toBe('<img src=x onerror="alert(1)">')
  })

  it('プロパティ・属性・イベントを付ける', () => {
    const onClick = vi.fn()
    const el = h('button', {
      type: 'button',
      disabled: true,
      attrs: { 'aria-label': '閉じる' },
      on: { click: onClick },
    })
    expect(el.type).toBe('button')
    expect(el.disabled).toBe(true)
    expect(el.getAttribute('aria-label')).toBe('閉じる')
    el.disabled = false
    el.click()
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('null・false の子は飛ばす', () => {
    const el = h('ul', null, null, false, h('li', null, 1))
    expect(el.children).toHaveLength(1)
    expect(el.textContent).toBe('1')
  })
})
