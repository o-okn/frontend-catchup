import { Link, Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { RouteError } from '#/components/RouteStatus'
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
  // beforeLoad の失敗（API が落ちていてログインの状態を確かめられない）を受ける。
  // レイアウトごと描けないので、ヘッダーなしでこれだけが出る
  errorComponent: (props) => (
    <main className="mx-auto w-full max-w-2xl p-8">
      <RouteError {...props} />
    </main>
  ),
  component: AuthedLayout,
})

function AuthedLayout() {
  const { user } = Route.useRouteContext()
  const logoutFn = useServerFn(logout)
  return (
    <div className="mx-auto w-full max-w-2xl p-8">
      <header className="mb-6 flex items-center justify-between text-sm">
        <Link to="/" className="font-bold">
          タスク管理
        </Link>
        <div className="flex items-center gap-3">
          <span>{user.name}</span>
          <button
            type="button"
            className="underline"
            onClick={() => logoutFn()}
          >
            ログアウト
          </button>
        </div>
      </header>
      <Outlet />
    </div>
  )
}
