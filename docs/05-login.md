# 05. ログインとセッション

Cookie・セッション・CORS の本質と API の呼び方は [02 章](02-auth-and-cookies.md)。この章は、それを各アプリの**画面**にどう組み込むかを見比べる。いまは React の 3 アプリ（Next.js・TanStack Start・React Router）の節だけで、Nuxt・SolidStart・SvelteKit・Angular は [#7](https://github.com/o-okn/frontend-catchup/issues/7) で足す。

## やりたいこと

- `/login` にメールアドレスとパスワードのフォームを出し、ログインできる。間違えたら「メールアドレスかパスワードが違います」
- ログインしていなければ、ログイン必須のページ（いまは `/` のプロジェクトの一覧）を開いたときにログイン画面へ飛ばす
- ログインしたら、**元のページへ戻す**（`/login?redirect=/?page=2` のように、戻り先を URL に持たせる）
- ページの上にログイン中のユーザーの名前とログアウトのボタンを出す。ログアウトしたらログイン画面へ

3 つとも SSR なので、ブラウザは API を直接呼ばない。**ブラウザ → アプリのサーバー → API** の形で、アプリのサーバーが次の 3 つをする（[02 章の「SSR では何が変わるか」](02-auth-and-cookies.md#ssr-では何が変わるか)）。

1. ページを作るとき、ブラウザから来たリクエストの `Cookie` ヘッダーを、そのまま API に付けて送る
2. ログイン・ログアウトのとき、API の応答の `Set-Cookie` を、ブラウザへの応答に書き写す
3. `/api/auth/*` への POST には `Origin` を付ける（下の「[共通の注意](#共通の注意)」）

Cookie は API（`localhost:8787`）が発行した `better-auth.session_token` そのもので、アプリが自分の Cookie を作るわけではない。localhost の Cookie はポートを区別しないので、**ログインの状態は全アプリで共有される**（3001 でログインすると 3002 でもログイン中になり、どれかでログアウトすると全部ログアウトになる）。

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

SSR のフレームワークは、HTML を返す**前に**サーバーでセッションを確かめ、HTTP の 302/307 でログイン画面へ飛ばせる。ちらつかない。違うのは、その確かめを**どこに書くか**。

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

`_` で始まるファイル（[src/routes/\_authed.tsx](../apps/tanstack/src/routes/_authed.tsx)）は、URL に出ない（pathless）レイアウトになる。その下（`src/routes/_authed/`）に置いたルートは、全部このレイアウトの `beforeLoad` を通る。一覧のページは `src/routes/index.tsx` から `src/routes/_authed/index.tsx` に移した（URL は `/` のまま）。TanStack Start の認証のガイドと同じ形。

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

## 共通の注意

### `Origin` はブラウザのものを転送する

Better Auth は `/api/auth/*` への POST で `Origin` を確かめる。Node.js の `fetch` は `Sec-Fetch-Mode: cors` を自動で付けるので、アプリのサーバーからのログインも「ブラウザからのログイン」とみなされ、`Origin` がないと 403 になる（[02 章](02-auth-and-cookies.md#ssr-で-cookie-を転送するときの注意)）。

3 つとも、**ブラウザがアプリのサーバーへの POST に付けてきた `Origin` を、そのまま API に渡している**。許可するかどうかは API（`WEB_ORIGINS`）が決める。#4 の仮のログインのように自分の Origin（`http://localhost:3001`）を書き込むと、別のサイトから来た POST でも API の確かめを素通りしてしまうため。

- Next.js: `(await headers()).get("origin")`。Server Action は Next.js 自身も `Origin` と `Host` が同じかを確かめている
- TanStack Start: `getRequestHeader('origin')`
- React Router: `request.headers.get("origin")`

curl などで `Origin` なしに POST すると、API が 403 を返し、画面には「ログインできませんでした（403）」が出る。

### 戻り先は自分のアプリの中だけ

`/login?redirect=https://evil.example.com` を踏ませて、ログイン後に外のサイトへ飛ばす（オープンリダイレクト）のを防ぐため、`/` で始まり `//` で始まらず、制御文字（タブ・改行など）と `\` を含まないものだけを通し、それ以外は `/` にした（各アプリの `safeRedirect`）。ブラウザは URL を解析するとき（WHATWG URL）にタブ・改行を取り除き、`\` を `/` とみなすので、`/\t/evil.example.com` や `/\evil.example.com` は `//evil.example.com`（別のホスト）になる。先頭の文字だけを見ていると、これを通してしまう。3 つとも同じ関数を持っているが、CLAUDE.md の「共通化のための抽象を作らない」に従って、アプリごとに置いた。

### セッションの延長の `Set-Cookie` は書き写していない

API は、ログインから 1 日以上たったセッションを使うと、普通のエンドポイントの応答にも期限を延ばす `Set-Cookie` を載せる。ページを作るときの API の応答の `Set-Cookie` は書き写していないので、ブラウザの Cookie はログインから 7 日で切れる（サーバーのセッションは延びている）。切れたらログインし直すだけで、壊れはしない（[02 章](02-auth-and-cookies.md#ssr-で-cookie-を転送するときの注意)）。

## 違いと理由

| | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| Cookie を読む | `headers()` / `cookies()`（`next/headers`。どこからでも呼べる） | `getRequestHeader('cookie')`（`@tanstack/react-start/server`。サーバー関数の中） | `request.headers.get("cookie")`（loader・action の引数） |
| 守る場所 | `proxy.ts`（Cookie があるか）+ データを取るところ（API の 401） | pathless レイアウトの `beforeLoad` + サーバー関数（API の 401） | レイアウトの `middleware`（#6 では各 loader の先頭） |
| 未ログインのとき | proxy が 307 | `beforeLoad` が `redirect` を投げる（SSR は 307、遷移はブラウザで） | middleware が `redirect` を投げる（SSR は 302） |
| ログインの送信先 | Server Action | `createServerFn`（RPC） | ルートの `action` |
| フォーム | `<form action={...}>` + `useActionState`。JS なしでも動く | `onSubmit` で `useServerFn` を呼ぶ。JS が要る | `<Form method="post">`。JS なしでも動く |
| `Set-Cookie` の書き写し | `cookies().set()` に分解して渡す | `appendResponseHeader('set-cookie', [...])` | `redirect(to, { headers })` |
| 戻り先 | proxy が付け、ページが `searchParams` から読む | `redirect({ search })`、`validateSearch` で型付き | loader が `request.url` から作る |

- **Next.js** は、リクエストの値（`headers()`・`cookies()`）を「どこからでも呼べる関数」として渡す。その代わり、どこで呼んだかによって動きが変わる（`<Suspense>` の外なら `build` がエラー、`'use cache'` の中なら例外）。守りを proxy と Data Access Layer の二段に分けるのは、proxy が全リクエストで動く軽い層で、`cacheComponents` の殻を壊さずに入り口で弾けるから
- **TanStack Start** は、ルーターが主役で、サーバーは「サーバー関数」として呼ぶもの。`beforeLoad` はブラウザでも動くので、守りの判断もブラウザから RPC で問い合わせる形になる。その代わり、戻り先の `search` まで型が付く。フォームは素の React と同じく `onSubmit` で書く
- **React Router** は、HTTP のリクエストとレスポンスをそのまま扱う。Cookie は `Request` のヘッダー、ログインの結果は `Set-Cookie` 付きの `Response`（`redirect`）で、Go の `http.Handler` で書くのとほとんど同じ。素の HTML のフォームの上に作っているので、JS なしでもログインできる

## テスト

ルートの `pnpm -r test` で流れる（Vitest）。API は呼ばず、`fetch` を `vi.stubGlobal` で差し替えて、「API に何を送ったか（Cookie・Origin）」と「ブラウザに何を返したか（リダイレクト先・`Set-Cookie`）」を確かめる。本物の API とブラウザを通したシナリオは、[#16](https://github.com/o-okn/frontend-catchup/issues/16) の E2E で全アプリに流す。

| | 未ログインならリダイレクト | ログイン・ログアウト |
| --- | --- | --- |
| Next.js | [proxy.test.ts](../apps/next/proxy.test.ts)（`NextRequest` を作って `proxy()` を呼ぶ） | [app/auth-actions.test.ts](../apps/next/app/auth-actions.test.ts)（`next/headers`・`next/navigation` を `vi.mock`） |
| TanStack Start | [src/routes/-\_authed.test.ts](../apps/tanstack/src/routes/-_authed.test.ts)（`Route.options.beforeLoad` を呼ぶ） | [src/server/auth.test.ts](../apps/tanstack/src/server/auth.test.ts)（`createServerFn` を `vi.mock` で「ただの関数」に） |
| React Router | [app/routes/auth.test.ts](../apps/react-router/app/routes/auth.test.ts)（`loader` に `Request` を渡す） | 同じファイル（`action` に `Request` を渡す） |

- React Router の loader・action は `Request` → `Response` の関数なので、何も差し替えずにそのまま呼べる。いちばんテストしやすい
- Next.js の Server Action は `headers()`・`cookies()`・`redirect()` がリクエストの文脈に頼るので、`vi.mock` で差し替えた。`redirect()` は本物でも例外を投げて処理を止める作りなので、テストでも「投げた例外の行き先」を見る
- TanStack Start の `createServerFn` は、Vite のプラグインが「サーバーでは関数、ブラウザでは RPC」に書き換える前提の書き方なので、プラグインを通さないテストでは `vi.mock` で「`validator` を通して `handler` を呼ぶだけ」のものに差し替えた。`src/routes/` の中のテストは、ファイル名を `-` で始めてルートの生成から外す（TanStack Router の規約）

## 動かして確かめる

```sh
pnpm db:migrate && pnpm db:seed
pnpm --filter api dev                  # 8787
pnpm --filter next-app dev             # 3001
pnpm --filter tanstack-app dev         # 3002
pnpm --filter react-router-app dev     # 3003
```

`http://localhost:3001/` を開くと `/login?redirect=%2F` に飛ぶ。`ren@example.com` / `password1234` でログインすると、プロジェクト 1 だけが見える。そのまま `http://localhost:3002/` を開くと、ログイン済みとして一覧が出る（Cookie を共有しているため）。

## 読むファイル

- Next.js: [proxy.ts](../apps/next/proxy.ts)・[lib/session.ts](../apps/next/lib/session.ts)・[lib/session-cookie.ts](../apps/next/lib/session-cookie.ts)・[lib/set-cookie.ts](../apps/next/lib/set-cookie.ts)・[app/auth-actions.ts](../apps/next/app/auth-actions.ts)・[app/login/page.tsx](../apps/next/app/login/page.tsx)・[app/login/login-form.tsx](../apps/next/app/login/login-form.tsx)・[app/(authed)/current-user.tsx](<../apps/next/app/(authed)/current-user.tsx>)・[app/(authed)/project-list.tsx](<../apps/next/app/(authed)/project-list.tsx>)
- TanStack Start: [src/routes/\_authed.tsx](../apps/tanstack/src/routes/_authed.tsx)・[src/routes/login.tsx](../apps/tanstack/src/routes/login.tsx)・[src/server/auth.ts](../apps/tanstack/src/server/auth.ts)・[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)
- React Router: [app/routes.ts](../apps/react-router/app/routes.ts)・[app/lib/session.server.ts](../apps/react-router/app/lib/session.server.ts)・[app/routes/authed.tsx](../apps/react-router/app/routes/authed.tsx)・[app/routes/home.tsx](../apps/react-router/app/routes/home.tsx)・[app/routes/login.tsx](../apps/react-router/app/routes/login.tsx)・[app/routes/logout.tsx](../apps/react-router/app/routes/logout.tsx)
- 公式のドキュメント: Next.js は `apps/next/node_modules/next/dist/docs/app/guides/authentication.md`・`authentication-with-cache-components.md`・`api-reference/file-conventions/proxy.md`、[TanStack Start の Authentication](https://tanstack.com/start/latest/docs/framework/react/guide/authentication)、[React Router の Middleware](https://reactrouter.com/how-to/middleware)
