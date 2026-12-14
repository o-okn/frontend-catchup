import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { fireEvent, render, screen, within } from '@testing-library/angular';
import { AuthedLayout } from './authed-layout/authed-layout';
import { Auth } from './auth';
import { authGuard } from './auth.guard';
import { credentialsInterceptor } from './credentials.interceptor';
import { Login } from './login/login';

const api = 'http://localhost:8787';
const aoi = { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' };

@Component({ template: '<h1>プロジェクト</h1>' })
class ProtectedPage {}

const routes = [
  { path: '', component: ProtectedPage, canActivate: [authGuard] },
  { path: 'login', component: Login },
];
const providers = [
  provideRouter(routes),
  provideHttpClient(withInterceptors([credentialsInterceptor])),
  provideHttpClientTesting(),
];

describe('ログイン必須のページ', () => {
  it('ログインしていなければ、戻り先を付けてログイン画面へ飛ばす', async () => {
    TestBed.configureTestingModule({ providers });
    const harness = await RouterTestingHarness.create();
    const http = TestBed.inject(HttpTestingController);

    const navigation = harness.navigateByUrl('/?page=2');
    const req = await vi.waitFor(() => http.expectOne(`${api}/api/auth/get-session`));
    expect(req.request.withCredentials).toBe(true);
    req.flush(null);
    await navigation;

    expect(TestBed.inject(Router).url).toBe('/login?redirect=%2F%3Fpage%3D2');
    http.verify();
  });

  it('ログインしていれば通し、ユーザーを覚える', async () => {
    TestBed.configureTestingModule({ providers });
    const harness = await RouterTestingHarness.create();
    const http = TestBed.inject(HttpTestingController);

    const navigation = harness.navigateByUrl('/');
    (await vi.waitFor(() => http.expectOne(`${api}/api/auth/get-session`))).flush({
      session: {},
      user: aoi,
    });
    await navigation;

    expect(TestBed.inject(Router).url).toBe('/');
    expect(TestBed.inject(Auth).user()).toEqual(aoi);
  });
});

describe('ログイン', () => {
  // ルーターでログイン画面を開く（ActivatedRoute から戻り先を読むため）
  const openLogin = async (url: string) => {
    TestBed.configureTestingModule({ providers });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, Login);
    return within(harness.routeNativeElement!);
  };

  const fillAndSubmit = (page: ReturnType<typeof within>, password: string) => {
    fireEvent.input(page.getByLabelText('メールアドレス'), {
      target: { value: 'aoi@example.com' },
    });
    fireEvent.input(page.getByLabelText('パスワード'), { target: { value: password } });
    fireEvent.click(page.getByRole('button', { name: 'ログイン' }));
  };

  it('ログインできたら、戻り先へ移る', async () => {
    const page = await openLogin('/login?redirect=%2F%3Fpage%3D2');
    const http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    fillAndSubmit(page, 'password1234');
    const req = await vi.waitFor(() => http.expectOne(`${api}/api/auth/sign-in/email`));
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({ email: 'aoi@example.com', password: 'password1234' });
    req.flush({ user: aoi });

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/?page=2'));
  });

  it('外のサイトへは戻さない', async () => {
    const page = await openLogin('/login?redirect=%2F%2Fevil.example.com');
    const http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    fillAndSubmit(page, 'password1234');
    (await vi.waitFor(() => http.expectOne(`${api}/api/auth/sign-in/email`))).flush({ user: aoi });

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
  });

  it('パスワードが違えば、そう出す', async () => {
    const page = await openLogin('/login');
    const http = TestBed.inject(HttpTestingController);

    fillAndSubmit(page, 'wrong');
    (await vi.waitFor(() => http.expectOne(`${api}/api/auth/sign-in/email`))).flush(
      { code: 'INVALID_EMAIL_OR_PASSWORD' },
      { status: 401, statusText: 'Unauthorized' },
    );

    expect((await page.findByRole('alert')).textContent).toContain(
      'メールアドレスかパスワードが違います',
    );
  });
});

describe('ログアウト', () => {
  it('ログアウトしたら、ログイン画面へ移る', async () => {
    await render(AuthedLayout, { providers });
    const http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    TestBed.inject(Auth).user.set(aoi);

    fireEvent.click(await screen.findByRole('button', { name: 'ログアウト' }));
    const req = await vi.waitFor(() => http.expectOne(`${api}/api/auth/sign-out`));
    expect(req.request.withCredentials).toBe(true);
    req.flush({ success: true });

    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/login'));
    expect(TestBed.inject(Auth).user()).toBeNull();
  });
});
