export type Listener<S> = (state: S, prev: S) => void

export type Store<S> = {
  get: () => S
  set: (next: Partial<S> | ((state: S) => Partial<S>)) => void
  subscribe: (listener: Listener<S>) => () => void
}

/** 状態を 1 か所に持ち、変わったら購読者に知らせるだけの入れ物 */
export const createStore = <S extends object>(initial: S): Store<S> => {
  let state = initial
  const listeners = new Set<Listener<S>>()
  return {
    get: () => state,
    set: (next) => {
      const prev = state
      const patch = typeof next === 'function' ? next(state) : next
      state = { ...state, ...patch }
      for (const listener of listeners) listener(state, prev)
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
