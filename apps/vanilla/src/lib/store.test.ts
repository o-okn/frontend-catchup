import { describe, expect, it, vi } from 'vitest'
import { createStore } from './store.ts'

describe('createStore', () => {
  it('set すると、新しい状態と前の状態を購読者に渡す', () => {
    const store = createStore({ count: 0, name: 'a' })
    const listener = vi.fn()
    store.subscribe(listener)
    store.set((s) => ({ count: s.count + 1 }))
    expect(store.get()).toEqual({ count: 1, name: 'a' })
    expect(listener).toHaveBeenCalledWith({ count: 1, name: 'a' }, { count: 0, name: 'a' })
  })

  it('購読をやめると呼ばれない', () => {
    const store = createStore({ count: 0 })
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    unsubscribe()
    store.set({ count: 1 })
    expect(listener).not.toHaveBeenCalled()
  })
})
