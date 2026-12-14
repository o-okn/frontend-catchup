import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { ReactivityLab } from './ReactivityLab'

afterEach(cleanup)

test('100 件を描き、切り替えると完了数とタイトルが変わる', () => {
  render(<ReactivityLab />)
  expect(screen.getAllByRole('listitem')).toHaveLength(100)
  expect(screen.getByTestId('completed').textContent).toBe('完了 33 / 100')
  expect(document.title).toBe('完了 33 件 | リアクティビティ')

  act(() => fireEvent.click(screen.getByText('タスク 1 を切り替える')))
  expect(screen.getByTestId('completed').textContent).toBe('完了 34 / 100')
  expect(document.title).toBe('完了 34 件 | リアクティビティ')
  expect(screen.getByRole('checkbox', { name: 'タスク 1' })).toHaveProperty(
    'checked',
    true,
  )

  act(() => fireEvent.click(screen.getByText('関係ないカウンター: 0')))
  expect(screen.getByText('関係ないカウンター: 1')).toBeTruthy()
})

test('memo ありに切り替えても同じように動く', () => {
  render(<ReactivityLab />)
  act(() =>
    fireEvent.click(screen.getByLabelText(/memo・useMemo・useCallback を使う/)),
  )
  act(() => fireEvent.click(screen.getByText('タスク 1 を切り替える')))
  expect(screen.getByTestId('completed').textContent).toBe('完了 34 / 100')
})
