import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'

// <Link> はルーターの中でしか描けないので、部品だけを描く小さなルーターに入れる
export async function renderInRouter(ui: React.ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory(),
  })
  render(<RouterProvider router={router} />)
  await router.load()
}
