import { expect, test } from 'vitest'
import { toApiQuery, validateTaskSearch } from './task-search'

test('検索パラメータを読む。既定値は undefined にする', () => {
  expect(
    validateTaskSearch({
      status: 'todo',
      assigneeId: 'user-ren',
      q: ' 画面 ',
      sort: 'dueAt',
      order: 'asc',
      page: 3,
    }),
  ).toEqual({
    status: 'todo',
    assigneeId: 'user-ren',
    q: '画面',
    sort: 'dueAt',
    order: 'asc',
    page: 3,
  })
  expect(
    validateTaskSearch({ sort: 'createdAt', order: 'desc', page: 1, q: '' }),
  ).toEqual({})
})

test('知らない値や違う型は捨てる（API に投げて 400 にしない）', () => {
  expect(
    validateTaskSearch({
      status: 'archived',
      sort: 'id',
      order: 'up',
      page: -1,
      q: ['a'],
    }),
  ).toEqual({})
  expect(validateTaskSearch({ page: 1.5 })).toEqual({})
  // 手で書いた `?page="2"` のような文字列でも数にする
  expect(validateTaskSearch({ page: '2' })).toEqual({ page: 2 })
  // `?q=404` は数で届く。キーワードとしては文字列に戻す
  expect(validateTaskSearch({ q: 404, assigneeId: 7 })).toEqual({
    q: '404',
    assigneeId: '7',
  })
})

test('API のクエリを作る', () => {
  expect(toApiQuery({ page: 2, status: 'done' })).toMatchObject({
    status: 'done',
    page: '2',
    perPage: '10',
  })
})
