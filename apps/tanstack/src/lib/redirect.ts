// ログイン後に戻す先。外のサイトへ飛ばされないよう、自分のアプリの中のパスだけを通す
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string') return '/'
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.startsWith('/\\')
  ) {
    return '/'
  }
  return value
}
