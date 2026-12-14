// ログイン必須のページに付ける（definePageMeta({ middleware: 'auth' })）
export default defineNuxtRouteMiddleware(async (to) => {
  const nuxtApp = useNuxtApp()
  // 最初の表示ではサーバーで確かめ済み。ブラウザでのハイドレーション中はもう一度呼ばない
  const hydrating = import.meta.client && nuxtApp.isHydrating && nuxtApp.payload.serverRendered
  const user = hydrating ? useCurrentUser().value : await fetchCurrentUser()
  if (!user) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }
})
