import { createFileRoute } from '@tanstack/react-router'
import { ReactivityLab } from '#/components/ReactivityLab'

// API を呼ばない実験のページ。_authed の外に置くので、ログインは要らない
export const Route = createFileRoute('/lab/reactivity')({
  component: ReactivityLab,
})
