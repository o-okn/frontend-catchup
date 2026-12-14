import { parseTaskQuery, toApiParams, toQueryParams } from './task-query';

describe('parseTaskQuery', () => {
  it('URL の検索パラメータを読む。既定値は undefined にする', () => {
    expect(
      parseTaskQuery({
        status: 'todo',
        assigneeId: 'user-ren',
        q: ' 画面 ',
        sort: 'dueAt',
        order: 'asc',
        page: '3',
      }),
    ).toEqual({
      status: 'todo',
      assigneeId: 'user-ren',
      q: '画面',
      sort: 'dueAt',
      order: 'asc',
      page: 3,
    });
    // JS なしの GET のフォームは空の項目も送る
    expect(
      toQueryParams(
        parseTaskQuery({ q: '', status: '', assigneeId: '', sort: 'createdAt', order: 'desc' }),
      ),
    ).toEqual({});
  });

  it('知らない値は捨てる（API に投げて 400 にしない）', () => {
    expect(
      toQueryParams(parseTaskQuery({ status: 'archived', sort: 'id', order: 'up', page: '-1' })),
    ).toEqual({});
    expect(parseTaskQuery({ page: '1.5' }).page).toBeUndefined();
    expect(parseTaskQuery({ status: ['done', 'todo'] }).status).toBe('done');
    expect(parseTaskQuery({ q: 'a'.repeat(150) }).q).toHaveLength(100);
  });

  it('API のクエリには 1 ページの件数を足す', () => {
    expect(toApiParams({ status: 'doing', page: 2 })).toEqual({
      status: 'doing',
      page: '2',
      perPage: '10',
    });
  });
});
