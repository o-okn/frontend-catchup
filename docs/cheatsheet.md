# 早見表: 7 つのフレームワークの書き方の対応

同じことを 7 つのフレームワークでどう書くかを、1 行ずつ並べた。どのセルも、このリポジトリのアプリのコードと、各章に書いたことから取っている（一般論ではなく、このアプリで実際にそう書いた・そうなった、という意味）。なぜそうなるかは、各行の右の「章」のリンク先に書いてある。

- 素の TS（`apps/vanilla`）の列は置いていない。素で書くと何を自分で書くことになるかは [01 章](01-what-frameworks-solve.md)と、各章の「素の TS ならこう」
- 版は [README](../README.md#アプリ) の表の通り（Next.js 16.5、TanStack Start 1.170、React Router 8.5、Nuxt 4.7、SolidStart 2.2、SvelteKit 3.5、Angular 22.3）。どれも版によって書き方が大きく変わるので、別の版では当てはまらないことがある
- 数字（待ち時間・JS の量・ビルドの時間）はここには置かず、[フレームワークの選び方](choosing.md)にまとめた

## ルーティング

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular | 章 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ルートの決め方 | `app/` のディレクトリ + `page.tsx` | `src/routes/` のファイル → 生成された木（`routeTree.gen.ts`） | `app/routes.ts` に表を書く | `app/pages/` のファイル | `src/routes/` のファイル（`<FileRoutes />`） | `src/routes/` のフォルダ + `+page.svelte` などの名前 | `app.routes.ts` に表を書く | [03](03-react-meta-frameworks.md#ルーティングの定義の仕方)・[04](04-other-meta-frameworks.md#ルーティングの定義の仕方) |
| ネストしたレイアウト | フォルダの `layout.tsx` + `children` | 親のファイルと同じ名前のフォルダ + `<Outlet />` | `route(path, file, [子])` + `<Outlet />` | `[id].vue` + `[id]/` + `<NuxtPage />` | `[id].tsx` + `[id]/` + `props.children` | `+layout.svelte` + `{@render children()}` | `children` + `<router-outlet />` | [06](06-routing-and-layout.md#違いと理由) |
| URL に出ない枠（ログイン後） | ルートグループ `(authed)/layout.tsx` | pathless の `_authed.tsx` | `layout("routes/authed.tsx", [...])` | `layouts/default.vue`（URL の木とは別の仕組み） | ルートグループ `(authed).tsx` | ルートの `+layout.svelte`（`(group)` も使える） | `path: ''` の親ルート | [06](06-routing-and-layout.md#違いと理由) |
| ログインが要るページを守る | `proxy.ts`（Cookie があるかだけ）+ データを取るところで API の 401 | `_authed` の `beforeLoad` + サーバー関数で API の 401 | レイアウトの `middleware` | ルートミドルウェア（`definePageMeta({ middleware: 'auth' })`） | `query` の中で `redirect` を投げる（`getUser`） | `hooks.server.ts` の `handle` で get-session → 各 `+page.server.ts`（とプロジェクトの `+layout.server.ts`）の `load` で `requireUser` | 関数ガード（`canActivate: [authGuard]`） | [05](05-login.md#違いと理由) |
| ログインへ飛ばす | proxy が `NextResponse.redirect`（307） | `throw redirect({ to: '/login', search })` | `throw redirect(...)` | `return navigateTo(...)` | `throw redirect(...)` | `redirect(303, ...)` | `UrlTree` を返す | [05](05-login.md#違いと理由) |
| パラメータの型 | `string`（`PageProps` で型は付く） | `params.parse` で `number` にする | `string`（`react-router typegen` で型は付く） | `string`、`validate` で弾く | `string`、`matchFilters` で弾く | matcher（`src/params.ts`）で `number` にする | `string` → `input()` の `transform: numberAttribute` | [06](06-routing-and-layout.md#違いと理由) |
| リンク | `` <Link href={`/projects/${id}`}> `` | `<Link to="/projects/$projectId" params={{ projectId }}>`（型で確かめる） | `` <Link to={`/projects/${id}`}> `` | `` <NuxtLink :to="`/projects/${id}`"> `` | `` <A href={`/projects/${id}`}> `` | `href={resolve('/projects/[projectId=id]', { projectId })}`（型で確かめる） | `[routerLink]="['/projects', id]"` | [06](06-routing-and-layout.md#パラメータの型-paramsparse-で-url-の時点で数にする)・[06 SvelteKit](06-routing-and-layout.md#パラメータ-matcher-が数に変えload-の-params-が-number-になる) |
| ローディング | `loading.tsx`（`<Suspense>`）。押した瞬間に fallback | `pendingComponent`（`pendingMs` の 1 秒を超えたら） | `useNavigation()` を見て自分で出す | 前の画面のまま + `<NuxtLoadingIndicator>`。`lazy` なら `status` | `useIsRouting()` を見て自分で出す | `navigating`（`$app/state`）を見て自分で出す | 部品の `isLoading()` | [06](06-routing-and-layout.md#違いと理由) |
| エラー | `error.tsx`（Client Component） | `errorComponent` | `ErrorBoundary` | 値（`error`）を見て出す。投げれば `error.vue` | `<ErrorBoundary>` | `+error.svelte` | 値（`error()`）を見て出す | [06](06-routing-and-layout.md#違いと理由) |
| 404 | `notFound()` → `not-found.tsx` | `notFound()` → `notFoundComponent` | `data(…, { status: 404 })` → `ErrorBoundary` | `createError({ status: 404, fatal: true })` → `error.vue` | `null` を返して `<HttpStatusCode code={404} />` | `error(404)` → `+error.svelte` | 部品が出し分け + `RESPONSE_INIT` | [06](06-routing-and-layout.md#違いと理由) |

## データ取得

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular | 章 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| サーバーでだけ動くコードの印 | 既定がサーバー（Server Components）。ブラウザで動かすものに `'use client'` | `createServerFn` | ルートの `loader`・`action`、`*.server.ts` | `server/` ディレクトリ（Nitro のサーバールート） | 関数の先頭の `"use server"` | `+page.server.ts`・`src/lib/server/` | なし（DI の設定を `app.config.server.ts` で分ける） | [03](03-react-meta-frameworks.md#サーバーで動く部分とブラウザで動く部分の境目)・[04](04-other-meta-frameworks.md#ルーティングとサーバーの境目) |
| ページのデータを取る | `async` な Server Component の中で `await` | ルートの `loader` → サーバー関数（RPC） | ルートの `loader`（サーバー。遷移では `.data` で呼ばれる） | ページの `useFetch` → 自分のサーバールート → API | `preload` と `createAsync` → `query`（`"use server"`、RPC） | `+page.server.ts` の `load`（遷移では `__data.json`） | 部品の `httpResource` → API を直接 | [07](07-data-fetching.md#違いと理由) |
| Cookie を API に渡す | `headers()`（`next/headers`） | `getRequestHeader('cookie')` | `request.headers.get("cookie")` | サーバールートで `getRequestHeader(event, 'cookie')`（ページの `useFetch` は自動で転送） | `getRequestEvent().request` | `load` で `event.request` の `cookie` を付ける（`apiClient(API_URL, request)`）。`handle` はユーザーを `locals` に入れる | インターセプターで `inject(REQUEST)`（ブラウザでは `withCredentials`） | [05](05-login.md#違いと理由) |
| URL の検索パラメータを読む | ページの `searchParams`（Promise） | `validateSearch`（型付き） | `new URL(request.url).searchParams` | `useRoute().query` | `useSearchParams()`・`preload` の `location.query` | `load` の `url.searchParams` | `input()`（`withComponentInputBinding`） | [07](07-data-fetching.md#違いと理由) |
| 検索パラメータを変える | `router.replace`（Client Component） | `navigate({ search })` | `<Form method="get">` + `useSubmit` | `router.replace`（`navigateTo` はミドルウェアの最中だと遷移しない） | `setSearchParams`（今の値に混ぜる） | `goto(resolve(...), { replace, reset: false })` | `router.navigate([], { queryParams, replaceUrl })` | [07](07-data-fetching.md#違いと理由) |
| 取り直す条件 | URL が変わったらページをサーバーで描き直す | `loaderDeps` が返したものが変わったら | 既定は遷移のたびに全部の loader。`shouldRevalidate` で外す | `useFetch` の `query` の getter が変わったら | `query` の引数が変わったら | `load` の中で読んだキーが変わったら（自動） | `httpResource` の中で読んだシグナルが変わったら | [07](07-data-fetching.md#違いと理由) |
| 前のリクエストの取り消し | ルーターが取り消す | `abortController`（実験では取り消しは見えなかった） | ルーターが取り消す。`request.signal` を API に渡す | `dedupe: 'cancel'`（見えたのはミドルウェアの段階での打ち切り） | しない（古い結果は捨てる） | しない（古い結果は捨てる） | `httpResource` が取り消す | [07](07-data-fetching.md#違いと理由) |
| ブラウザのキャッシュ | Client Cache（戻る・進むで使い回す） | ルーターのキャッシュ（stale-while-revalidate） | なし | なし（取り直す間は前の `data` を出す） | `query` のキャッシュ（5 秒と戻る・進む） | なし | なし（前の値は `linkedSignal` で自分で残す） | [07](07-data-fetching.md#キャッシュはどこにあるのか) |
| SSR のデータをブラウザに渡す | RSC Payload（描いた要素の木） | `$_TSR`（seroval） | turbo-stream | `__NUXT_DATA__`（devalue） | `_$HY.r`（seroval） | `kit.start` の `data`（devalue） | `ng-state`（`HttpClient` の転送キャッシュ） | [10](10-rendering.md#観察-1-サーバーが返す-html) |
| 遅い部分を後から流す | 別の `<Suspense>` で包む | loader から `await` しない Promise（このアプリでは使っていない） | loader から `await` しない Promise + `<Await>`（このアプリでは使っていない） | しない（`useFetch` は SSR では待つ） | `deferStream` を付けない `createAsync` | `load` から `await` しない Promise を返す | しない（`@defer` でサーバーでは描かない） | [10](10-rendering.md#観察-3-api-が遅いときストリーミング) |

## フォームと書き込み

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular | 章 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| フォーム | `<form action={formAction}>` + `useActionState` | `onSubmit` で止めて `useMutation`（`useServerFn`） | `<Form method="post">`・`<fetcher.Form>` | `@submit.prevent` で `$fetch`、値は `v-model` | `<form action={createTask} method="post">` | `<form method="POST" use:enhance>` | Signal Forms（`[formRoot]`・`[formField]`） | [05](05-login.md#違いと理由)・[08](08-forms-and-mutations.md#違いと理由) |
| 送り先 | Server Action（`"use server"` の関数） | サーバー関数（`createServerFn`、POST の RPC） | ルートの `action` | 自分のサーバールート（`*.post.ts`・`*.patch.ts`） | `action` で包んだサーバー関数（`/_server?id=…`） | `+page.server.ts` の `actions`（名前付きは `?/status`） | API そのもの（ブラウザの `HttpClient`） | [08](08-forms-and-mutations.md#違いと理由) |
| 送信中の状態 | `useActionState` の `pending` | `useMutation` の `isPending` | `useNavigation()`・`fetcher.state` | 自分の `ref` | `useSubmission`・`useSubmissions` の `pending` | `use:enhance` のコールバックで自分の `$state` | `submitting()`（ステータスは自分の `signal`） | [08](08-forms-and-mutations.md#違いと理由) |
| 422 を入力欄の横に出す | `useActionState` の state | `mutation.data`（値で返す） | `actionData`・`fetcher.data` | `$fetch` の例外の `data` | `submission.result` | `fail(422, …)` → ページの `form` | `submission.action` が返すエラー → 各欄の `errors()` | [08](08-forms-and-mutations.md#422-をフォームに出す) |
| 楽観的更新 | `useOptimistic` | `mutation.variables` | `fetcher.formData` | 送った値を `ref` に持つ | `submission.input` | 送る前に `$state` に入れ、`await update()` の後に消す | 送った値を `signal` に持ち、`computed` で優先 | [08](08-forms-and-mutations.md#違いと理由) |
| 書いた後に読み直す | `revalidatePath(…, "layout")` | `router.clearCache()` + `router.invalidate({ sync: true })` | 何もしない（action の後に loader が自動で動く） | `refreshNuxtData(key)`（同じ key の画面の間・今の画面） | 何もしない（全部の `query` を読み直す。single flight） | 何もしない（`use:enhance` が `refreshAll`） | 応答で `set()`・`update()`（画面を移れば部品ごと取り直す） | [08](08-forms-and-mutations.md#違いと理由) |
| 成功の後に移る | Server Action の中で `redirect` | `onSuccess` で `router.navigate` | action が `redirect` を返す | `navigateTo` | action が `redirect` を投げる | action が `redirect(303, …)` を投げる | `submission.action` の中で `router.navigate` | [08](08-forms-and-mutations.md#違いと理由) |
| 二重送信を止める | `pending` でボタンを押せなくする | `useRef` の旗（`isPending` だけでは止まらなかった） | `useNavigation()`・`fetcher.state` でボタンを押せなくする | `ref` の旗 | `disabled={submission.pending}` | コールバックの頭で `cancel()` | `submit()` が送信中は `action` を呼ばない | [08](08-forms-and-mutations.md#確かめた数字) |
| JS なし | 作成・編集は送れる（画面は見えない） | 動かない | 全部動く | 動かない | 全部動く（コメントのフォームは API が遅いと出ない） | 全部送れる（コメントの一覧は見えない） | 動かない | [08](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント) |

## 状態（リアクティビティ）

React の 3 つは同じ React のコンポーネントを置いたので、1 列にまとめた（リアクティビティはメタフレームワークに関係しない）。

| | React（Next.js・TanStack Start・React Router） | Vue（Nuxt） | Solid（SolidStart） | Svelte 5（SvelteKit） | Angular | 章 |
| --- | --- | --- | --- | --- | --- | --- |
| 状態 | `useState` | `ref`（中は Proxy） | `createSignal`・`createStore` | `$state`（深い Proxy） | `signal` | [09](09-reactivity.md#各フレームワークではこう) |
| 更新 | 置き換える（`setTasks((ts) => …)`） | 書き換える（`task.done = !task.done`） | `setTasks(条件, "done", 関数)` | 書き換える（`task.done = !task.done`） | 置き換える（`set`・`update`） | [09](09-reactivity.md#違いと理由) |
| 派生した値 | `useMemo`（付けなければ描画のたびに計算） | `computed` | `createMemo` | `$derived` | `computed` | [09](09-reactivity.md#違いと理由) |
| 副作用 | `useEffect`（依存の配列を書く） | `watchPostEffect`（このアプリ。`watchEffect` は SSR でサーバーでも動く） | `createEffect` | `$effect` | `effect` | [09](09-reactivity.md#違いと理由) |
| 何が変わったかを知る | 知らない。関数を呼び直して仮想 DOM を比べる | Proxy の get / set | シグナル | シグナル（effect の置き場所はコンパイラが決める） | signal（zoneless の通知） | [09](09-reactivity.md#4-つの方式) |
| もう一度動く単位 | コンポーネント（子も） | コンポーネントの描画関数 | DOM の 1 か所ごとの effect | DOM の 1 か所ごとの effect | コンポーネントのテンプレート | [09](09-reactivity.md#違いと理由) |
| 無駄を減らす | `memo`・`useMemo`・`useCallback` を揃えて手で（React Compiler は入れていない） | 自動 | 自動 | 自動 | 自動（OnPush が既定） | [09](09-reactivity.md#reactnextjstanstack-startreact-router) |
| 追跡の落とし穴 | 書き換えると変わったことに気づかない（参照で比べる） | `reactive` を分割代入すると切れる | props を分割代入すると切れる | `$state` を関数の外に取り出すと切れる | 配列を書き換えると気づかない（`===` で比べる） | [09](09-reactivity.md#なぜ-react-だけが違うのか) |

## スタイル

本体の画面はどれも Tailwind CSS。下は実験のページ `/lab/styling` で、各フレームワークの標準のやり方で書いたもの。

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular | 章 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 部品の CSS | CSS Modules（`*.module.css`） | CSS Modules | CSS Modules | `<style scoped>` | CSS Modules | `<style>`（既定でスコープ） | `styles`・`styleUrl`（既定は Emulated） | [14](14-styling.md#各フレームワークではこう) |
| スコープの作り方 | クラス名を変える（`sZ12Ta_title`） | クラス名を変える（`_title_zdf3d_12`） | 同じ | 属性を足す（`.title[data-v-…]`） | クラス名を変える | クラスを足す（`.title.svelte-…`） | 属性を足す（`[_ngcontent-…]`）。`ShadowDom`・`None` も選べる | [14](14-styling.md#スコープの-4-つの作り方) |
| 状態でクラスを切り替える | `className={… styles.selected}` | 同じ | 同じ | `:class="{ selected }"` | `classList={{ [styles.selected]: … }}` | `class={['card', { selected }]}`（古くは `class:`） | `[class.selected]` | [14](14-styling.md#状態でクラスとスタイルを切り替える) |
| 値をスタイルに当てる | `style={{ borderColor }}` | 同じ | 同じ | CSS の中で `v-bind(…)`（CSS 変数になる） | `style={{ "border-color": … }}` | `style:border-color={…}` | `[style.border-color]` | [14](14-styling.md#状態でクラスとスタイルを切り替える) |
| 子の要素に届かせる | `:global(.meta)` | 同じ | 同じ | `:deep(.meta)` | `:global(.meta)` | `:global(.meta)` | CSS のカスタムプロパティ（`::ng-deep` は非推奨） | [14](14-styling.md#各フレームワークではこう) |
| グローバルの CSS | `app/` のどこからでも import（ルートを移っても外れない） | ルートの `head` に `?url`、または部品から import | ルートの `links` に `?url`、または import | スコープなしの `<style>`、`nuxt.config` の `css` | import | `:global(…)` | `src/styles.css` | [14](14-styling.md#各フレームワークではこう) |
| グローバルと同じ要素で勝つのは | 読まれた順（このアプリは部品） | 読まれた順（このアプリはグローバル） | 読まれた順（このアプリはグローバル） | 部品（詳細度） | 読まれた順（このアプリは部品） | 部品（詳細度） | 部品（詳細度） | [14](14-styling.md#同じ要素にグローバルとコンポーネントが当たったら) |
| SSR での届き方 | ルートごとの `<link>` | ルートごとの `<link>` | ルートごとの `<link>` | `<style>` で埋め込む | ルートごとの `<link>` | ページごとの `<link>` | `<style>` で埋め込む（ShadowDom の CSS は届かない） | [14](14-styling.md#ssr-で-css-がどう届くか) |

## テストとチェック

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular | 章 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| テストの道具（`pnpm test`） | `vitest run`（jsdom + Testing Library） | `vitest run`（jsdom + Testing Library） | `vitest run`（jsdom + Testing Library） | `vitest run`（`@nuxt/test-utils`、happy-dom） | `vitest run`（jsdom + `@solidjs/testing-library`） | `vitest run`（jsdom + `@testing-library/svelte`） | `ng test --watch=false`（Vitest、jsdom + `@testing-library/angular`） | [11](11-testing.md#違いと理由) |
| サーバー側のコードを呼ぶ | 呼べるが `next/*` を `vi.mock` | `createServerFn` を `vi.mock` で「ただの関数」に | そのまま（`Request` → `Response`） | サーバールートは単体でテストしない | 中身を `"use server"` の外に分け、`getRequestEvent` を `vi.mock` | そのまま（イベント → 値） | —（書き込みはブラウザから API を直接） | [11](11-testing.md#違いと理由) |
| API の差し替え | `vi.stubGlobal('fetch')` | `vi.stubGlobal('fetch')` | `vi.stubGlobal('fetch')` | `registerEndpoint` | `vi.stubGlobal('fetch')` | `vi.stubGlobal('fetch')` | `HttpTestingController`（DI） | [11](11-testing.md#違いと理由) |
| ページ全体を描く | 描けない（`async` の Server Component） | `createRouter` + `createMemoryHistory` で包む | `createRoutesStub` | `renderSuspended` | `MemoryRouter` で包む | `+page.svelte` に `data` を渡す | `RouterTestingHarness` | [11](11-testing.md#違いと理由) |
| E2E で初めて通るもの | Server/Client の境目、Server Action の往復、`useOptimistic` の確定 | サーバー関数の RPC、`router.invalidate` | action の後の再検証 | サーバールート → API | `"use server"` の RPC、single flight | `use:enhance` と再検証 | SSR からハイドレーションへの受け渡し | [11](11-testing.md#違いと理由) |
| 型の確認（`pnpm typecheck`） | `next typegen && tsc --noEmit` | `tsc --noEmit` | `react-router typegen && tsc` | `nuxt typecheck`（`vue-tsc`） | `tsc` | `svelte-kit sync && svelte-check` | `ngc -p tsconfig.app.json --noEmit`（`.spec` も） | [03](03-react-meta-frameworks.md#モノレポに乗せるために変えたこと)・[04](04-other-meta-frameworks.md#モノレポに乗せるために変えたこと) |
| lint（`pnpm lint`） | `eslint`（`eslint-config-next`） | `eslint`（`@tanstack/eslint-config`） | `eslint .`（typescript-eslint + `eslint-plugin-react-hooks`） | `eslint .`（`@nuxt/eslint`） | `eslint .`（typescript-eslint） | `prettier --check . && eslint .` | `ng lint && prettier --check .`（`angular-eslint`） | [11](11-testing.md#lint-が見ているもの) |

E2E（`pnpm e2e`）は 8 つのアプリに同じシナリオを流す。アプリごとの差は [e2e/apps.ts](../e2e/apps.ts) の設定だけ（[11 章](11-testing.md#e2e-の作り)）。

## ビルドとデプロイ

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular | 章 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ビルドのコマンド（`pnpm build`） | `next build` | `vite build` | `react-router build` | `nuxt build` | `vite build` | `vite build` | `ng build` | [13](13-build-and-performance.md#ビルドツール) |
| バンドラ | Turbopack（Rust） | Vite 8 → Rolldown（Rust） | Vite 8 → Rolldown | Vite 8 → Rolldown、Nitro 2 のサーバーは Rollup | Vite 8 → Rolldown（Nitro 3 も Vite の environment） | Vite 8 → Rolldown | esbuild（Go）→ Rolldown でチャンクを組み直す | [13](13-build-and-performance.md#ビルドツール) |
| 設定ファイル | `next.config.ts` | `vite.config.ts` | `vite.config.ts`・`react-router.config.ts` | `nuxt.config.ts` | `vite.config.ts` | `vite.config.ts`（`sveltekit({ adapter })`） | `angular.json` | [03](03-react-meta-frameworks.md#ディレクトリ構成)・[04](04-other-meta-frameworks.md#ディレクトリ構成) |
| ビルドの中で型を確かめるか | 確かめる（TypeScript） | 確かめない | 確かめない | 確かめない | 確かめない | 確かめない | 確かめる（テンプレートまで） | [13](13-build-and-performance.md#ビルドの時間-何回何をビルドするか) |
| ビルドのキャッシュ | `.next/cache`（Turbopack） | なし | なし | なし | なし | なし | `.angular/cache` | [13](13-build-and-performance.md#ビルドの時間) |
| 出力 | `.next/` | `dist/` | `build/` | `.output/` | `.output/` | `.svelte-kit/output/`（アダプターに渡す前の形） | `dist/angular/` | [12](12-deploy-targets.md#8-つのビルドの出力) |
| 本番の起動（E2E で使うもの） | `next start` | `vite preview`（本番の運用向けではない） | `react-router-serve ./build/server/index.js` | `node .output/server/index.mjs` | `node .output/server/index.mjs` | `vite preview`（本番の運用向けではない） | `node dist/angular/server/server.mjs`（`NG_ALLOWED_HOSTS` が要る） | [12](12-deploy-targets.md#8-つのビルドの出力) |
| デプロイ先を変える | Adapter API（`adapterPath`）、`output: 'standalone'` | Vite のプラグイン（`nitro()`・Cloudflare・Netlify） | アダプターのパッケージ、`presets` | `NITRO_PRESET` | `NITRO_PRESET` | `adapter`（今は `adapter-auto`） | `outputMode`、`server.ts` を書き換える | [12](12-deploy-targets.md#違いと理由) |
| ページを CSR にする単位 | 部品（`next/dynamic` の `ssr: false`） | ルート（`ssr`、木の途中から） | アプリ（`ssr: false`）。ルートは `clientLoader` + `HydrateFallback` | URL（`routeRules`） | アプリ（`ssr`）。部品は `clientOnly` | ルートのファイル（`export const ssr`） | ルート（`renderMode`） | [10](10-rendering.md#違いと理由) |
| API の URL（環境変数） | `API_URL` | `API_URL` | `API_URL` | `NUXT_API_URL`（`runtimeConfig.apiUrl`） | `API_URL` | `API_URL`（`src/env.ts`） | `API_URL`（サーバーで読んでブラウザへ渡す） | [03](03-react-meta-frameworks.md#api-の-url)・[04](04-other-meta-frameworks.md#まとめ) |
