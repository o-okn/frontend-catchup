import { describe, expect, it, vi } from 'vitest'
import { h } from './dom.ts'
import { reconcileList, setText } from './list.ts'

type Item = { id: number; label: string }

const setup = () => {
  const container = h('ul')
  const create = vi.fn((item: Item) => h('li', { textContent: item.label }))
  const update = vi.fn((el: HTMLElement, item: Item) => setText(el, item.label))
  const render = (items: Item[]) =>
    reconcileList(container, items, { key: (item) => item.id, create, update })
  const texts = () => [...container.children].map((el) => el.textContent)
  return { container, create, update, render, texts }
}

describe('reconcileList', () => {
  it('キーが同じ要素は作り直さずに使い回し、中身だけを直す', () => {
    const { container, create, update, render, texts } = setup()
    render([
      { id: 1, label: 'a' },
      { id: 2, label: 'b' },
    ])
    const [first, second] = container.children
    render([
      { id: 1, label: 'a2' },
      { id: 2, label: 'b' },
    ])
    expect(texts()).toEqual(['a2', 'b'])
    expect(container.children[0]).toBe(first)
    expect(container.children[1]).toBe(second)
    expect(create).toHaveBeenCalledTimes(2)
    expect(update).toHaveBeenCalledTimes(2)
  })

  it('並べ替え・追加・削除', () => {
    const { container, render, texts, create } = setup()
    render([1, 2, 3].map((id) => ({ id, label: String(id) })))
    const three = container.children[2]
    render([3, 1, 4].map((id) => ({ id, label: String(id) })))
    expect(texts()).toEqual(['3', '1', '4'])
    expect(container.children[0]).toBe(three)
    expect(create).toHaveBeenCalledTimes(4)
  })

  it('同じオブジェクトなら update を呼ばない', () => {
    const { render, update } = setup()
    const items = [{ id: 1, label: 'a' }]
    render(items)
    render(items)
    expect(update).not.toHaveBeenCalled()
  })
})
