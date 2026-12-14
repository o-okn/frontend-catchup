# 05. ログインとセッション

Cookie・セッション・CORS の本質と API の呼び方は [02 章](02-auth-and-cookies.md)。この章は、それを各アプリの**画面**にどう組み込むかを、7 つのアプリ（Next.js・TanStack Start・React Router・Nuxt・SolidStart・SvelteKit・Angular）で見比べる。React の 3 アプリは [#6](https://github.com/o-okn/frontend-catchup/issues/6)、残りの 4 つは [#7](https://github.com/o-okn/frontend-catchup/issues/7) で書いた。

## やりたいこと

- `/login` にメールアドレスとパスワードのフォームを出し、ログインできる。間違えたら「メールアドレスかパスワードが違います」
- ログインしていなければ、ログイン必須のページ（いまは `/` のプロジェクトの一覧）を開いたときにログイン画面へ飛ばす
- ログインしたら、**元のページへ戻す**（`/login?redirect=/?page=2` のように、戻り先を URL に持たせる）
- ページの上にログイン中のユーザーの名前とログアウトのボタンを出す。ログアウトしたらログイン画面へ

SSR のアプリでは、アプリのサーバーが次の 3 つをする（[02 章の「SSR では何が変わるか」](02-auth-and-cookies.md#ssr-では何が変わるか)）。

1. ページを作るとき、ブラウザから来たリクエストの `Cookie` ヘッダーを、そのまま API に付けて送る
2. ログイン・ログアウトをアプリのサーバーが代わりにするなら、API の応答の `Set-Cookie` を、ブラウザへの応答に書き写す
3. `/api/auth/*` への POST には `Origin` を付ける（下の「[共通の注意](#共通の注意)」）

Next.js・TanStack Start・React Router・Nuxt・SolidStart・SvelteKit の 6 つは、ブラウザは API を直接呼ばず、ログインもアプリのサーバーを通す（**ブラウザ → アプリのサーバー → API**）。Angular だけは、ログイン・ログアウトと画面の中の遷移でブラウザが API を直接呼び、最初の表示だけサーバーが Cookie を転送する（[04 章の「まとめ」](04-other-meta-frameworks.md#まとめ)の通り、`HttpClient` がサーバーとブラウザで同じ部品だから）。

Cookie は API（`localhost:8787`）が発行した `better-auth.session_token` そのもので、アプリが自分の Cookie を作るわけではない。localhost の Cookie はポートを区別しないので、**ログインの状態は全アプリで共有される**（3001 でログインすると 3002 や 3007 でもログイン中になり、どれかでログアウトすると全部ログアウトになる）。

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

SSR のフレームワークは、HTML を返す**前に**サーバーでセッションを確かめ、HTTP の 302/303/307 でログイン画面へ飛ばせる。ちらつかない。違うのは、その確かめを**どこに書くか**と、**Cookie をどこで読むか**。

## Next.js

### ページの守り方: proxy（旧 middleware）+ データを取るところ

Next.js 16 では、リクエストごとにルートの前で動くファイルは `middleware.ts` から **`proxy.ts`** に名前が変わった（`middleware` は非推奨。`node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md`）。アプリの直下（`app/` と同じ階層）に置く。

```ts
// apps/next/proxy.ts
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/login") return NextResponse.next();
  const hasSession = sessionCookieNames.some((name) => request.cookies.has(name));
  if (hasSession) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("redirect", pathname + search);
  return NextResponse.redirect(url);
}
```

proxy は**Cookie があるかだけ**を見て、API には問い合わせない。Next.js の認証のガイド（`docs/app/guides/authentication.md` の「Optimistic checks with Proxy」）がそう勧めている。proxy はプリフェッチも含めた全部のリクエストで動くので、そこで DB や API を呼ぶと遅くなるため。「楽観的な確かめ（optimistic check）」と呼んでいる。

Cookie が本物か（期限切れ・ログアウト済みでないか）は、**データを取るところ**で確かめる。ガイドの言う Data Access Layer（[lib/session.ts](../apps/next/lib/session.ts)）。

```ts
// apps/next/lib/session.ts
export const getCurrentUser = cache(async (): Promise<User> => {
  const res = await fetch(`${apiUrl()}/api/auth/get-session`, {
    headers: { cookie: await requestCookie() }, // (await headers()).get("cookie")
  });
  const body = (await res.json()) as { user: User } | null;
  if (!body) redirect("/login");
  // ...
});
```

一覧を取る [app/(authed)/project-list.tsx](<../apps/next/app/(authed)/project-list.tsx>) も、API が 401 を返したら `redirect("/login")` する。proxy は「入り口でのふるい」、本当の守りは API の 401 と、それを受けた `redirect()`、という二段構え。

- `cacheComponents: true` のもとでは、`headers()`・`cookies()` を読むコンポーネントは `<Suspense>` の内側に置く（外だと `build` がエラー）。ユーザーの名前（`CurrentUser`）と一覧（`ProjectList`）は別々の `<Suspense>` で包んでいる（#8 で、ユーザーの名前はログイン後の画面の共通のレイアウト [app/(authed)/layout.tsx](<../apps/next/app/(authed)/layout.tsx>) に、一覧は [app/(authed)/page.tsx](<../apps/next/app/(authed)/page.tsx>) に分かれた）。殻（見出し）は先に出て、ユーザーと一覧は後から流れてくる
- `<Suspense>` の内側で `redirect()` すると、すでに 200 で HTML を流し始めているので、HTTP の 307 ではなく、HTML の中の指示（`<meta http-equiv="refresh">` と RSC の `NEXT_REDIRECT`）で飛ぶ。Cookie がない普通のケースは proxy が 307 で先に飛ばすので、これは「Cookie はあるが無効」のときだけ
- 戻り先は proxy でしか付けていない（Server Component からは今のパスが取りにくい）。無効な Cookie で飛ばされたときは、ログイン後に `/` へ戻る
- `getCurrentUser` は React の `cache()` で包んだ。1 回の描画の中で何度呼んでも、API への問い合わせは 1 回になる

### ログイン・ログアウト: Server Actions

フォームの送信先は **Server Action**（`'use server'` を書いたファイルの関数）。[app/auth-actions.ts](../apps/next/app/auth-actions.ts)。

```ts
// apps/next/app/auth-actions.ts
"use server";

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await browserOrigin()) },
    body: JSON.stringify({ email, password }),
  });
  if (res.status === 401) return { error: "メールアドレスかパスワードが違います", email };
  // ...
  await copySetCookie(res); // Set-Cookie → cookies().set()
  redirect(safeRedirect(formData.get("redirect")));
}
```

- フォームは Client Component（[app/login/login-form.tsx](../apps/next/app/login/login-form.tsx)）で、React 19 の `useActionState(login, {})` を使う。エラーの文言とボタンの「ログイン中…」を出すため。`<form action={formAction}>` は JS が届く前でも普通の POST として動く（Next.js がフォームに隠しフィールドを埋め込む）
- `Set-Cookie` の書き写しは `cookies().set()` でする。Next.js には「生の `Set-Cookie` を足す」API がないので、API の `Set-Cookie` を名前・値・属性に分けて渡す（[lib/set-cookie.ts](../apps/next/lib/set-cookie.ts)）。`cookies().set()` は値を `encodeURIComponent` し直すので、先に `decodeURIComponent` で戻しておく（Better Auth の値には `%2B` などが入っている）
- 戻り先 `redirect` は、ログイン画面のページ（Server Component）が `searchParams` から読んで、フォームの隠しフィールドに入れる
- ログアウトは `<form action={logout}>` だけ（[app/(authed)/current-user.tsx](<../apps/next/app/(authed)/current-user.tsx>)）。Server Component の中にフォームを書け、ボタンのための Client Component は要らない

## TanStack Start

### ページの守り方: pathless レイアウトの `beforeLoad`

`_` で始まるファイル（[src/routes/\_authed.tsx](../apps/tanstack/src/routes/_authed.tsx)）は、URL に出ない（pathless）レイアウトになる。その下（`src/routes/_authed/`）に置いたルートは、全部このレイアウトの `beforeLoad` を通る。一覧のページは `src/routes/_authed/index.tsx` に置いている（`src/routes/index.tsx` から移した。URL は `/` のまま）。TanStack Start の認証のガイドと同じ形。

```tsx
// apps/tanstack/src/routes/_authed.tsx
export const Route = createFileRoute('/_authed')({
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUser() // createServerFn
    if (!user) {
      throw redirect({ to: '/login', search: { redirect: location.href } })
    }
    return { user } // 子のルートの context に入る
  },
  component: AuthedLayout,
})
```

- `beforeLoad` は loader より前に、親から子の順に動く。ここで `redirect` を投げると子の loader は動かない
- `beforeLoad` は loader と同じく**サーバーとブラウザの両方**で動く（最初の表示はサーバー、その後の遷移はブラウザ）。だからセッションを確かめる処理は `createServerFn` にした（[src/server/auth.ts](../apps/tanstack/src/server/auth.ts)）。ブラウザで動くときは、サーバー関数への RPC になり、ブラウザがアプリのサーバーに Cookie を送り、アプリのサーバーが API に転送する
- 返した `{ user }` は、`Route.useRouteContext()` で読める。レイアウトがユーザーの名前とログアウトのボタンを出す
- `redirect({ to: '/login', search: { redirect } })` は型が付く。ログイン画面のルートが `validateSearch` で `redirect` を受け取ると宣言しているので、`to` や `search` を間違えると型エラーになる
- ガイドの通り、`beforeLoad` は**画面の遷移のためのもの**で、守りの本体ではない。サーバー関数は RPC として URL を直接叩けるので、データを取るサーバー関数（`getProjects`）の側でも、API の 401 を受けて `redirect` を投げる

```ts
// apps/tanstack/src/server/projects.ts
const client = createClient(apiUrl(), {
  headers: { cookie: getRequestHeader('cookie') ?? '' },
})
const res = await client.api.projects.$get()
if (res.status === 401) throw redirect({ to: '/login' })
```

### ログイン・ログアウト: `createServerFn` と `useServerFn`

```ts
// apps/tanstack/src/server/auth.ts
export const login = createServerFn({ method: 'POST' })
  .validator((data: LoginInput): LoginInput => { /* 型を確かめ、redirect を safeRedirect に通す */ })
  .handler(async ({ data }) => {
    const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, { ... })
    if (res.status === 401) return { error: 'メールアドレスかパスワードが違います' }
    appendResponseHeader('set-cookie', res.headers.getSetCookie()) // 生の Set-Cookie をそのまま
    throw redirect({ href: data.redirect })
  })
```

- 画面（[src/routes/login.tsx](../apps/tanstack/src/routes/login.tsx)）は、フォームの `onSubmit` で `preventDefault()` して、`useServerFn(login)` で包んだ関数を呼ぶ。サーバー関数が投げた `redirect` は、`useServerFn` がブラウザ側で受け取って遷移する。失敗なら戻り値の `error` を `useState` に入れて出す。成功したときの戻り値は遷移（`router.navigate`）の結果の `undefined` で、サーバー関数の型（`{ error: string }`）とは違うので、`undefined` もありうるものとして読む
- フォームは JS が動いてから送られる（JS なしの POST にはならない）。Next.js と React Router との違い
- ログインの前とログアウトの後に `router.clearCache()` を呼ぶ。TanStack Router はブラウザの中に loader の結果をキャッシュし（既定で 5 分残る）、古いデータをまず描画してから裏で読み直すので、同じタブでユーザー A がログアウトして B でログインすると、B の画面に A のプロジェクトが一瞬出る。Next.js（サーバーで毎回描画）と React Router（遷移のたびに loader を実行）ではこの問題は起きない
- `Set-Cookie` の書き写しは `appendResponseHeader('set-cookie', [...])`（`@tanstack/react-start/server`）。配列をそのまま渡せる
- `validator` はサーバーで動く。サーバー関数は RPC として誰からでも呼べるので、受け取った値の型を確かめる（ブラウザ向けのバンドルからは、`validator` も `handler` も消える）
- `@tanstack/react-start/server` を import したファイルの関数を、サーバー関数の外に export すると、ブラウザ向けのバンドルに入ってしまい、`vite build` が「Import denied in client environment」で止まる。Cookie を読むヘルパーは export せず、サーバー関数の中だけで使った

## React Router

### ページの守り方: `loader` の先頭で確かめて `redirect` を投げる（#8 で middleware に移した）

```ts
// apps/react-router/app/lib/session.server.ts
export async function requireUser(request: Request): Promise<User> {
  const user = await getUser(request); // Cookie を転送して get-session
  if (!user) throw redirectToLogin(request); // /login?redirect=<今のパス>
  return user;
}

// apps/react-router/app/routes/home.tsx
export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);
  const client = createServerClient(requestCookie(request));
  const res = await client.api.projects.$get();
  if (res.status === 401) throw redirectToLogin(request);
  // ...
}
```

- loader は Web 標準の `Request` を受け取るので、`request.headers.get("cookie")` で Cookie を、`request.url` で今のパスを取れる。`redirect()` は `Location` ヘッダー付きの `Response` を作るだけで、それを `throw` すると React Router がそのまま返す（SSR なら 302、遷移なら `.data` の応答の中の指示）
- **親のルートの loader では子を守れない。** React Router の loader は並列に動くので、レイアウトの loader で `redirect` を投げても、子の loader は動いてしまう。ドキュメント（Middleware のページ）の通り、守りたい loader・action はそれぞれ自分で確かめる
- React Router v8 では **middleware** が常に有効（v7 の `future.v8_middleware`）。ルートモジュールで `export const middleware = [authMiddleware]` とすると、loader より前に動き、`next()` を呼ぶ前に `redirect` を投げれば子の loader は動かない。#6 の時点ではログイン必須のページが `/` の 1 つだけだったので、上のように loader で書いた
- **#8 で middleware に移した。** プロジェクト・タスクの画面が増え、全部をレイアウト [app/routes/authed.tsx](../apps/react-router/app/routes/authed.tsx) の下に置いたので、そのレイアウトの `middleware` で `requireUser` を呼び、ユーザーを `context` に入れる形にした（[06 章](06-routing-and-layout.md#react-router)）。`requireUser` 自体は上のまま

### ログイン・ログアウト: `<Form>` と `action`

```ts
// apps/react-router/app/routes/login.tsx
export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, { ... });
  if (res.status === 401) {
    return data({ error: "メールアドレスかパスワードが違います" }, { status: 401 });
  }
  // API の Set-Cookie をそのまま redirect の応答に載せる
  return redirect(safeRedirect(form.get("redirect")), { headers: setCookieHeaders(res) });
}
```

- フォームは `<Form method="post">`。JS が届く前は普通の HTML のフォームの POST として、届いた後は React Router が `fetch` で送って画面を書き換える。どちらでも同じ `action` が動く
- `action` の戻り値はコンポーネントの `actionData` に入る（エラーの文言）。送信中かは `useNavigation().state`
- `Set-Cookie` の書き写しは、`Headers` に `append("Set-Cookie", ...)` して `redirect()` に渡すだけ。応答は Web 標準の `Response` なので、Next.js のように分解しなくてよい
- ログアウトは画面のないルート [app/routes/logout.tsx](../apps/react-router/app/routes/logout.tsx)（`action` だけ）。一覧のページから `<Form method="post" action="/logout">` で送る。`/logout` を GET で開いたら `/` に戻す（GET でログアウトさせない）
- 戻り先は、ログイン画面の `loader` が URL から読み、フォームの隠しフィールドに入れる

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

`@solidjs/start/http` にも `getRequestHeader('cookie')` があるが、こちらは使わなかった。理由は下の「[single flight と Cookie](#single-flight-と-cookie)」。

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

- **ログインはブラウザが API を直接呼ぶ。** `Set-Cookie` はブラウザが覚えるので、書き写しは要らない。`Origin` はブラウザが付ける（`http://localhost:3007` は `WEB_ORIGINS` に入っている）。他の 6 つのような「アプリのサーバーでのログイン」はない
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

アプリのサーバーがログインする 6 つは、**ブラウザがアプリのサーバーへの POST に付けてきた `Origin` を、そのまま API に渡している**。許可するかどうかは API（`WEB_ORIGINS`）が決める。#4・#5 の仮のログインのように自分の Origin（`http://localhost:3001`・`http://localhost:3004` など）を書き込むと、別のサイトから来た POST でも API の確かめを素通りしてしまうため。

- Next.js: `(await headers()).get("origin")`。Server Action は Next.js 自身も `Origin` と `Host` が同じかを確かめている
- TanStack Start: `getRequestHeader('origin')`
- React Router: `request.headers.get("origin")`
- Nuxt: `getRequestHeader(event, 'origin')`
- SolidStart: `getRequestEvent().request.headers.get('origin')`
- SvelteKit: `request.headers.get('origin')`（SvelteKit 自身も、別 Origin からのフォームの POST を弾く）
- Angular: ブラウザが API を直接呼ぶので、ブラウザが自分で付ける

curl などで `Origin` なしに POST すると、API が 403 を返し、画面には「ログインできませんでした（403）」が出る。Nuxt では `Origin` なしや `http://evil.example.com` で `POST /api/login` を送ると、API が 403 を返し、アプリが「ログインできませんでした（403）」を返すことを curl で確かめた。

### 戻り先は自分のアプリの中だけ

`/login?redirect=https://evil.example.com` を踏ませて、ログイン後に外のサイトへ飛ばす（オープンリダイレクト）のを防ぐため、`/` で始まり `//` で始まらず、制御文字（タブ・改行など）と `\` を含まないものだけを通し、それ以外は `/` にした（各アプリの `safeRedirect`）。ブラウザは URL を解析するとき（WHATWG URL）にタブ・改行を取り除き、`\` を `/` とみなすので、`/\t/evil.example.com` や `/\evil.example.com` は `//evil.example.com`（別のホスト）になる。先頭の文字だけを見ていると、これを通してしまう。7 つとも同じ関数を持っているが、CLAUDE.md の「共通化のための抽象を作らない」に従って、アプリごとに置いた。

### セッションの延長の `Set-Cookie` は書き写していない

API は、ログインから 1 日以上たったセッションを使うと、普通のエンドポイントの応答にも期限を延ばす `Set-Cookie` を載せる。ページを作るときの API の応答の `Set-Cookie` は書き写していないので、ブラウザの Cookie はログインから 7 日で切れる（サーバーのセッションは延びている）。切れたらログインし直すだけで、壊れはしない（[02 章](02-auth-and-cookies.md#ssr-で-cookie-を転送するときの注意)）。Angular はブラウザから API を直接呼ぶ部分では、ブラウザが自分で受け取る。

## 違いと理由

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Cookie を読む | `headers()` / `cookies()`（`next/headers`。どこからでも呼べる） | `getRequestHeader('cookie')`（`@tanstack/react-start/server`。サーバー関数の中） | `request.headers.get("cookie")`（loader・action の引数） | サーバールートで `getRequestHeader(event, 'cookie')`。ページの `useFetch` は自動で転送 | `"use server"` の中で `getRequestEvent().request` | `handle` で `event.request` から読み、`locals` に入れる | インターセプターで `inject(REQUEST)`（サーバーだけ） |
| 守る場所 | `proxy.ts`（Cookie があるか）+ データを取るところ（API の 401） | pathless レイアウトの `beforeLoad` + サーバー関数（API の 401） | レイアウトの `middleware`（#6 では各 loader の先頭） | ルートミドルウェア（`definePageMeta`） | `query` の中で `redirect` を投げる | 各ページの `+page.server.ts` の `load` | 関数ガード（`canActivate`） |
| 未ログインのとき | proxy が 307 | `beforeLoad` が `redirect` を投げる（SSR は 307、遷移はブラウザで） | middleware が `redirect` を投げる（SSR は 302） | `navigateTo('/login')`（SSR は 302） | `throw redirect(...)`（SSR は 302） | `redirect(303, ...)` | `UrlTree` を返す（SSR は 302） |
| ログインの送信先 | Server Action | `createServerFn`（RPC） | ルートの `action` | 自分のサーバールート（`POST /api/login`） | `action` + `"use server"`（RPC） | form actions（`+page.server.ts` の `actions`） | API（ブラウザから直接） |
| フォーム | `<form action={...}>` + `useActionState`。JS なしでも動く | `onSubmit` で `useServerFn` を呼ぶ。JS が要る | `<Form method="post">`。JS なしでも動く | `@submit.prevent` で `$fetch`。JS が要る | `<form action={login} method="post">` + `useSubmission`。JS なしでも動く | `<form method="POST" use:enhance>`。JS なしでも動く | Signal Forms（`[formRoot]`・`[formField]`）。JS が要る |
| `Set-Cookie` をブラウザへ | `cookies().set()` に分解して渡す | `appendResponseHeader('set-cookie', [...])` | `redirect(to, { headers })` | `appendResponseHeader(event, 'set-cookie', ...)` | `getRequestEvent().response.headers.append(...)` | `cookies.set()`（`cookies.parse` で分解して） | 要らない（ブラウザが API から直接受け取る） |
| 戻り先 | proxy が付け、ページが `searchParams` から読む | `redirect({ search })`、`validateSearch` で型付き | `requireUser` が `request.url` から作り、ログイン画面の loader が読む | `to.fullPath` → `route.query.redirect` | `location` を `query` の引数で渡す → 隠しフィールド | `url` → `url.searchParams` | `state.url` → `ActivatedRoute` の `queryParamMap` |

- **Next.js** は、リクエストの値（`headers()`・`cookies()`）を「どこからでも呼べる関数」として渡す。その代わり、どこで呼んだかによって動きが変わる（`<Suspense>` の外なら `build` がエラー、`'use cache'` の中なら例外）。守りを proxy と Data Access Layer の二段に分けるのは、proxy が全リクエストで動く軽い層で、`cacheComponents` の殻を壊さずに入り口で弾けるから
- **TanStack Start** は、ルーターが主役で、サーバーは「サーバー関数」として呼ぶもの。`beforeLoad` はブラウザでも動くので、守りの判断もブラウザから RPC で問い合わせる形になる。その代わり、戻り先の `search` まで型が付く。フォームは素の React と同じく `onSubmit` で書く
- **React Router** は、HTTP のリクエストとレスポンスをそのまま扱う。Cookie は `Request` のヘッダー、ログインの結果は `Set-Cookie` 付きの `Response`（`redirect`）で、Go の `http.Handler` で書くのとほとんど同じ。素の HTML のフォームの上に作っているので、JS なしでもログインできる
- **Nuxt** は「アプリのサーバーに API（サーバールート）を作り、ページはそれを呼ぶ」形なので、ログインもサーバールートになる。`useFetch` がサーバーで Cookie を自動で転送してくれるので、ページのデータの取り方は #5 から変わらない。ページを守るのはルーターのミドルウェアで、サーバーとブラウザの両方で動く（TanStack Start の `beforeLoad` に近い）
- **SolidStart** は、サーバーとの境目が関数（`"use server"`）なので、ログインの確かめもログインそのものも「サーバー関数」として書く。`query` と `action` は Solid Router のもので、`redirect` を投げると遷移になる。React Router の loader / action と TanStack Start の `createServerFn` の中間のような形。single flight で往復を 1 回減らす代わりに、Cookie の読み方に気をつける必要がある
- **SvelteKit** は、すべてのリクエストを `handle` が通るので、ここでユーザーを `locals` に入れるのが標準。フォームは HTML のフォームの上に作っていて JS なしでも動き、Web 標準の `Request` と `cookies` を扱う点で React Router にいちばん近い。`Set-Cookie` を生で足せず `cookies.set` を通すのは Next.js と同じ
- **Angular** だけは、ログインを SPA の形（ブラウザ → API）でする。`HttpClient`・ルーター・フォームがサーバーとブラウザで同じ部品で、違いは DI（`REQUEST` が注入されるか）で出る。そのため Cookie の付け方は「サーバーでは転送、ブラウザでは `withCredentials`」を 1 つのインターセプターに書くことになり、転送キャッシュに Cookie 付きの応答を入れるかを決める必要があった

## テスト

ルートの `pnpm -r test` で流れる。API は呼ばず、`fetch` を差し替えて（React の 3 つ・SolidStart・SvelteKit は Vitest の `vi.stubGlobal`、Nuxt は `registerEndpoint`、Angular は `HttpTestingController`）、「API に何を送ったか（Cookie・Origin）」と「ブラウザに何を返したか（リダイレクト先・`Set-Cookie`）」を確かめる。本物の API とブラウザを通したシナリオは、[#16](https://github.com/o-okn/frontend-catchup/issues/16) の E2E で全アプリに流す。

| | 未ログインならリダイレクト | ログイン | ログアウト |
| --- | --- | --- | --- |
| Next.js | [proxy.test.ts](../apps/next/proxy.test.ts)（`NextRequest` を作って `proxy()` を呼ぶ） | [app/auth-actions.test.ts](../apps/next/app/auth-actions.test.ts)（`next/headers`・`next/navigation` を `vi.mock`） | 同じファイル |
| TanStack Start | [src/routes/-\_authed.test.ts](../apps/tanstack/src/routes/-_authed.test.ts)（`Route.options.beforeLoad` を呼ぶ） | [src/server/auth.test.ts](../apps/tanstack/src/server/auth.test.ts)（`createServerFn` を `vi.mock` で「ただの関数」に） | 同じファイル |
| React Router | [app/routes/auth.test.ts](../apps/react-router/app/routes/auth.test.ts)（レイアウトの `middleware` に `Request` を渡す） | 同じファイル（`action` に `Request` を渡す） | 同じファイル（`/logout` の `action`） |
| Nuxt | [test/nuxt/auth.test.ts](../apps/nuxt/test/nuxt/auth.test.ts)（ミドルウェアを直接呼ぶ。`navigateTo` は `mockNuxtImport`） | 同じファイル（ログイン画面を描き、`/api/login` を `registerEndpoint` で差し替え） | 同じファイル（`layouts/default.vue` を描いてボタンを押す） |
| SolidStart | [src/lib/server/session.test.ts](../apps/solid/src/lib/server/session.test.ts)（`requireUser` が投げる `Response` の `Location`） | 同じファイル（`signIn`） | 同じファイル（`signOut`） |
| SvelteKit | [src/routes/auth.test.ts](../apps/svelte/src/routes/auth.test.ts)（`load` に `locals` を渡す） | 同じファイル（`actions.default` に `Request` を渡す） | 同じファイル（`logout/+server.ts` の `POST`） |
| Angular | [src/app/auth.spec.ts](../apps/angular/src/app/auth.spec.ts)（`RouterTestingHarness` でガード付きのルートへ遷移） | 同じファイル（ログイン画面を描いてフォームを送る） | 同じファイル（`AuthedLayout` を描いてボタンを押す） |

- React Router の loader・action（と middleware）は `Request` → `Response` の関数なので、何も差し替えずにそのまま呼べる。いちばんテストしやすい
- SvelteKit の `load`・action・`+server.ts` は「イベントを受けて値を返すか `redirect` を投げる」関数なので、何も差し替えずにそのまま呼べる。React Router と同じくテストしやすい
- Next.js の Server Action は `headers()`・`cookies()`・`redirect()` がリクエストの文脈に頼るので、`vi.mock` で差し替えた。`redirect()` は本物でも例外を投げて処理を止める作りなので、テストでも「投げた例外の行き先」を見る
- TanStack Start の `createServerFn` は、Vite のプラグインが「サーバーでは関数、ブラウザでは RPC」に書き換える前提の書き方なので、プラグインを通さないテストでは `vi.mock` で「`validator` を通して `handler` を呼ぶだけ」のものに差し替えた。`src/routes/` の中のテストは、ファイル名を `-` で始めてルートの生成から外す（TanStack Router の規約）
- SolidStart の `query`・`action` はルーターの中でしか呼べないので、中身を `"use server"` の外の関数（`src/lib/server/session.ts`）に分け、そちらをテストした。`getRequestEvent` は `vi.mock` で差し替え
- Nuxt は `@nuxt/test-utils` の Nuxt 環境で、ミドルウェアもページもそのまま動かせる。サーバールート（Nitro）は単体ではテストしていない（動かして確かめた）
- Angular は `HttpTestingController` で、インターセプターが `withCredentials` を付けたかまで確かめられる

## 動かして確かめる

```sh
pnpm db:migrate && pnpm db:seed
pnpm --filter api dev                  # 8787
pnpm --filter next-app dev             # 3001
pnpm --filter tanstack-app dev         # 3002
pnpm --filter react-router-app dev     # 3003
pnpm --filter nuxt-app dev             # 3004
pnpm --filter solid-app dev            # 3005
pnpm --filter svelte-app dev           # 3006
pnpm --filter angular-app dev          # 3007
```

`http://localhost:3001/` を開くと `/login?redirect=%2F` に飛ぶ（どのアプリでも、未ログインで `/` を開くとログイン画面に飛ぶ）。`ren@example.com` / `password1234` でログインすると、プロジェクト 1 だけが見える。そのまま `http://localhost:3002/` や `http://localhost:3007/` を開くと、ログイン済みとして一覧が出る（Cookie を共有しているため）。

## 読むファイル

- Next.js: [proxy.ts](../apps/next/proxy.ts)・[lib/session.ts](../apps/next/lib/session.ts)・[lib/session-cookie.ts](../apps/next/lib/session-cookie.ts)・[lib/set-cookie.ts](../apps/next/lib/set-cookie.ts)・[app/auth-actions.ts](../apps/next/app/auth-actions.ts)・[app/login/page.tsx](../apps/next/app/login/page.tsx)・[app/login/login-form.tsx](../apps/next/app/login/login-form.tsx)・[app/(authed)/current-user.tsx](<../apps/next/app/(authed)/current-user.tsx>)・[app/(authed)/project-list.tsx](<../apps/next/app/(authed)/project-list.tsx>)
- TanStack Start: [src/routes/\_authed.tsx](../apps/tanstack/src/routes/_authed.tsx)・[src/routes/login.tsx](../apps/tanstack/src/routes/login.tsx)・[src/server/auth.ts](../apps/tanstack/src/server/auth.ts)・[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)
- React Router: [app/routes.ts](../apps/react-router/app/routes.ts)・[app/lib/session.server.ts](../apps/react-router/app/lib/session.server.ts)・[app/routes/authed.tsx](../apps/react-router/app/routes/authed.tsx)・[app/routes/home.tsx](../apps/react-router/app/routes/home.tsx)・[app/routes/login.tsx](../apps/react-router/app/routes/login.tsx)・[app/routes/logout.tsx](../apps/react-router/app/routes/logout.tsx)
- Nuxt: [app/middleware/auth.ts](../apps/nuxt/app/middleware/auth.ts)・[app/composables/useCurrentUser.ts](../apps/nuxt/app/composables/useCurrentUser.ts)・[app/pages/login.vue](../apps/nuxt/app/pages/login.vue)・[app/layouts/default.vue](../apps/nuxt/app/layouts/default.vue)・[server/utils/api.ts](../apps/nuxt/server/utils/api.ts)・[server/api/login.post.ts](../apps/nuxt/server/api/login.post.ts)・[server/api/logout.post.ts](../apps/nuxt/server/api/logout.post.ts)・[server/api/session.get.ts](../apps/nuxt/server/api/session.get.ts)
- SolidStart: [src/lib/auth.ts](../apps/solid/src/lib/auth.ts)・[src/lib/server/session.ts](../apps/solid/src/lib/server/session.ts)・[src/routes/(authed).tsx](<../apps/solid/src/routes/(authed).tsx>)・[src/routes/login.tsx](../apps/solid/src/routes/login.tsx)・[src/components/UserMenu.tsx](../apps/solid/src/components/UserMenu.tsx)
- SvelteKit: [src/hooks.server.ts](../apps/svelte/src/hooks.server.ts)・[src/lib/server/session.ts](../apps/svelte/src/lib/server/session.ts)・[src/routes/+page.server.ts](../apps/svelte/src/routes/+page.server.ts)・[src/routes/+layout.server.ts](../apps/svelte/src/routes/+layout.server.ts)・[src/routes/login/+page.server.ts](../apps/svelte/src/routes/login/+page.server.ts)・[src/routes/logout/+server.ts](../apps/svelte/src/routes/logout/+server.ts)
- Angular: [credentials.interceptor.ts](../apps/angular/src/app/credentials.interceptor.ts)・[auth.ts](../apps/angular/src/app/auth.ts)・[auth.guard.ts](../apps/angular/src/app/auth.guard.ts)・[login/login.ts](../apps/angular/src/app/login/login.ts)・[app.config.ts](../apps/angular/src/app/app.config.ts)・[app.routes.server.ts](../apps/angular/src/app/app.routes.server.ts)
- 公式のドキュメント: Next.js は `apps/next/node_modules/next/dist/docs/app/guides/authentication.md`・`authentication-with-cache-components.md`・`api-reference/file-conventions/proxy.md`、[TanStack Start の Authentication](https://tanstack.com/start/latest/docs/framework/react/guide/authentication)、[React Router の Middleware](https://reactrouter.com/how-to/middleware)、[Nuxt: Data Fetching](https://nuxt.com/docs/4.x/getting-started/data-fetching)・[Nuxt: middleware](https://nuxt.com/docs/4.x/directory-structure/app/middleware)・[SvelteKit: Auth](https://svelte.dev/docs/kit/auth)・[SvelteKit: Form actions](https://svelte.dev/docs/kit/form-actions)・[Angular: Signal Forms](https://angular.dev/guide/forms/signals/overview)・[Angular: SSR](https://angular.dev/guide/ssr)、SolidStart は公式テンプレート `solidjs/templates` の `solid-start-v2/with-auth`
