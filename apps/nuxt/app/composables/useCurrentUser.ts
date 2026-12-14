export type CurrentUser = { id: string; name: string; email: string }

// ログイン中のユーザー。useState なので、サーバーで入れた値が payload でブラウザに渡る
export const useCurrentUser = () => useState<CurrentUser | null>('current-user', () => null)

// サーバーでは useRequestFetch がブラウザの Cookie を付けて自分のサーバールートを呼ぶ
export const fetchCurrentUser = async (): Promise<CurrentUser | null> => {
  // Nuxt の composable は await より前に呼ぶ（await の後は Nuxt のコンテキストの外になる）
  const user = useCurrentUser()
  const requestFetch = useRequestFetch()
  user.value = await requestFetch('/api/session')
  return user.value
}
