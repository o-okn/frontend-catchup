import { h } from '../lib/dom.ts'
import type { Page } from '../lib/router.ts'

export const notFoundPage: Page = ({ root }) => {
  root.replaceChildren(
    h(
      'main',
      null,
      h('h1', { textContent: 'ページが見つかりません' }),
      h('a', { href: '/projects', textContent: 'プロジェクト一覧へ' }),
    ),
  )
}
