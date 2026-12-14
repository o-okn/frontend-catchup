import {
  Outlet,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { getCurrentUser, logout } from '#/server/auth'

// `_` で始まるファイルは URL に出ない（pathless）レイアウト。この下のルートはログイン必須
export const Route = createFileRoute('/_authed')({
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUser()
    if (!user) {
      throw redirect({ to: '/login', search: { redirect: location.href } })
    }
    return { user }
  },
  component: AuthedLayout,
})

function AuthedLayout() {
  const { user } = Route.useRouteContext()
  const router = useRouter()
  const logoutFn = useServerFn(logout)

  // ログアウト後、前のユーザーの loader の結果をルーターのキャッシュに残さない
  async function handleLogout() {
    await logoutFn()
    router.clearCache()
  }
  return (
    <>
      <div className="mx-auto flex w-full max-w-2xl items-center justify-end gap-3 px-8 pt-4 text-sm">
        <span>{user.name}</span>
        <button type="button" className="underline" onClick={handleLogout}>
          ログアウト
        </button>
      </div>
      <Outlet />
    </>
  )
}
