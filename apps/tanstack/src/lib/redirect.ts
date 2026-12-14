// ログイン後に戻す先。外のサイトへ飛ばされないよう、自分のアプリの中のパスだけを通す
export function safeRedirect(value: unknown): string {
  if (typeof value !== 'string') return '/'
  // ブラウザは URL のタブ・改行を取り除き、\ を / とみなす。/\t/evil.example.com が //evil.example.com になるので弾く
  if ([...value].some((c) => c <= '\u001f' || c === '\u007f' || c === '\\')) {
    return '/'
  }
  if (!value.startsWith('/') || value.startsWith('//')) return '/'
  return value
}
