/** データ取得の 3 つの状態。どの画面もこの形で「読み込み中・失敗・成功」を持つ */
export type Load<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }
