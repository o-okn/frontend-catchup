import type { User } from './api.ts'
import { createStore } from './store.ts'

/** ログイン中のユーザー。`undefined` はまだ確かめていない、`null` は未ログイン */
export const session = createStore<{ user: User | null | undefined }>({
  user: undefined,
})
