# 05. ログインとセッション

Cookie・セッション・CORS の本質と API の呼び方は [02 章](02-auth-and-cookies.md)。この章は、それを各アプリの**画面**にどう組み込むかを見比べる。このファイルには Nuxt・SolidStart・SvelteKit・Angular の 4 つの節と、7 つを並べた比較の表がある。React の 3 アプリ（Next.js・TanStack Start・React Router）の節は [#6](https://github.com/o-okn/frontend-catchup/issues/6) で書く（比較の表の React の 3 列は、各公式ドキュメントが勧める一般的な形で埋めてある）。

## やりたいこと

- `/login` にメールアドレスとパスワードのフォームを出し、ログインできる。間違えたら「メールアドレスかパスワードが違います」
- ログインしていなければ、ログイン必須のページ（いまは `/` のプロジェクトの一覧）を開いたときにログイン画面へ飛ばす
- ログインしたら、**元のページへ戻す**（`/login?redirect=/?page=2` のように、戻り先を URL に持たせる）
- ページの上にログイン中のユーザーの名前とログアウトのボタンを出す。ログアウトしたらログイン画面へ

Cookie は API（`localhost:8787`）が発行した `better-auth.session_token` そのもので、アプリが自分の Cookie を作るわけではない。localhost の Cookie はポートを区別しないので、**ログインの状態は全アプリで共有される**（3004 でログインすると 3007 でもログイン中になり、どれかでログアウトすると全部ログアウトになる）。

SSR のアプリでは、アプリのサーバーが次の 3 つをする（[02 章の「SSR では何が変わるか」](02-auth-and-cookies.md#ssr-では何が変わるか)）。

1. ページを作るとき、ブラウザから来たリクエストの `Cookie` ヘッダーを、そのまま API に付けて送る
2. ログイン・ログアウトをアプリのサーバーが代わりにするなら、API の応答の `Set-Cookie` を、ブラウザへの応答に書き写す
3. `/api/auth/*` への POST には `Origin` を付ける（下の「[共通の注意](#共通の注意)」）

Nuxt・SolidStart・SvelteKit は 3 つとも、ログインもアプリのサーバーを通す（ブラウザ → アプリのサーバー → API）。Angular だけは、ログイン・ログアウトと画面の中の遷移でブラウザが API を直接呼び、最初の表示だけサーバーが Cookie を転送する（[04 章の「まとめ」](04-other-meta-frameworks.md#まとめ)の通り、`HttpClient` がサーバーとブラウザで同じ部品だから）。

## 素の TS ならこう

SPA（`apps/vanilla`）はブラウザが API を直接呼ぶので、Cookie の転送も書き写しも要らない。代わりに次を自分で書く（[02 章](02-auth-and-cookies.md)の「素の TS（SPA）ならこう」）。

```ts
// ページを開くたびに
const session = await (await fetch(`${API}/api/auth/get-session`, { credentials: 'include' })).json()
if (session === null) {
  const redirect = location.pathname + location.search
  location.assign(`/login?redirect=${encodeURIComponent(redirect)}`)
}

// ログインのフォームの submit で
event.preventDefault()
const res = await fetch(`${API}/api/auth/sign-in/email`, { method: 'POST', credentials: 'include', ... })
if (res.ok) location.assign(safeRedirect(new URLSearchParams(location.search).get('redirect')))
```

- 「ログインしているか」はブラウザで JS が動いてから分かるので、ログイン必須のページが一瞬見えてから飛ぶ（または、確かめ終わるまで何も出さない）
- 守る場所は「ページを開く処理の先頭」で、全部のページで忘れずに呼ぶ必要がある

SSR のフレームワークは、HTML を返す**前に**サーバーでセッションを確かめ、HTTP の 302/303 でログイン画面へ飛ばせる。ちらつかない。違うのは、その確かめを**どこに書くか**と、**Cookie をどこで読むか**。

## Nuxt

### Cookie の転送: `useFetch` が自動でやる

ページは今まで通り `useFetch('/api/projects')` で自分のサーバールートを呼ぶだけ。**サーバーで描画しているとき、相対 URL の `useFetch` は、受け取ったリクエストのヘッダー（Cookie を含む。`host` などは除く）を自動で付けて自分のサーバールートを呼ぶ**（[Nuxt: Data Fetching の「Passing Headers and Cookies」](https://nuxt.com/docs/4.x/getting-started/data-fetching)）。ブラウザで呼ぶときは同じ Origin なので、ブラウザが Cookie を付ける。

サーバールート（Nitro）の側は、受け取った `Cookie` ヘッダーを API に渡す（[server/utils/api.ts](../apps/nuxt/server/utils/api.ts)。`server/utils/` の関数はサーバールートに自動で import される）。

```ts
// apps/nuxt/server/utils/api.ts（#9 で、サーバールートが共通で使う関数にまとめた）
export const apiClient = (event: H3Event) =>
  createClient(apiUrlOf(event), { headers: { cookie: requestCookie(event) } }) // getRequestHeader(event, 'cookie')

// apps/nuxt/server/api/projects.get.ts
export default defineEventHandler(async (event) => {
  const res = await apiClient(event).api.projects.$get()
  // ...
})
```

`useFetch` を使わずに `$fetch` で呼ぶときは、サーバーでは Cookie が付かない（セキュリティのため、とドキュメントにある）。その場合は `useRequestHeaders(['cookie'])` で取って自分で付けるか、`useRequestFetch()` が返す `$fetch` を使う。ログイン中のユーザーを取る [composables/useCurrentUser.ts](../apps/nuxt/app/composables/useCurrentUser.ts) は後者にした。

```ts
// apps/nuxt/app/composables/useCurrentUser.ts
export const useCurrentUser = () => useState<CurrentUser | null>('current-user', () => null)

export const fetchCurrentUser = async () => {
  // Nuxt の composable は await より前に呼ぶ
  const user = useCurrentUser()
  const requestFetch = useRequestFetch()
  user.value = await requestFetch('/api/session') // サーバーでは Cookie を付けて呼ぶ
  return user.value
}
```

`useState` は、サーバーで入れた値を payload に入れてブラウザに渡す、Nuxt の SSR 向けの状態。ヘッダーの「ログイン中: …」は [layouts/default.vue](../apps/nuxt/app/layouts/default.vue)（#9 で `app.vue` からレイアウトに移した）がこれを読んで出す。

### ページの守り方: 名前付きのルートミドルウェア

`app/middleware/` のファイルがルートミドルウェアになり、ページの `definePageMeta({ middleware: 'auth' })` で付ける（ファイル名を `auth.global.ts` にすると全ページに効く）。

```ts
// apps/nuxt/app/middleware/auth.ts
export default defineNuxtRouteMiddleware(async (to) => {
  const nuxtApp = useNuxtApp()
  const hydrating = import.meta.client && nuxtApp.isHydrating && nuxtApp.payload.serverRendered
  const user = hydrating ? useCurrentUser().value : await fetchCurrentUser()
  if (!user) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }
})
```

- ミドルウェアは**最初の表示ではサーバーとブラウザの両方で動く**（[Nuxt: middleware](https://nuxt.com/docs/4.x/directory-structure/app/middleware)）。ブラウザでのハイドレーション中は、サーバーで確かめた結果（`useState`）があるので、もう一度 API に聞かない。これもドキュメントにある書き方
- サーバーで `navigateTo` を返すと、HTTP の 302 になる。画面の中の遷移では、ブラウザで動いてそのまま遷移する
- ミドルウェアは画面の遷移のためのもので、守りの本体は API の 401。ミドルウェアを通った後にセッションが切れていたら、ページの `useFetch` が 401 を受け、[pages/index.vue](../apps/nuxt/app/pages/index.vue) がログイン画面へ飛ばす

### ログイン・ログアウト: サーバールート + `$fetch`

ログイン画面（[pages/login.vue](../apps/nuxt/app/pages/login.vue)）は、`@submit.prevent` で自分のサーバールート `POST /api/login` に `$fetch` で送り、成功したら `navigateTo(戻り先)` する。サーバールートが API を呼び、`Set-Cookie` を書き写す。

```ts
// apps/nuxt/server/api/login.post.ts
const res = await fetch(new URL('/api/auth/sign-in/email', apiUrlOf(event)), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...requestOrigin(event) },
  body: JSON.stringify({ email: body.email, password: body.password }),
})
if (res.status === 401) throw createError({ statusCode: 401, message: 'メールアドレスかパスワードが違います' })
copySetCookie(event, res) // getSetCookie() を 1 つずつ appendResponseHeader(event, 'set-cookie', ...)
```

- `Set-Cookie` の書き写しは h3 の `appendResponseHeader`。生の `Set-Cookie` をそのまま足せる
- フォームは JS が動いてから送られる（JS なしの POST にはならない）。Nuxt には「ページにフォームの送信先を書く」仕組み（React Router の `action` や SvelteKit の form actions）がなく、送信先はサーバールートになる
- ログアウトは [layouts/default.vue](../apps/nuxt/app/layouts/default.vue) のボタンで `POST /api/logout` を呼び、`useCurrentUser()` を `null` にしてから `/login` へ

## SolidStart

### Cookie の転送: `"use server"` の関数の中で `getRequestEvent()`

`"use server"` の関数の中では、いま処理しているリクエストを `getRequestEvent()`（`solid-js/web`）で取れる。そこから `Cookie` ヘッダーを読んで API に渡す（[src/lib/server/session.ts](../apps/solid/src/lib/server/session.ts)）。

```ts
// apps/solid/src/lib/server/session.ts
const event = () => getRequestEvent()!
export const requestCookie = () => event().request.headers.get("cookie") ?? "";

const copySetCookie = (res: Response) => {
  for (const cookie of res.headers.getSetCookie()) event().response.headers.append("set-cookie", cookie);
};
```

`@solidjs/start/http` にも `getRequestHeader('cookie')` があるが、こちらは使わなかった。理由は下の「single flight」。

### ページの守り方: `query` の中で `redirect` を投げる

公式のテンプレート（`solidjs/templates` の `solid-start-v2/with-auth`）と同じ形。ログイン中のユーザーを取る `query` が、いなければ `redirect` を投げる。

```ts
// apps/solid/src/lib/auth.ts
export const getUser = query(async (path: string) => {
  "use server";
  return await requireUser(path); // いなければ throw redirect(`/login?redirect=${encodeURIComponent(path)}`)
}, "user");
```

```tsx
// apps/solid/src/routes/(authed).tsx（#9 で、一覧のページからログイン後の枠のレイアウトに移した）
export const route = {
  preload: ({ location }) => { void getUser(here(location)); }
} satisfies RouteDefinition;

export default function AuthedLayout(props: RouteSectionProps) {
  const location = useLocation();
  const user = createAsync(() => getUser(here(location)), { deferStream: true });
  // ...
}
```

- `query` で包んだ関数が `redirect`（`Location` 付きの `Response`）を投げると、Solid Router がその遷移をする。SSR なら 302、画面の中の遷移ならブラウザで遷移する
- `deferStream: true` は「この値が決まるまで HTML を流し始めない」。流し始めた後では 302 を返せないので、ログインの確かめに付けた
- 戻り先（今のパス）は引数で渡す。`"use server"` の関数がブラウザから RPC で呼ばれたとき、`getRequestEvent()` の URL はサーバー関数の URL（`/_server`）で、ページの URL ではないため
- データを取る `query`（[src/lib/projects.ts](../apps/solid/src/lib/projects.ts)）は、API が 401 を返したら例外を投げるだけにした（#9）。戻り先を知っているのは `getUser` で、同じ遷移の中で並んで動くので、未ログインならそちらが `redirect` を投げる（守りの本体は API の 401）

### ログイン・ログアウト: `action` と `<form action={...}>`

```ts
// apps/solid/src/lib/auth.ts
export const login = action(async (formData: FormData) => {
  "use server";
  return await signIn(formData);
}, "login");

// apps/solid/src/lib/server/session.ts
export async function signIn(formData: FormData) {
  // ... API を呼ぶ
  if (res.status === 401) return new Error("メールアドレスかパスワードが違います");
  copySetCookie(res);
  throw redirect(safeRedirect(formData.get("redirect")), { revalidate: "user" });
}
```

- 画面（[src/routes/login.tsx](../apps/solid/src/routes/login.tsx)）は `<form action={login} method="post">`。JS が届く前は普通の POST として、届いた後は Solid Router が `fetch` で送る。戻り先は隠しフィールドに入れる
- 結果は `useSubmission(login)` で読む。`pending` で「ログイン中…」、返した `Error` で文言を出す
- `redirect(..., { revalidate: "user" })` で、`getUser` のキャッシュを捨てて取り直させる
- ログアウトは [src/components/UserMenu.tsx](../apps/solid/src/components/UserMenu.tsx) の `<form action={logout} method="post">`

### single flight と Cookie

SolidStart は、action が `redirect` を返すと、**飛び先のページのデータ（`preload` の `query`）も同じ応答の中でサーバーが取って返す**（single flight mutation。ブラウザとサーバーの往復を 1 回減らす）。このとき SolidStart は、action が書いた `Set-Cookie` を Cookie ヘッダーに反映した「次のリクエスト」を作り、`getRequestEvent()` をそれに差し替えてから `preload` を動かす（`@solidjs/start` の `fns/handler.js` の `createSingleFlightHeaders`）。

ところが `@solidjs/start/http` の `getRequestHeader` は差し替える前の元のリクエスト（h3 のイベント）を読む。最初はこちらで書いたところ、ログインの直後の `getUser` が「Cookie なし」になり、ログイン画面へ戻されてしまった。`getRequestEvent().request` から読むように直して通った。

## SvelteKit

### Cookie の転送とユーザー: `hooks.server.ts` の `handle` と `locals`

`src/hooks.server.ts` の `handle` は、ページ・`__data.json`（画面の中の遷移のデータ）・フォームの action など、**アプリのサーバーへのすべてのリクエストの前に動く**。ここでセッションを確かめ、`event.locals.user` に入れる。`locals` はそのリクエストの間だけの入れ物で、`load` や action から読める（型は [src/app.d.ts](../apps/svelte/src/app.d.ts) の `App.Locals`）。

```ts
// apps/svelte/src/hooks.server.ts
export const handle: Handle = async ({ event, resolve }) => {
  try {
    event.locals.user = await fetchUser(API_URL, event.request); // Cookie を転送して get-session
    event.locals.sessionError = false;
  } catch {
    // get-session が落ちた。ここで投げると素の error.html になるので、印だけ付ける（#9）
    event.locals.user = null;
    event.locals.sessionError = true;
  }
  return resolve(event);
};
```

`load` で API を呼ぶときは、`request.headers.get('cookie')` をそのまま付ける。

### ページの守り方: 各ページの `+page.server.ts` の `load`

```ts
// apps/svelte/src/lib/server/session.ts
export function requireUser({ locals, url }: Pick<RequestEvent, 'locals' | 'url'>): User {
  if (locals.sessionError) error(503, 'ログインの状態を確かめられませんでした'); // +error.svelte が描く
  if (!locals.user) redirect(303, loginUrl(url)); // /login?redirect=<今のパス>
  return locals.user;
}

// apps/svelte/src/routes/+page.server.ts
export const load: PageServerLoad = async (event) => {
  requireUser(event);
  // ... Cookie を付けて API を呼ぶ。401 なら同じく redirect
};
```

- SvelteKit の Auth のページ（[svelte.dev/docs/kit/auth](https://svelte.dev/docs/kit/auth)）は「`+layout.server.ts` より `+page.server.ts` で確かめる」ことを勧めている。レイアウトの `load` は画面の中の遷移で動き直さないことがあり、ページの `load` と並列に動くので、レイアウトで弾いてもページの `load` は動いてしまうため
- [+layout.server.ts](../apps/svelte/src/routes/+layout.server.ts) は `locals.user` をヘッダーのために渡すだけで、守りはしない
- `handle` の中で `event.route.id` を見て弾く書き方もドキュメントにある（パスの文字列で比べると `/%61dmin` のように迂回されるので、`route.id` を使えとある）。#9 でページが 3 つに増えたが、各ページ（とプロジェクトのレイアウト）の `load` で `requireUser` を呼ぶ形を続けた（[06 章](06-routing-and-layout.md#sveltekit)）

### ログイン・ログアウト: form actions と `use:enhance`

```ts
// apps/svelte/src/routes/login/+page.server.ts
export const actions = {
  default: async ({ request, cookies, url }) => {
    // ... API を呼ぶ
    if (res.status === 401) return fail(401, { email, message: 'メールアドレスかパスワードが違います' });
    copySetCookie(cookies, res);
    redirect(303, safeRedirect(url.searchParams.get('redirect')));
  }
} satisfies Actions;
```

- 画面（[login/+page.svelte](../apps/svelte/src/routes/login/+page.svelte)）は `<form method="POST" use:enhance>`。JS なしでも普通の POST で動き、JS があれば `use:enhance` が `fetch` で送って画面を書き換える。`fail()` で返した値は `form` に入る（SvelteKit 3 では、`use:enhance` の応答のステータスも `fail()` に渡したもの（401）になる）
- フォームは今の URL（`/login?redirect=...`）に送られるので、戻り先は `url.searchParams` から読む（SvelteKit のドキュメントの例と同じ）
- **`Set-Cookie` の書き写しは `cookies.set`。** `setHeaders` では `set-cookie` を付けられない（SvelteKit がエラーにする）。SvelteKit 3 の `cookies.parse` で API の `Set-Cookie` を分解して `cookies.set` に渡す（型定義の JSDoc にある書き方）。`cookies.set` は `httpOnly`・`secure` を既定で `true`（開発中の `secure` は `false`）にするので、API が付けた属性に揃えて渡した
- ログアウトは画面のないルート [logout/+server.ts](../apps/svelte/src/routes/logout/+server.ts)（`POST` だけ）。レイアウトの `<form method="POST" action="/logout">` から送る。`use:enhance` は付けず、応答の 303 でページごと読み直す（ログアウトしたら全部の `load` をやり直したいので）

## Angular

### Cookie の付け方: HTTP インターセプター 1 つで、サーバーとブラウザの両方

Angular の `HttpClient` はサーバーでもブラウザでも同じ部品なので、「API へのリクエストに Cookie を付ける」インターセプターを 1 つ書き、共通の設定（[app.config.ts](../apps/angular/src/app/app.config.ts)）に入れた。#5 ではサーバーの設定にだけ入れていた。

```ts
// apps/angular/src/app/credentials.interceptor.ts
export const credentialsInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(inject(API_URL))) return next(req);
  const request = inject(REQUEST); // サーバーで描画しているときだけ値がある。ブラウザでは null
  const cookie = request?.headers.get('cookie');
  return next(
    req.clone({
      withCredentials: true,                          // ブラウザ: credentials: 'include'
      ...(cookie ? { setHeaders: { cookie } } : {}),  // サーバー: ブラウザの Cookie を転送
    }),
  );
};
```

- `REQUEST`（`@angular/core`）は、SSR のときに受け取ったリクエスト（Web 標準の `Request`）を注入するトークン。ブラウザでは `null` になる。これで「いまサーバーかブラウザか」を分けずに書ける
- ブラウザから API（8787、別 Origin）を呼ぶので、`withCredentials: true`（fetch の `credentials: 'include'`）がないと Cookie が付かない（[02 章](02-auth-and-cookies.md)の SPA の形）

### ページの守り方: 関数ガード `CanActivateFn`

```ts
// apps/angular/src/app/auth.guard.ts
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);     // inject は await より前に
  const router = inject(Router);
  if (await auth.loadUser()) return true; // HttpClient で get-session
  return router.createUrlTree(['/login'], { queryParams: { redirect: state.url } });
};

// apps/angular/src/app/app.routes.ts（#9 で、ログイン後の枠のルートに付け替えた）
{ path: '', component: AuthedLayout, canActivate: [authGuard], children: [/* 一覧・プロジェクト */] },
```

- ガードは関数で書き、ルートの表の `canActivate` に並べる（クラスで `CanActivate` を実装する書き方は古い）
- `UrlTree` を返すとそこへ遷移する。**SSR では、ガードが返した `UrlTree` を `@angular/ssr` が HTTP の 302 にする**（描画した結果の URL が、頼まれた URL と違えばリダイレクトの応答を返す）
- `inject()` は「注入のコンテキスト」の中でしか呼べない。`async` の関数で `await` の後に呼ぶとエラーになるので、先に取っておく（Nuxt の composable と同じ注意）
- ログイン中のユーザーは `Auth` サービス（[auth.ts](../apps/angular/src/app/auth.ts)）の signal に入れ、[authed-layout.html](../apps/angular/src/app/authed-layout/authed-layout.html)（#9 で `app.html` から移した）が `@if (user(); as user)` でヘッダーを出す

### ログイン・ログアウト: ブラウザから API を直接、Signal Forms

ログイン画面（[login/login.ts](../apps/angular/src/app/login/login.ts)）は、Angular 22 で正式になった **Signal Forms**（`@angular/forms/signals`）で書いた。モデルを signal で持ち、`form()` でフォームの木を作り、テンプレートで `[formField]` に結び付ける。`<form [formRoot]="...">` が submit を受けて `submission.action` を呼ぶ（`preventDefault()` と `novalidate` も付けてくれる）。

```ts
protected readonly loginForm = form(
  signal({ email: '', password: '' }),
  (path) => { required(path.email); required(path.password); },
  {
    submission: {
      action: async (field) => {
        const { email, password } = field().value();
        try {
          await this.auth.login(email, password); // HttpClient で POST /api/auth/sign-in/email
        } catch (error) {
          this.errorMessage.set(/* 401 なら「メールアドレスかパスワードが違います」 */);
          return;
        }
        await this.router.navigateByUrl(safeRedirect(this.route.snapshot.queryParamMap.get('redirect')));
      },
    },
  },
);
```

- **ログインはブラウザが API を直接呼ぶ。** `Set-Cookie` はブラウザが覚えるので、書き写しは要らない。`Origin` はブラウザが付ける（`http://localhost:3007` は `WEB_ORIGINS` に入っている）。他の 3 つのような「アプリのサーバーでのログイン」はない
- 送信中かは `loginForm().submitting()`。Reactive Forms（`FormGroup`）や Template-driven Forms（`ngModel`）も使えるが、signal で状態を持ついまの Angular に合わせた
- ログアウトは [authed-layout.ts](../apps/angular/src/app/authed-layout/authed-layout.ts) のボタンで `POST /api/auth/sign-out` を呼び、`/login` へ

### 転送キャッシュ: Cookie 付きの応答をブラウザに渡すか

サーバーで取った応答は、`HttpClient` の転送キャッシュ（transfer cache）が HTML に埋め込み、ブラウザは最初の描画でそれを使う（[04 章](04-other-meta-frameworks.md)）。ただし既定では、**`Cookie` や `Authorization` ヘッダー付きのリクエスト、`withCredentials` のリクエスト、`Cache-Control: no-store` などの応答は入れない**（`@angular/common/http` の `canUseOrCacheRequest`）。ユーザーごとの応答が、共有のキャッシュに乗った HTML に入るのを防ぐため。

このアプリの API へのリクエストは全部 Cookie 付き（サーバー）・`withCredentials`（ブラウザ）なので、そのままでは一覧もブラウザで取り直しになる。次のようにした。

```ts
// apps/angular/src/app/app.config.ts
provideClientHydration(
  withHttpTransferCacheOptions({ includeRequestsWithAuthHeaders: true, includeRequestsWithCredentials: true }),
),

// apps/angular/src/app/app.routes.server.ts
{ path: '**', renderMode: RenderMode.Server, headers: { 'Cache-Control': 'private, no-store' } },
```

- 描画の方式を `Server`（リクエストごと）にし、HTML に `Cache-Control: private, no-store` を付けて、共有のキャッシュに乗らないようにした。そのうえで、Cookie 付きの応答も転送キャッシュに入れる。HTML の中身（一覧）はそのユーザーにしか返らないので、同じデータを JSON で埋め込んでも見える範囲は変わらない
- `get-session` の応答は API（Better Auth）が `Cache-Control: no-store` を付けるので、これでも転送キャッシュに入らない。そのため**ブラウザでのハイドレーションのとき、ガードがもう一度 `get-session` を呼ぶ**（実際にブラウザから 1 回呼ばれるのを確かめた）。`get-session` の応答にはセッションのトークンが入っているので、HTML に埋め込まれない方がよく、このままにした
- #5 の仮のログインのときに入れた `includeRequestsWithAuthHeaders: true` は、この理由で残した（`includeRequestsWithCredentials` を足した）

## 共通の注意

### `Origin` はブラウザのものを転送する

Better Auth は `/api/auth/*` への POST で `Origin` を確かめる。Node.js の `fetch` は `Sec-Fetch-Mode: cors` を自動で付けるので、アプリのサーバーからのログインも「ブラウザからのログイン」とみなされ、`Origin` がないと 403 になる（[02 章](02-auth-and-cookies.md#ssr-で-cookie-を転送するときの注意)）。

#5 の仮のログインでは自分の Origin（`http://localhost:3004` など）を書き込んでいたが、それだと別のサイトから来た POST でも API の確かめを素通りしてしまう。Nuxt・SolidStart・SvelteKit は、**ブラウザがアプリのサーバーへの POST に付けてきた `Origin` を、そのまま API に渡す**ようにした。許可するかどうかは API（`WEB_ORIGINS`）が決める。

- Nuxt: `getRequestHeader(event, 'origin')`
- SolidStart: `getRequestEvent().request.headers.get('origin')`
- SvelteKit: `request.headers.get('origin')`（SvelteKit 自身も、別 Origin からのフォームの POST を弾く）
- Angular: ブラウザが API を直接呼ぶので、ブラウザが自分で付ける

`Origin` なしや `http://evil.example.com` で `POST /api/login`（Nuxt）を送ると、API が 403 を返し、アプリは「ログインできませんでした（403）」を返すことを curl で確かめた。

### 戻り先は自分のアプリの中だけ

`/login?redirect=https://evil.example.com` を踏ませて、ログイン後に外のサイトへ飛ばす（オープンリダイレクト）のを防ぐため、`/` で始まり `//`・`/\` で始まらないものだけを通し、それ以外は `/` にした（各アプリの `safeRedirect`）。4 つとも同じ関数を持っているが、CLAUDE.md の「共通化のための抽象を作らない」に従って、アプリごとに置いた。

### セッションの延長の `Set-Cookie` は書き写していない

API は、ログインから 1 日以上たったセッションを使うと、普通のエンドポイントの応答にも期限を延ばす `Set-Cookie` を載せる。ページを作るときの API の応答の `Set-Cookie` は書き写していないので、ブラウザの Cookie はログインから 7 日で切れる（サーバーのセッションは延びている）。切れたらログインし直すだけで、壊れはしない（[02 章](02-auth-and-cookies.md#ssr-で-cookie-を転送するときの注意)）。Angular はブラウザから API を直接呼ぶ部分では、ブラウザが自分で受け取る。

## 違いと理由

React の 3 列は、各公式ドキュメント（[Next.js: Authentication](https://nextjs.org/docs/app/guides/authentication)、[TanStack Start: Authentication](https://tanstack.com/start/latest/docs/framework/react/guide/authentication)、[React Router: Sessions and Cookies](https://reactrouter.com/explanation/sessions-and-cookies)）が勧める一般的な形。このリポジトリでの実際の書き方は #6 の節を見る。

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Cookie を読む | `cookies()` / `headers()`（`next/headers`） | サーバー関数の中で `getCookie` など（`@tanstack/react-start/server`） | loader・action の `request.headers.get("Cookie")` | サーバールートで `getRequestHeader(event, 'cookie')`。ページの `useFetch` は自動で転送 | `"use server"` の中で `getRequestEvent().request` | `handle` で `event.request` から読み、`locals` に入れる | インターセプターで `inject(REQUEST)`（サーバーだけ） |
| 守る場所 | `proxy.ts`（Cookie があるかだけ）+ データを取るところ（DAL） | pathless レイアウト（`_authed`）の `beforeLoad` | 各 loader の先頭（middleware も） | ルートミドルウェア（`definePageMeta`） | `query` の中で `redirect` を投げる | 各ページの `+page.server.ts` の `load` | 関数ガード（`canActivate`） |
| 未ログインのとき | proxy が `NextResponse.redirect` | `throw redirect({ to: '/login', search: { redirect } })` | `redirect("/login")` | `navigateTo('/login')`（SSR は 302） | `throw redirect(...)`（SSR は 302） | `redirect(303, ...)` | `UrlTree` を返す（SSR は 302） |
| ログインの送信先 | Server Action | `createServerFn`（RPC） | ルートの `action` | 自分のサーバールート（`POST /api/login`） | `action` + `"use server"`（RPC） | form actions（`+page.server.ts` の `actions`） | API（ブラウザから直接） |
| フォーム | `<form action={...}>` + `useActionState`。JS なしでも動く | `onSubmit` で `useServerFn`。JS が要る | `<Form method="post">`。JS なしでも動く | `@submit.prevent` で `$fetch`。JS が要る | `<form action={login} method="post">` + `useSubmission`。JS なしでも動く | `<form method="POST" use:enhance>`。JS なしでも動く | Signal Forms（`[formRoot]`・`[formField]`）。JS が要る |
| `Set-Cookie` をブラウザへ | `cookies().set()` | `setCookie`（`@tanstack/react-start/server`） | `redirect(to, { headers: { "Set-Cookie": ... } })` | `appendResponseHeader(event, 'set-cookie', ...)` | `getRequestEvent().response.headers.append(...)` | `cookies.set()`（`cookies.parse` で分解して） | 要らない（ブラウザが API から直接受け取る） |
| 戻り先 | `searchParams` から読む | `redirect({ search })`、`validateSearch` で型付き | `request.url` から作る | `to.fullPath` → `route.query.redirect` | `location` を `query` の引数で渡す → 隠しフィールド | `url` → `url.searchParams` | `state.url` → `ActivatedRoute` の `queryParamMap` |

- **Nuxt** は「アプリのサーバーに API（サーバールート）を作り、ページはそれを呼ぶ」形なので、ログインもサーバールートになる。`useFetch` がサーバーで Cookie を自動で転送してくれるので、ページのデータの取り方は #5 から変わらない。ページを守るのはルーターのミドルウェアで、サーバーとブラウザの両方で動く（TanStack Start の `beforeLoad` に近い）
- **SolidStart** は、サーバーとの境目が関数（`"use server"`）なので、ログインの確かめもログインそのものも「サーバー関数」として書く。`query` と `action` は Solid Router のもので、`redirect` を投げると遷移になる。React Router の loader / action と TanStack Start の `createServerFn` の中間のような形。single flight で往復を 1 回減らす代わりに、Cookie の読み方に気をつける必要がある
- **SvelteKit** は、すべてのリクエストを `handle` が通るので、ここでユーザーを `locals` に入れるのが標準。フォームは HTML のフォームの上に作っていて JS なしでも動き、Web 標準の `Request` と `cookies` を扱う点で React Router にいちばん近い。`Set-Cookie` を生で足せず `cookies.set` を通すのは Next.js と同じ
- **Angular** だけは、ログインを SPA の形（ブラウザ → API）でする。`HttpClient`・ルーター・フォームがサーバーとブラウザで同じ部品で、違いは DI（`REQUEST` が注入されるか）で出る。そのため Cookie の付け方は「サーバーでは転送、ブラウザでは `withCredentials`」を 1 つのインターセプターに書くことになり、転送キャッシュに Cookie 付きの応答を入れるかを決める必要があった

## テスト

ルートの `pnpm -r test` で流れる。API は呼ばず、`fetch`（Angular は `HttpTestingController`、Nuxt は `registerEndpoint`）を差し替えて、「API に何を送ったか（Cookie・Origin）」と「ブラウザに何を返したか（リダイレクト先・`Set-Cookie`）」を確かめる。本物の API とブラウザを通したシナリオは、[#16](https://github.com/o-okn/frontend-catchup/issues/16) の E2E で全アプリに流す。

| | 未ログインならリダイレクト | ログイン | ログアウト |
| --- | --- | --- | --- |
| Nuxt | [test/nuxt/auth.test.ts](../apps/nuxt/test/nuxt/auth.test.ts)（ミドルウェアを直接呼ぶ。`navigateTo` は `mockNuxtImport`） | 同じファイル（ログイン画面を描き、`/api/login` を `registerEndpoint` で差し替え） | 同じファイル（`layouts/default.vue` を描いてボタンを押す） |
| SolidStart | [src/lib/server/session.test.ts](../apps/solid/src/lib/server/session.test.ts)（`requireUser` が投げる `Response` の `Location`） | 同じファイル（`signIn`） | 同じファイル（`signOut`） |
| SvelteKit | [src/routes/auth.test.ts](../apps/svelte/src/routes/auth.test.ts)（`load` に `locals` を渡す） | 同じファイル（`actions.default` に `Request` を渡す） | 同じファイル（`logout/+server.ts` の `POST`） |
| Angular | [src/app/auth.spec.ts](../apps/angular/src/app/auth.spec.ts)（`RouterTestingHarness` でガード付きのルートへ遷移） | 同じファイル（ログイン画面を描いてフォームを送る） | 同じファイル（`AuthedLayout` を描いてボタンを押す） |

- SvelteKit の `load`・action・`+server.ts` は「イベントを受けて値を返すか `redirect` を投げる」関数なので、何も差し替えずにそのまま呼べる。React Router と同じくテストしやすい
- SolidStart の `query`・`action` はルーターの中でしか呼べないので、中身を `"use server"` の外の関数（`src/lib/server/session.ts`）に分け、そちらをテストした。`getRequestEvent` は `vi.mock` で差し替え
- Nuxt は `@nuxt/test-utils` の Nuxt 環境で、ミドルウェアもページもそのまま動かせる。サーバールート（Nitro）は単体ではテストしていない（動かして確かめた）
- Angular は `HttpTestingController` で、インターセプターが `withCredentials` を付けたかまで確かめられる

## 動かして確かめる

```sh
pnpm db:migrate && pnpm db:seed
pnpm --filter api dev                  # 8787
pnpm --filter nuxt-app dev             # 3004
pnpm --filter solid-app dev            # 3005
pnpm --filter svelte-app dev           # 3006
pnpm --filter angular-app dev          # 3007
```

`http://localhost:3004/` を開くとログイン画面に飛ぶ。`ren@example.com` / `password1234` でログインすると、プロジェクト 1 だけが見える。そのまま `http://localhost:3007/` を開くと、ログイン済みとして一覧が出る（Cookie を共有しているため）。

## 読むファイル

- Nuxt: [app/middleware/auth.ts](../apps/nuxt/app/middleware/auth.ts)・[app/composables/useCurrentUser.ts](../apps/nuxt/app/composables/useCurrentUser.ts)・[app/pages/login.vue](../apps/nuxt/app/pages/login.vue)・[app/layouts/default.vue](../apps/nuxt/app/layouts/default.vue)・[server/utils/api.ts](../apps/nuxt/server/utils/api.ts)・[server/api/login.post.ts](../apps/nuxt/server/api/login.post.ts)・[server/api/logout.post.ts](../apps/nuxt/server/api/logout.post.ts)・[server/api/session.get.ts](../apps/nuxt/server/api/session.get.ts)
- SolidStart: [src/lib/auth.ts](../apps/solid/src/lib/auth.ts)・[src/lib/server/session.ts](../apps/solid/src/lib/server/session.ts)・[src/routes/(authed).tsx](<../apps/solid/src/routes/(authed).tsx>)・[src/routes/login.tsx](../apps/solid/src/routes/login.tsx)・[src/components/UserMenu.tsx](../apps/solid/src/components/UserMenu.tsx)
- SvelteKit: [src/hooks.server.ts](../apps/svelte/src/hooks.server.ts)・[src/lib/server/session.ts](../apps/svelte/src/lib/server/session.ts)・[src/routes/+page.server.ts](../apps/svelte/src/routes/+page.server.ts)・[src/routes/+layout.server.ts](../apps/svelte/src/routes/+layout.server.ts)・[src/routes/login/+page.server.ts](../apps/svelte/src/routes/login/+page.server.ts)・[src/routes/logout/+server.ts](../apps/svelte/src/routes/logout/+server.ts)
- Angular: [credentials.interceptor.ts](../apps/angular/src/app/credentials.interceptor.ts)・[auth.ts](../apps/angular/src/app/auth.ts)・[auth.guard.ts](../apps/angular/src/app/auth.guard.ts)・[login/login.ts](../apps/angular/src/app/login/login.ts)・[app.config.ts](../apps/angular/src/app/app.config.ts)・[app.routes.server.ts](../apps/angular/src/app/app.routes.server.ts)
- 公式ドキュメント: [Nuxt: Data Fetching](https://nuxt.com/docs/4.x/getting-started/data-fetching)・[Nuxt: middleware](https://nuxt.com/docs/4.x/directory-structure/app/middleware)・[SvelteKit: Auth](https://svelte.dev/docs/kit/auth)・[SvelteKit: Form actions](https://svelte.dev/docs/kit/form-actions)・[Angular: Signal Forms](https://angular.dev/guide/forms/signals/overview)・[Angular: SSR](https://angular.dev/guide/ssr)、SolidStart は公式テンプレート `solidjs/templates` の `solid-start-v2/with-auth`
