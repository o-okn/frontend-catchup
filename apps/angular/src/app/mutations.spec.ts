import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { fireEvent, render, screen } from '@testing-library/angular';
import { appConfig } from './app.config';
import { Auth } from './auth';
import { Comments } from './project/comments';

const api = 'http://localhost:8787';
const aoi = { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' };
const project = {
  id: 1,
  name: 'Web サイトのリニューアル',
  description: '説明 1',
  createdAt: '',
  updatedAt: '',
  members: [
    { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com', role: 'owner' },
    { id: 'user-ren', name: '鈴木 蓮', email: 'ren@example.com', role: 'member' },
  ],
  tags: [],
};
const task = {
  id: 3,
  projectId: 1,
  title: 'トップページのデザイン案',
  body: '本文',
  status: 'doing',
  priority: 'high',
  dueAt: '2026-12-01',
  assignee: { id: 'user-ren', name: '鈴木 蓮' },
  tags: [],
  createdAt: '',
  updatedAt: '',
};
const unprocessable = { status: 422, statusText: 'Unprocessable Entity' };

// アプリと同じルートと設定で、HTTP だけをテスト用に差し替える
const open = async (url: string) => {
  TestBed.configureTestingModule({
    providers: [...appConfig.providers, provideHttpClientTesting()],
  });
  const harness = await RouterTestingHarness.create();
  const http = TestBed.inject(HttpTestingController);
  const navigation = harness.navigateByUrl(url);
  (await vi.waitFor(() => http.expectOne(`${api}/api/auth/get-session`))).flush({
    session: {},
    user: aoi,
  });
  await navigation;
  (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1`))).flush(project);
  return { http, router: TestBed.inject(Router) };
};

const type = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });

describe('タスクの作成', () => {
  it('422 は入力欄の横に出し、打った値を残す。直して送ると、作ったタスクの詳細へ', async () => {
    const { http, router } = await open('/projects/1/tasks/new');

    await screen.findByRole('heading', { name: 'タスクを作る' });
    type('タイトル', '  ');
    type('本文', '残る本文');
    // 担当者の選択肢は、親（プロジェクトのヘッダー）が読んだメンバー
    await screen.findByRole('option', { name: '鈴木 蓮' });
    const assignee = screen.getByRole<HTMLSelectElement>('combobox', { name: '担当者' });
    // ブラウザと同じく input と change の両方を出す（[formField] は input を聞く）
    assignee.value = 'user-ren';
    fireEvent.input(assignee);
    fireEvent.change(assignee);
    fireEvent.click(screen.getByRole('button', { name: '作成' }));

    const req = await vi.waitFor(() => http.expectOne(`${api}/api/projects/1/tasks`));
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({
      title: '  ',
      body: '残る本文',
      status: 'todo',
      priority: 'medium',
      dueAt: null,
      assigneeId: 'user-ren',
    });
    // 送っている間は押せない
    expect(
      (await screen.findByRole<HTMLButtonElement>('button', { name: '保存中…' })).disabled,
    ).toBe(true);
    req.flush(
      {
        error: {
          code: 'validation_failed',
          message: '入力が不正です',
          issues: [{ path: 'title', message: 'Too small' }],
        },
      },
      unprocessable,
    );

    expect((await screen.findByRole('alert')).textContent).toContain('入力を確かめてください');
    const title = screen.getByLabelText('タイトル');
    expect(title.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(title.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Too small',
    );
    expect(screen.getByLabelText<HTMLTextAreaElement>('本文').value).toBe('残る本文');
    expect(assignee.value).toBe('user-ren');

    // 打ち直すとその欄のエラーは消える
    type('タイトル', '新しいタスク');
    await vi.waitFor(() => expect(title.getAttribute('aria-invalid')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: '作成' }));
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1/tasks`))).flush(
      { ...task, id: 99, title: '新しいタスク' },
      { status: 201, statusText: 'Created' },
    );

    await vi.waitFor(() => expect(router.url).toBe('/projects/1/tasks/99'));
    // 詳細は新しく API から読む
    await vi.waitFor(() => http.expectOne(`${api}/api/tasks/99`));
  });

  it('続けて押しても 1 回しか送らない', async () => {
    const { http } = await open('/projects/1/tasks/new');

    await screen.findByRole('heading', { name: 'タスクを作る' });
    type('タイトル', '1 回だけ');
    const form = screen.getByRole('button', { name: '作成' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    await vi.waitFor(() => http.expectOne(`${api}/api/projects/1/tasks`));
    http.expectNone(`${api}/api/projects/1/tasks`);
  });
});

describe('タスクの編集', () => {
  it('読み込んだ値を入れておき、保存したら詳細へ', async () => {
    const { http, router } = await open('/projects/1/tasks/3/edit');
    (await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3`))).flush(task);

    await screen.findByRole('heading', { name: 'タスクを編集する' });
    expect(screen.getByLabelText<HTMLInputElement>('タイトル').value).toBe(task.title);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '担当者' }).value).toBe(
      'user-ren',
    );
    expect(screen.getByLabelText<HTMLInputElement>('期限').value).toBe('2026-12-01');
    type('タイトル', '直したタイトル');
    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    const req = await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3`));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toMatchObject({ title: '直したタイトル', assigneeId: 'user-ren' });
    req.flush({ ...task, title: '直したタイトル' });

    await vi.waitFor(() => expect(router.url).toBe('/projects/1/tasks/3'));
  });
});

describe('ステータスの変更', () => {
  const openDetail = async () => {
    const opened = await open('/projects/1/tasks/3');
    (await vi.waitFor(() => opened.http.expectOne(`${api}/api/tasks/3`))).flush(task);
    await screen.findByRole('heading', { name: task.title });
    return opened;
  };

  it('押したらすぐに変わり、API が返したタスクで確定する', async () => {
    const { http } = await openDetail();

    fireEvent.click(screen.getByRole('button', { name: '完了にする' }));
    expect(await screen.findByText('完了')).toBeTruthy();
    // 送っている間は全部押せない
    expect(screen.getByRole<HTMLButtonElement>('button', { name: '未着手にする' }).disabled).toBe(
      true,
    );
    const req = await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3`));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'done' });
    req.flush({ ...task, status: 'done' });

    await vi.waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>('button', { name: '未着手にする' }).disabled).toBe(
        false,
      ),
    );
    expect(screen.getByRole('button', { name: '完了にする' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    // 読み直さない
    http.expectNone(`${api}/api/tasks/3`);
  });

  it('失敗したら元に戻し、理由を出す', async () => {
    const { http } = await openDetail();

    fireEvent.click(screen.getByRole('button', { name: '完了にする' }));
    (await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3`))).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });

    expect((await screen.findByRole('alert')).textContent).toContain('保存できませんでした（503）');
    expect(screen.getByText('進行中')).toBeTruthy();
  });
});

describe('コメントの投稿', () => {
  const comment = (id: number, body: string) => ({
    id,
    taskId: 3,
    body,
    createdAt: '',
    author: { id: 'user-aoi', name: '佐藤 葵' },
  });

  const openComments = async () => {
    await render(Comments, {
      inputs: { taskId: 3 },
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    TestBed.inject(Auth).user.set(aoi);
    const http = TestBed.inject(HttpTestingController);
    (await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3/comments`))).flush({
      items: [comment(1, '最初のコメント')],
    });
    await screen.findByText('コメント（1 件）');
    return http;
  };

  it('送っている間は薄く出し、API が返したコメントを一覧に足す', async () => {
    const http = await openComments();

    type('コメント', '新しいコメント');
    fireEvent.click(screen.getByRole('button', { name: '投稿' }));

    const pending = await screen.findByRole('list', { name: '送信中のコメント' });
    expect(pending.textContent).toContain('佐藤 葵（送信中）');
    expect(pending.textContent).toContain('新しいコメント');
    expect(screen.getByLabelText<HTMLTextAreaElement>('コメント').value).toBe('');
    expect(
      (await screen.findByRole<HTMLButtonElement>('button', { name: '投稿中…' })).disabled,
    ).toBe(true);
    const req = await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3/comments`));
    expect(req.request.body).toEqual({ body: '新しいコメント' });
    req.flush(comment(2, '新しいコメント'), { status: 201, statusText: 'Created' });

    expect(await screen.findByText('コメント（2 件）')).toBeTruthy();
    expect(screen.queryByRole('list', { name: '送信中のコメント' })).toBeNull();
  });

  it('422 なら理由を出し、送った文を入力欄に戻す', async () => {
    const http = await openComments();

    type('コメント', '   ');
    fireEvent.click(screen.getByRole('button', { name: '投稿' }));
    (await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3/comments`))).flush(
      {
        error: {
          code: 'validation_failed',
          message: '入力が不正です',
          issues: [{ path: 'body', message: 'Too small' }],
        },
      },
      unprocessable,
    );

    expect((await screen.findByRole('alert')).textContent).toContain(
      'コメントを確かめてください（Too small）',
    );
    expect(screen.getByLabelText<HTMLTextAreaElement>('コメント').value).toBe('   ');
    expect(screen.getByText('コメント（1 件）')).toBeTruthy();
  });
});
