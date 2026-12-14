import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'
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
  const logoutFn = useServerFn(logout)
  return (
    <>
      <div className="mx-auto flex w-full max-w-2xl items-center justify-end gap-3 px-8 pt-4 text-sm">
        <span>{user.name}</span>
        <button type="button" className="underline" onClick={() => logoutFn()}>
          ログアウト
        </button>
      </div>
      <Outlet />
    </>
  )
}
