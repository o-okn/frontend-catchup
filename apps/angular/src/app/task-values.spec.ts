import { HttpErrorResponse } from '@angular/common/http';
import { toFieldErrors, toSaveFailure, toTaskJson } from './task-values';

describe('フォームの値を API の本文にする', () => {
  it('空の期限・担当者は null、知らない選択肢は送らない', () => {
    expect(
      toTaskJson({
        title: 'タイトル',
        body: '',
        status: 'unknown',
        priority: 'high',
        dueAt: '',
        assigneeId: '',
      }),
    ).toEqual({
      title: 'タイトル',
      body: '',
      status: undefined,
      priority: 'high',
      dueAt: null,
      assigneeId: null,
    });
  });
});

describe('API の失敗をフォームに出す形にする', () => {
  it('422 の issues を入力欄ごとに分け、入力欄にないものは全体のメッセージへ', () => {
    expect(
      toFieldErrors([
        { path: 'title', message: 'Too small' },
        { path: 'title', message: '2 つ目は捨てる' },
        { path: 'tagIds.0', message: 'タグが不正です' },
      ]),
    ).toEqual({ fieldErrors: { title: 'Too small' }, others: ['タグが不正です'] });
  });

  const failure = (status: number, error: unknown = null) =>
    toSaveFailure(new HttpErrorResponse({ status, error }));

  it('422 は「入力を確かめてください」と入力欄のエラー', () => {
    expect(
      failure(422, {
        error: {
          code: 'invalid_reference',
          message: '参照先が不正です',
          issues: [
            { path: 'assigneeId', message: 'メンバーではありません' },
            { path: 'tagIds.0', message: 'タグが不正です' },
          ],
        },
      }),
    ).toEqual({
      unauthorized: false,
      message: '入力を確かめてください。タグが不正です',
      fieldErrors: { assigneeId: 'メンバーではありません' },
    });
  });

  it('403・404 は「見つかりません」、401 はログイン画面へ送る印、他はステータス', () => {
    expect(failure(403).message).toBe('見つかりません（削除されたか、メンバーではありません）');
    expect(failure(404).message).toBe('見つかりません（削除されたか、メンバーではありません）');
    expect(failure(401).unauthorized).toBe(true);
    expect(failure(503).message).toBe('保存できませんでした（503）');
  });
});
