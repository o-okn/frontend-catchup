import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'

// <Link> はルーターの中でしか描けないので、部品だけを描く小さなルーターに入れる
export async function renderInRouter(ui: React.ReactNode, url = '/') {
  const router = createRouter({
    // 中身はどの URL でも同じ部品。ページ送りの <Link search> のために URL だけは指定できる
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  render(<RouterProvider router={router} />)
  await router.load()
}
