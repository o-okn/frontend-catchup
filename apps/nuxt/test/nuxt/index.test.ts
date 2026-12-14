import { describe, expect, it } from 'vitest'
import { registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import { screen } from '@testing-library/vue'
import IndexPage from '~/pages/index.vue'

describe('プロジェクトの一覧', () => {
  it('サーバールートから取ったプロジェクトを並べる', async () => {
    registerEndpoint('/api/projects', () => ({
      items: [
        { id: 1, name: 'Web サイトのリニューアル', description: '説明 1', createdAt: '', updatedAt: '' },
        { id: 2, name: '社内ツール', description: '説明 2', createdAt: '', updatedAt: '' },
      ],
    }))

    await renderSuspended(IndexPage)

    expect(screen.getByRole('heading', { name: 'プロジェクト' })).toBeDefined()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('Web サイトのリニューアル')).toBeDefined()
  })
})
