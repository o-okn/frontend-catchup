import { describe, expect, it } from 'vitest'
import { renderSuspended } from '@nuxt/test-utils/runtime'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import LabPage from '~/pages/lab/reactivity.vue'

describe('リアクティビティの実験', () => {
  it('100 件を描き、切り替えると完了数とタイトルが変わる', async () => {
    await renderSuspended(LabPage, { route: '/lab/reactivity' })
    expect(screen.getAllByRole('listitem')).toHaveLength(100)
    expect(screen.getByTestId('completed').textContent?.trim()).toBe('完了 33 / 100')
    await waitFor(() => expect(document.title).toBe('完了 33 件 | リアクティビティ'))

    await fireEvent.click(screen.getByText('タスク 1 を切り替える'))
    expect(screen.getByTestId('completed').textContent?.trim()).toBe('完了 34 / 100')
    expect(screen.getByRole('checkbox', { name: 'タスク 1' })).toHaveProperty('checked', true)
    await waitFor(() => expect(document.title).toBe('完了 34 件 | リアクティビティ'))

    await fireEvent.click(screen.getByText('関係ないカウンター: 0'))
    expect(screen.getByText('関係ないカウンター: 1')).toBeTruthy()
  })
})
