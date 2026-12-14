import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { fireEvent, screen } from '@testing-library/angular';
import { appConfig } from './app.config';

const api = 'http://localhost:8787';
const aoi = { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' };
const project = {
  id: 1,
  name: 'Web サイトのリニューアル',
  description: '説明 1',
  createdAt: '',
  updatedAt: '',
  members: [{ id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com', role: 'owner' }],
  tags: [],
};
const task = {
  id: 3,
  projectId: 1,
  title: 'トップページのデザイン案',
  body: '本文',
  status: 'doing',
  priority: 'high',
  dueAt: null,
  assignee: null,
  tags: [],
  createdAt: '',
  updatedAt: '',
};
const notFound = { status: 404, statusText: 'Not Found' };

// アプリと同じルートと設定（withComponentInputBinding など）で、HTTP だけをテスト用に差し替える
const setup = async () => {
  TestBed.configureTestingModule({
    providers: [...appConfig.providers, provideHttpClientTesting()],
  });
  const harness = await RouterTestingHarness.create();
  const http = TestBed.inject(HttpTestingController);
  return { harness, http };
};

// ログイン後の枠のガードが呼ぶ get-session に答える
const signIn = async (http: HttpTestingController) =>
  (await vi.waitFor(() => http.expectOne(`${api}/api/auth/get-session`))).flush({
    session: {},
    user: aoi,
  });

describe('ルーティング', () => {
  it('ID が数でなければ、API を呼ばずに「見つかりません」', async () => {
    const { harness, http } = await setup();

    await harness.navigateByUrl('/projects/abc');

    expect(await screen.findByText('ページが見つかりません。')).toBeTruthy();
    http.verify();
  });

  it('プロジェクトとタスクの一覧を、ヘッダーを待たずに並べて取る', async () => {
    const { harness, http } = await setup();

    const navigation = harness.navigateByUrl('/projects/1');
    await signIn(http);
    await navigation;
    // どちらにも答える前に、両方のリクエストが出ている
    const projectReq = await vi.waitFor(() => http.expectOne(`${api}/api/projects/1`));
    const tasksReq = await vi.waitFor(() =>
      http.expectOne(`${api}/api/projects/1/tasks?perPage=10`),
    );
    projectReq.flush(project);
    tasksReq.flush({ items: [task], page: 1, perPage: 20, total: 1, totalPages: 1 });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Web サイトのリニューアル' }),
    ).toBeTruthy();
    const link = await screen.findByRole('link', { name: 'トップページのデザイン案' });
    expect(link.getAttribute('href')).toBe('/projects/1/tasks/3');
  });

  it('API の 404 は「プロジェクトが見つかりません」', async () => {
    const { harness, http } = await setup();

    const navigation = harness.navigateByUrl('/projects/999');
    await signIn(http);
    await navigation;
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/999`))).flush(null, notFound);
    // 子（タスクの一覧）も出したリクエストは、外れた後なので答えても画面に出ない
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/999/tasks?perPage=10`))).flush(
      null,
      notFound,
    );

    expect(await screen.findByText('プロジェクトが見つかりません。')).toBeTruthy();
  });

  it('別のプロジェクトのタスクは「タスクが見つかりません」（ヘッダーは残す）', async () => {
    const { harness, http } = await setup();

    const navigation = harness.navigateByUrl('/projects/1/tasks/3');
    await signIn(http);
    await navigation;
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1`))).flush(project);
    (await vi.waitFor(() => http.expectOne(`${api}/api/tasks/3`))).flush({ ...task, projectId: 2 });

    expect(await screen.findByText('タスクが見つかりません。')).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Web サイトのリニューアル' }),
    ).toBeTruthy();
  });

  it('API が落ちたら、その場でエラーと「もう一度」を出し、押すと取り直す', async () => {
    const { harness, http } = await setup();

    const navigation = harness.navigateByUrl('/projects/1');
    await signIn(http);
    await navigation;
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1`))).flush(project);
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1/tasks?perPage=10`))).flush(
      { error: { code: 'simulated_failure', message: '意図的な失敗です' } },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect((await screen.findByRole('alert')).textContent).toContain('意図的な失敗です');
    (await screen.findByRole('button', { name: 'もう一度' })).click();
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1/tasks?perPage=10`))).flush({
      items: [task],
      page: 1,
      perPage: 20,
      total: 1,
      totalPages: 1,
    });

    expect(await screen.findByText('タスク（1 件）')).toBeTruthy();
  });

  it('ガードの get-session が落ちたらエラーの画面。「もう一度」で元の行き先へ', async () => {
    const { harness, http } = await setup();

    const navigation = harness.navigateByUrl('/projects/1');
    (await vi.waitFor(() => http.expectOne(`${api}/api/auth/get-session`))).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });
    await navigation;

    expect(await screen.findByText(/読み込めませんでした/)).toBeTruthy();
    // ルーターの中の URL。アドレスバーには出ない（skipLocationChange）
    expect(TestBed.inject(Router).url).toBe('/navigation-error?from=%2Fprojects%2F1');

    fireEvent.click(screen.getByRole('button', { name: 'もう一度' }));
    await signIn(http);
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1`))).flush(project);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/projects/1'));
  });

  it('URL の検索パラメータで絞り込み、フォームの操作で URL を変える', async () => {
    const { harness, http } = await setup();

    const navigation = harness.navigateByUrl('/projects/1?status=doing&sort=id&page=2');
    await signIn(http);
    await navigation;
    (await vi.waitFor(() => http.expectOne(`${api}/api/projects/1`))).flush(project);
    // 知らない並べ替え（id）は捨てる
    (
      await vi.waitFor(() =>
        http.expectOne(`${api}/api/projects/1/tasks?status=doing&page=2&perPage=10`),
      )
    ).flush({ items: [task], page: 2, perPage: 10, total: 21, totalPages: 3 });

    expect(await screen.findByText('2 / 3 ページ')).toBeTruthy();
    expect(screen.getByRole('link', { name: '次へ' }).getAttribute('href')).toBe(
      '/projects/1?status=doing&page=3',
    );
    const status = screen.getByRole<HTMLSelectElement>('combobox', { name: 'ステータス' });
    expect(status.value).toBe('doing');
    expect(
      screen.getByRole<HTMLSelectElement>('combobox', { name: '担当者' }).options,
    ).toHaveLength(2);

    // ステータスを変えると 1 ページ目に戻る。取り直している間も前の一覧を出しておく
    status.value = 'done';
    fireEvent.change(status);
    const req = await vi.waitFor(() =>
      http.expectOne(`${api}/api/projects/1/tasks?status=done&perPage=10`),
    );
    expect(TestBed.inject(Router).url).toBe('/projects/1?status=done');
    expect(screen.getByText('タスク（21 件）').closest('section')?.getAttribute('aria-busy')).toBe(
      'true',
    );
    req.flush({ items: [], page: 1, perPage: 10, total: 0, totalPages: 0 });

    expect(await screen.findByText('条件に合うタスクはありません')).toBeTruthy();
  });
});
