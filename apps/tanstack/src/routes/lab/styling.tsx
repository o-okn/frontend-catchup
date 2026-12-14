import { createFileRoute } from '@tanstack/react-router'
import { StylingLab } from '#/components/StylingLab'

// API を呼ばない実験のページ。_authed の外に置くので、ログインは要らない
export const Route = createFileRoute('/lab/styling')({
  component: StylingLab,
})
