import { expect, test } from 'vitest'
import { toFieldErrors, toTaskJson, toTaskValues } from './task-form'

test('FormData でもオブジェクトでも同じ形に揃える。足りない項目・文字列でないものは空文字', () => {
  const form = new FormData()
  form.set('title', 'タイトル')
  expect(toTaskValues(form)).toMatchObject({ title: 'タイトル', body: '' })
  expect(toTaskValues({ title: 1, status: 'done' })).toMatchObject({
    title: '',
    status: 'done',
  })
  expect(toTaskValues(null).title).toBe('')
})

test('知らない選択肢は送らず、空の期限・担当者は null', () => {
  expect(
    toTaskJson({
      title: 't',
      body: '',
      status: 'archived',
      priority: 'low',
      dueAt: '',
      assigneeId: '',
    }),
  ).toEqual({
    title: 't',
    body: '',
    status: undefined,
    priority: 'low',
    dueAt: null,
    assigneeId: null,
  })
})

test('422 の issues を入力欄ごとに分け、入力欄にないものは全体へ', () => {
  expect(
    toFieldErrors([
      { path: 'title', message: '短すぎる' },
      { path: 'tagIds.0', message: 'このプロジェクトにないタグ' },
    ]),
  ).toEqual({
    fieldErrors: { title: '短すぎる' },
    others: ['このプロジェクトにないタグ'],
  })
})
