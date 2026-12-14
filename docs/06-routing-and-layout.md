# 06. 画面の構成: ルーティング・レイアウト・ローディング・エラー

このファイルには Nuxt・SolidStart・SvelteKit・Angular の 4 つの節と、7 つを並べた比較の表がある。React の 3 アプリ（Next.js・TanStack Start・React Router）の節は [#8](https://github.com/o-okn/frontend-catchup/issues/8) で書く（比較の表の React の 3 列は、各公式ドキュメントが勧める一般的な形で埋めてある）。ルーティングの定義の仕方の基本（ファイルか表か）は [04 章](04-other-meta-frameworks.md#ルーティングの定義の仕方)、ログイン必須のページの守り方は [05 章](05-login.md)。

## やりたいこと

3 つの画面を作り、URL で行き来できるようにする。

| URL | 画面 | 使う API |
| --- | --- | --- |
| `/` | プロジェクトの一覧 | `GET /api/projects` |
| `/projects/:projectId` | プロジェクトの詳細（タスクの一覧） | `GET /api/projects/:projectId`・`GET /api/projects/:projectId/tasks` |
| `/projects/:projectId/tasks/:taskId` | タスクの詳細とコメント | `GET /api/tasks/:taskId`・`GET /api/tasks/:taskId/comments` |

この章で見比べるのは、次の 4 つ。

1. **ネストしたレイアウト**: プロジェクトの名前・説明・メンバー（ヘッダー）は、タスクの一覧と詳細で共通。一覧 ↔ 詳細を行き来しても、ヘッダーは描き直さず、API も呼び直さない。その外側には、ログイン後の全画面で共通の枠（アプリ名・ユーザー名・ログアウト）がある
2. **ローディング表示**: API が遅いとき、遷移の間に何を出すか
3. **エラー表示と 404**: API が落ちたとき（503）、ないもの（404）・メンバーでないもの（403）を開いたとき、URL がどのルートにも合わないとき
4. **ルートのパラメータの型**: URL の `:projectId` は文字列。どこで数に変え、どこまで型が付くか

画面の木はこうなる（4 つとも同じ形）。

```
ルート
└── ログイン後の枠（アプリ名・ユーザー名・ログアウト）   ← ログイン必須
    ├── /                         プロジェクトの一覧
    └── /projects/:projectId      プロジェクトのヘッダー + 子の差し込み口
        ├── （index）             タスクの一覧
        └── tasks/:taskId         タスクの詳細とコメント
```

4 つで揃えた決まり:

- **403（メンバーでない）は 404 と同じ「見つかりません」**。プロジェクトがあることを、メンバーでない人に知らせないため
- **URL の ID は正の整数だけ**。数でなければ API を呼ばずに 404
- **別のプロジェクトのタスク**（`/projects/2/tasks/1` など）は 404。API のタスクの詳細はプロジェクトを見ないので、`task.projectId` と URL を比べる
- **タスクの一覧は API の既定の 1 ページ目（20 件）だけ**。20 件を超えたら「先頭の N 件を表示しています」。絞り込みとページ送りは [#11](https://github.com/o-okn/frontend-catchup/issues/11)
- **タスクの詳細にはコメントの一覧（読むだけ）も出す**。「本文と別に、後から出す」の比較に使う。投稿は [#13](https://github.com/o-okn/frontend-catchup/issues/13)

API の遅延と失敗は、API を立てるときのスイッチで再現できる（[README](../README.md)）。

```sh
API_DELAY_MS=1500 pnpm --filter api dev       # 全部の /api/* を 1.5 秒遅らせる
API_FAILURE_RATE=0.3 pnpm --filter api dev    # 30% の確率で 503 を返す
```

403 は、`ren@example.com` でログインしてプロジェクト 2（`/projects/2`）を開くと出せる。

## 素の TS ならこう

SPA で書くなら、ルーターは History API の上に自分で作る（`apps/vanilla` の `src/lib/router.ts`、[#3](https://github.com/o-okn/frontend-catchup/issues/3)）。

```ts
// URL のパターンと pathname を比べ、合えばパラメータを返す
matchPath('/projects/:projectId', '/projects/1') // → { projectId: '1' }（文字列）
```

そのうえで、この章の 4 つを全部自分で書くことになる。

- **ネストしたレイアウト**: 「ルートが合った → そのページの関数を呼ぶ」だけだと、毎回全部描き直す。ヘッダーを残すには、「前の URL と今の URL で、どこまで同じルートか」を比べて、変わったところから下だけを描き直す仕組みが要る。ヘッダーのデータを取り直さない判断も自分でする
- **ローディング**: `fetch` の前に「読み込み中…」を出し、終わったら差し替える。遷移が重なったら前の `fetch` を `AbortController` で取り消さないと、古い応答が後から来て画面を上書きする
- **エラー**: `res.status` を見て 404 ならこの画面、503 ならこの画面と分ける。「ヘッダーは残して中身だけエラー」にするなら、どこまでを差し替えるかも自分で決める
- **パラメータ**: `params.projectId` は `string`。`Number()` して `NaN` を弾くのも、リンクを組み立てるときに書き間違えないのも、自分の注意だけが頼り

フレームワークのルーターは、これを「**ルートの木**」として持っている。URL が変わると、木の上から順に「同じルートのまま」か「変わった」かを比べ、変わったところから下だけデータを取り直して描き直す。違いは、(1) 木をどこに書くか、(2) **データを取るのがルーター（遷移の前）か、コンポーネント（描いた後）か**、(3) 失敗をどこで受けるか。特に (2) が、ローディングの見え方とエラーの受け方をほとんど決めている。

## Nuxt

### ルートの木: `app/pages/` のファイル

```
app/
├── app.vue                         <NuxtLayout><NuxtPage /></NuxtLayout>
├── layouts/default.vue             ログイン後の枠（ヘッダー）。<slot /> にページが入る
├── error.vue                       画面全体のエラー（404 も）
└── pages/
    ├── index.vue                   /
    ├── login.vue                   /login（definePageMeta({ layout: false })）
    └── projects/
        ├── [projectId].vue         /projects/:projectId のヘッダー + <NuxtPage />
        └── [projectId]/
            ├── index.vue           タスクの一覧
            └── tasks/[taskId]/index.vue  タスクの詳細（08 章で tasks/[taskId].vue から移した）
```

Nuxt には「**レイアウト**」と「**ネストしたページ**」の 2 つの仕組みがある。

- **レイアウト**（`app/layouts/`）は、ページの外側の枠を名前で選ぶもの。`default.vue` が全ページに付き、ページの `definePageMeta({ layout: false })` で外せる（ログイン画面）。URL の木とは関係ない
- **ネストしたページ**は、`[projectId].vue` と同じ名前のフォルダ `[projectId]/` を置くと、フォルダの中のページが親の `<NuxtPage />` に入る。URL の木そのもの

```vue
<!-- apps/nuxt/app/pages/projects/[projectId].vue（抜粋） -->
<script setup lang="ts">
definePageMeta({
  middleware: 'auth',  // 子のページにも効く
  validate: (route) => parseId(route.params.projectId) !== null,
})
const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId))
const { data: project, error, refresh } = await useFetch(() => `/api/projects/${projectId.value}`)
if (isNotFound(error.value)) {
  throw createError({ status: 404, statusText: 'プロジェクトが見つかりません', fatal: true })
}
</script>

<template>
  <header>{{ project.name }} …</header>
  <NuxtPage />
</template>
```

- ページのコンポーネントは `<NuxtPage>` が **key** を付けて描く。key は既定で「そのページのルートのパスに、今のパラメータを埋めたもの」（親は `/projects/1`）なので、子が一覧 ↔ 詳細と変わっても親の key は変わらず、作り直されない。`useFetch` も呼び直さない
- ルートミドルウェアは、合ったルートの全部（親子）の `definePageMeta` から集められる。親に `middleware: 'auth'` を書けば子にも効く

### パラメータ: 文字列。`validate` で弾く

`route.params.projectId` は `string`（Nuxt の既定では型は `string | string[]`）。`definePageMeta` の `validate` が `false` を返すと 404 になる（中身は Nuxt の組み込みのミドルウェアで、`createError({ status: 404 })` を返している）。注意: `definePageMeta` の中身（meta）は、vue-router が親から順に上書きでまとめるので、**子のページに `validate` を書くと親の `validate` は効かなくなる**。タスクの詳細の `validate` では、親の `projectId` も一緒に確かめている（レビューで指摘されて直した）。数に変えるのはページの中（[utils/parse-id.ts](../apps/nuxt/app/utils/parse-id.ts)）。リンクは文字列で組み立てる。

### データとローディング: `await useFetch` が遷移を止める

- ページの `<script setup>` で `await useFetch(...)` すると、**画面の中の遷移は、データがそろうまで前の画面のまま**になる（Vue の `<Suspense>`。`<NuxtPage>` の中にある）。その間は、[app.vue](../apps/nuxt/app/app.vue) の `<NuxtLoadingIndicator>`（画面の上の細いバー）だけが進む
- `useFetch(..., { lazy: true })` は遷移を止めない。代わりにページの中で `status === 'pending'` を見て「読み込み中…」を出す。タスクの詳細のコメントはこれにした
- **待ち方が直列になる**。親のページ（ヘッダー）の `await` が終わるまで、子のページのコンポーネントは作られないので、子の `useFetch` はその後に始まる。`lazy` の `useFetch` も、ブラウザでは「コンポーネントを描く直前（`onBeforeMount`）」に取り始めるので、本文の後になる
- サーバーでの最初の表示では、`lazy` でも待つので、HTML に全部入る。ブラウザはもう一度呼ばない（payload で渡る）

### エラーと 404: `useFetch` は投げない。投げるかどうかをページが決める

- `useFetch` の失敗は**値**（`error`）で返る。例外にはならない。だから「ヘッダーは残してその場にエラーと『もう一度』（`refresh()`）を出す」は、ページの `v-if="error"` で書く（503 のとき）
- 404・403 は、ページが `throw createError({ status: 404, fatal: true })` する。`createError` を投げると、**画面全体**が [error.vue](../apps/nuxt/app/error.vue) に替わる（レイアウトの外。ヘッダーも消える）。`fatal: true` がないと、ブラウザでの遷移では投げても error.vue にならない（Nuxt のドキュメントの Error Handling の「非 fatal のエラー」）
- どのページにも合わない URL と、`validate` の `false` も error.vue
- 画面の一部だけを差し替える `<NuxtErrorBoundary>` もあるが、受けるのは**描画中に投げられたもの**だけで、`useFetch` の失敗は受けない（値で返るので）。この章では使っていない
- `createError` の項目は Nuxt 4.7 で `status`・`statusText`（`statusCode`・`statusMessage` は非推奨）。サーバールート（Nitro、h3 v1）の側は `createError({ statusCode })` のまま

### HTTP のステータス

SSR は全部をそろえてから HTML を返すので、error.vue を描いたときは 404（503 なら 503）がそのまま応答のステータスになる。ページの中に出した 503 のエラー（`v-if="error"`）は 200。

## SolidStart

### ルートの木: `src/routes/` のファイル

```
src/
├── app.tsx                               <Router root={...}><FileRoutes /></Router>、いちばん外の <ErrorBoundary>
└── routes/
    ├── (authed).tsx                      ログイン後の枠。props.children に下のページが入る
    ├── (authed)/
    │   ├── index.tsx                     /
    │   └── projects/
    │       ├── [projectId].tsx           ヘッダー + props.children
    │       └── [projectId]/
    │           ├── index.tsx             タスクの一覧
    │           └── tasks/[taskId]/index.tsx  タスクの詳細（08 章で tasks/[taskId].tsx から移した）
    ├── login.tsx
    └── [...404].tsx                      どれにも合わない URL
```

- `[projectId].tsx` と同じ名前のフォルダ `[projectId]/` があると、フォルダの中のルートが `props.children` に入る（Nuxt と同じ形）
- かっこのフォルダ `(authed)` は URL に出ない**ルートグループ**。`(authed).tsx` がその下の全部の枠になる。ログインの確かめ（`getUser`）を #7 の一覧のページからここに移した
- ルートのファイルは `export const route = { preload, matchFilters }` でルーターに設定を渡す

### パラメータ: `matchFilters` で弾く。値は文字列のまま

```ts
// apps/solid/src/routes/(authed)/projects/[projectId].tsx
export const route = {
  matchFilters: { projectId: /^[1-9]\d*$/ },        // 合わなければこのルートに合わない → [...404].tsx
  preload: ({ params }) => { void getProject(Number(params.projectId)); },
} satisfies RouteDefinition<"/projects/:projectId">;
```

`matchFilters` は「合うかどうか」を決めるだけで、値は `string` のまま。数に変えるのは使う側（`Number(props.params.projectId)`）。リンクは `<A href={`/projects/${id}`}>` で文字列。

### データとローディング: `preload` で全部を並べて取り始め、`<Suspense>` で受ける

- 遷移が決まると、ルーターは**合ったルートの全部の `preload` を同時に**呼ぶ。枠の `getUser`、ヘッダーの `getProject`、子の `getTasks` が並んで走る。コンポーネントの `createAsync(() => getProject(id))` は、`query` のキャッシュからその結果を受け取るだけ（Nuxt のような直列にならない）
- `query` は「キー + 引数」で結果を覚える。一覧 ↔ 詳細の遷移で `getProject(1)` は同じキーなので、ヘッダーは取り直さない。`<A>` にマウスを乗せただけでも `preload` が動く
- 遷移は Solid の **transition** の中で進む。すでに画面に出ている `<Suspense>` は fallback に戻らず、**データがそろうまで前の画面を出したまま**で、そろったら一度に切り替える（URL もそのとき変わる）。その間を知らせるために、枠で `useIsRouting()` を見て「読み込み中…」を出し、前の画面を薄くした
- 初めて出る `<Suspense>`（最初の表示、コメント）は fallback を出す。SSR では fallback を先に流し、データが届いたら差し込む（ストリーミング）。`createAsync(..., { deferStream: true })` を付けた値（ユーザー・ヘッダー・タスクの本文）は、届くまで HTML を流し始めない。コメントは付けていないので、本文の後から流れてくる

### エラーと 404: `query` は値（`null`）か例外かを選ぶ

```ts
// apps/solid/src/lib/projects.ts
async function fail(res: ApiResponse): Promise<null> {
  if (res.status === 401) throw new Error("ログインが切れました");     // 戻り先を知っている getUser が redirect する
  if (res.status === 404 || res.status === 403) return null;          // 画面が「見つかりません」を出す
  throw new Error(/* API のメッセージ */);                              // いちばん近い <ErrorBoundary> が受ける
}
```

- `"use server"` の関数が投げた `Error` は、ブラウザ（RPC の呼び出し側）でもう一度投げられ、いちばん近い `<ErrorBoundary>` が受ける。ヘッダー・タスクの一覧・タスク・コメントにそれぞれ境界を置いたので、タスクが落ちてもヘッダーは残る
- 「もう一度」は `revalidate(getTasks.keyFor(id))` で `query` のキャッシュを捨ててから、境界の `reset()` を呼ぶ。**`createAsync` は境界の内側の部品で作る**。ルートのコンポーネント（境界の外）で作ると、`reset()` で中身を描き直しても同じ失敗した値をもう一度読むだけで、何度押しても戻らなかった（ブラウザで確かめた）。内側なら `reset()` で部品ごと作り直され、`createAsync` が取り直す
- 404 は例外にせず `null` を返し、画面が `<NotFound>` を出す。[NotFound.tsx](../apps/solid/src/components/NotFound.tsx) の `<HttpStatusCode code={404} />` が SSR の応答のステータスを 404 にする
- 一番外の [app.tsx](../apps/solid/src/app.tsx) にも `<ErrorBoundary>` を置いた。`getUser`（API の get-session）が落ちたときはここが受ける（これがないと SSR は中身のない 500 になった）

### HTTP のステータス

`<HttpStatusCode>` が効くのは、**HTML を流し始める前に描かれたとき**だけ。ヘッダーとタスクの本文に `deferStream: true` を付けたのは、404 のときに 404 を返すため。コメントのように後から流れてくる部分の中で描いても、ステータスはもう変えられない。

## SvelteKit

### ルートの木: `src/routes/` のフォルダ

```
src/
├── params.ts                                   matcher（id）
├── hooks.server.ts                             すべてのリクエストの前に locals.user を入れる
└── routes/
    ├── +layout.svelte / +layout.server.ts      全体の枠（ヘッダー）。ユーザーを渡すだけ
    ├── +error.svelte                           下の受け皿がないエラー・どれにも合わない URL
    ├── +page.svelte / +page.server.ts          /
    └── projects/[projectId=id]/
        ├── +layout.svelte / +layout.server.ts  ヘッダー。{@render children()} に下が入る
        ├── +error.svelte                       この下のページの load の失敗（ヘッダーの中に出る）
        ├── +page.svelte / +page.server.ts      タスクの一覧
        └── tasks/[taskId=id]/
            └── +page.svelte / +page.server.ts  タスクの詳細
```

- フォルダが URL の木で、フォルダの中の `+` で始まるファイルが役割（画面・データ・枠・エラー）を決める。`+layout.svelte` はそのフォルダより下の全部の枠になる
- `+page.server.ts` の `load` はサーバーだけで動き、ブラウザでの遷移では `__data.json` を 1 回取ってくる。`+page.ts`（ユニバーサルな `load`）はブラウザでの遷移ではブラウザで動くもので、この章では使っていない（API の URL と Cookie の転送をサーバーに閉じたいため。[05 章](05-login.md#sveltekit)）

### パラメータ: matcher が数に変え、`load` の `params` が `number` になる

```ts
// apps/svelte/src/params.ts（SvelteKit 3。2 までは src/params/ に 1 つずつファイルを置いていた）
export const params = defineParams({
  id: (param: string) => (/^[1-9]\d*$/.test(param) ? Number(param) : undefined),
});
```

フォルダ名を `[projectId=id]` にすると、matcher が `undefined` を返す URL はこのルートに合わず 404 になり、合ったときは**返した値が `params` に入る**。生成される `./$types` の型も `projectId: number` になるので、`task.projectId !== event.params.projectId` がそのまま書ける。リンクは `resolve('/projects/[projectId=id]', { projectId: project.id })`（`$app/paths`）で、ルートの ID とパラメータの名前・型が型で確かめられる（create コマンドが入れた ESLint の `svelte/no-navigation-without-resolve` が、文字列の `href` を指摘する）。

### データとローディング: `load` は並んで動き、`navigating` で知らせる

- レイアウトの `load` と、ページの `load` は**並んで動く**（`await parent()` を呼ばない限り）。ヘッダーとタスクの一覧の API は同時に呼ばれる
- `load` は「使ったもの」を覚えていて、それが変わったときだけ動き直す。ヘッダーの `load` が使うのは `params.projectId` だけなので、一覧 ↔ 詳細の遷移では動かない（`__data.json?x-sveltekit-invalidated=001` のように、動き直す `load` だけを頼む）
- **遷移は `load` がそろうまで前の画面のまま**。[+layout.svelte](../apps/svelte/src/routes/+layout.svelte) で `navigating.to`（`$app/state`）を見て「読み込み中…」を出し、前の画面を薄くした
- コメントは `load` から **`await` せずに `Promise` のまま返す**。SvelteKit は本文で HTML（や `__data.json`）を返し始め、`Promise` が決まったら流し込む。画面は `{#await data.comments}` で受ける
- その前に [hooks.server.ts](../apps/svelte/src/hooks.server.ts) の `handle` が get-session を呼ぶので、1 回の遷移は「get-session → `load`」の直列になる

### エラーと 404: `error()` を投げ、いちばん近い `+error.svelte`

- `load` で `error(404, 'プロジェクトが見つかりません')` を投げると、**そのページより上で、いちばん近い `+error.svelte`** が描かれる。`projects/[projectId=id]/+error.svelte` は同じフォルダの `+layout.svelte` の中に描かれるので、タスクの 404 や 503 はヘッダーを残す
- ただし**レイアウト自身の `load` の失敗は、隣の `+error.svelte` ではなく一つ上**（`routes/+error.svelte`）が受ける。ヘッダーが描けないので、ヘッダーの中には出せない
- 「もう一度」は `refreshAll()`（`$app/navigation`。SvelteKit 3 で `invalidateAll` から替わった）。今のページの `load` を全部動かし直す。コメントの `{:catch}` の「もう一度」も同じで、`load` が新しい `Promise` を返し直す
- ストリーミングした `Promise` の失敗は `{:catch}` が受ける。応答を流し始めた後なので、ページを `+error.svelte` に替えたり `redirect()` したりはできない。失敗はサーバーで `{ message }` の形（`Error` ではない）にされて届く。普通の `Error` で失敗させると「想定外のエラー」として `message` が "Internal Error" に隠されたので、`Promise` の中で `error(503, メッセージ)` を投げる（`Promise` の失敗になる）ようにした
- get-session が落ちたとき、`handle` で投げると `+error.svelte` ではなく素の `src/error.html`（"Internal Error"）になった。そこで `handle` は `locals.sessionError` に印を付けるだけにし、`requireUser` が `error(503)` を投げるようにした

### HTTP のステータス

`error()` のステータスがそのまま応答のステータスになる（404・503）。ストリーミングしたコメントの失敗は 200 のまま。

## Angular

### ルートの木: `app.routes.ts` の表

```ts
// apps/angular/src/app/app.routes.ts（抜粋）
export const routes: Routes = [
  { path: 'login', component: Login },
  { path: 'navigation-error', component: NavigationError },   // 失敗の受け皿なので遅延読み込みにしない
  {
    path: '', component: AuthedLayout, canActivate: [authGuard],   // ログイン後の枠。URL には出ない
    children: [
      { path: '', loadComponent: () => import('./projects/projects').then((m) => m.Projects) },
      {
        path: 'projects/:projectId',
        canMatch: [idParam('projectId')],
        loadComponent: () => import('./project/project-layout').then((m) => m.ProjectLayout),
        children: [
          { path: '', loadComponent: () => import('./project/task-list').then((m) => m.TaskList) },
          { path: 'tasks/:taskId', canMatch: [idParam('taskId')], loadComponent: /* TaskDetail */ },
        ],
      },
    ],
  },
  { path: '**', loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound) },
];
```

- ファイルではなく**表**。`children` を持つルートのコンポーネントが `<router-outlet />` を置き、そこに子が入る
- **`loadComponent` は遅延読み込み**。そのルートに初めて来たときに、コンポーネントのコードを別のチャンクとして読む（`ng serve` のログに `Lazy chunk files` として出る）。他の 3 つはファイルのルーティングなので、ルートごとのチャンク分けをフレームワークが勝手にやる。Angular は書いた人が `import()` で選ぶ
- `''` の親（`AuthedLayout`）にガードを付けた。ガードは**枠に入るときに 1 回**動き、子の間の遷移では動かない（親のパラメータが変わらないため。`runGuardsAndResolvers` の既定）

### パラメータ: `canMatch` で弾き、`input()` に入れる

```ts
// apps/angular/src/app/app.config.ts
provideRouter(routes,
  withComponentInputBinding(),                                  // URL のパラメータを同じ名前の input() に
  withRouterConfig({ paramsInheritanceStrategy: 'always' }),    // 子にも親の :projectId を渡す
  withNavigationErrorHandler(/* 下の「エラー」 */),
)

// apps/angular/src/app/project/project-layout.ts
readonly projectId = input.required<number, unknown>({ transform: numberAttribute });
```

- `canMatch`（[id-param.ts](../apps/angular/src/app/id-param.ts)）が `false` を返すとそのルートに合わず、`'**'` の `NotFound` に進む
- パラメータは文字列で来る。`input()` の `transform: numberAttribute` で数にする。ルートの表とコンポーネントの `input()` の名前は、型ではつながっていない（名前を間違えると `undefined` が入る）
- リンクは `[routerLink]="['/projects', projectId(), 'tasks', task.id]"`。配列で渡すので文字列の連結は要らないが、パスの形は型で確かめられない

### データとローディング: コンポーネントが `httpResource` で取る

- **ルーターはデータを待たない**（リゾルバーを使えば待てるが、この章では使っていない）。遷移はコンポーネントのコード（チャンク）がそろえばすぐ終わり、URL も変わる。データは各コンポーネントの `httpResource` が取り、`isLoading()` の間は「読み込み中…」を出す
- `httpResource(() => `${apiUrl}/api/projects/${this.projectId()}`)` は、URL を作る関数の中で読んだ signal（`projectId`）が変わったときだけ取り直す。一覧 ↔ 詳細の遷移では `ProjectLayout` は作り直されず、`projectId` も変わらないので、ヘッダーは取り直さない
- ヘッダーの `@if (project.hasValue())` の**外**に `<router-outlet />` を置いた。中に置くと、ヘッダーがそろうまで子のコンポーネントが作られず、タスクの一覧の API がその後になる（Nuxt と同じ直列。測って確かめた）。外に置けば、ヘッダーとタスクの一覧の API が同時に出る
- **コメントは `@defer (on viewport)`**。`@defer` は**コードの**遅延読み込みで、ブロックが画面に入ったときにコメントの部品のチャンクを読み、それから部品が `httpResource` でコメントを取る。サーバーでは `@placeholder` だけを描く（ドキュメントの既定）。そのため、コメントはいつも本文の後に、ブラウザから取る

### エラーと 404: コンポーネントが `error()` を見て出し分ける

- `httpResource` の失敗は `error()` に入る（`HttpErrorResponse`）。テンプレートの `@if` で、404・403 なら「見つかりません」、それ以外ならエラーと「もう一度」（`reload()`）を出す。境界の仕組みはなく、**どこに出すかはテンプレートの書き方そのもの**
- 「見つかりません」の部品（[not-found-message.ts](../apps/angular/src/app/not-found/not-found-message.ts)）は、サーバーで描かれたとき `inject(RESPONSE_INIT)` の `status` を 404 にする
- ガード（get-session）が投げると、遷移そのものが失敗する。何もしないと画面が空のまま 200 になったので、`withNavigationErrorHandler` で `RedirectCommand` を返し、**アドレスバーを変えずに**（`skipLocationChange`）エラーの画面（`/navigation-error?from=<行き先>`）へ切り替えた。「もう一度」は `from` へ遷移し直す

### HTTP のステータス

`@angular/ssr` は描き終わってから応答を返すので、描いている間に `RESPONSE_INIT` を変えればそのステータスになる（404・ガードの失敗は 503）。コンポーネントの中に出した 503 のエラーは 200。

転送キャッシュは失敗の応答を持たないようで、404 の画面をサーバーで描いた後、ハイドレーションでブラウザがもう一度 API を呼び、コンソールに 404 が出た（画面は変わらない）。同じく get-session も転送キャッシュに入らない（[05 章](05-login.md#angular)）ので、ハイドレーションでガードがもう一度動く。サーバーでは通ったのにブラウザでの get-session が落ちると、200 で届いた画面がブラウザでエラーの画面に替わる（逆に、サーバーで 503 になってもブラウザで通れば中身が出る）。

## API を遅く・不安定にして見たこと

ブラウザ（Playwright の Chromium）で、`API_DELAY_MS=1500` の API を相手に、リンクを押した後の画面を 100ms ごとに記録した。

**プロジェクトの一覧 → プロジェクトのリンク**

| | 押した直後 | 途中 | 中身が出る |
| --- | --- | --- | --- |
| Nuxt | 前の画面のまま（上のバーが進む） | 1.6 秒で URL が変わる（ミドルウェアの get-session の後）。画面は前のまま | 4.6 秒（get-session → ヘッダー → タスクの一覧の直列） |
| SolidStart | 前の画面を薄くして「読み込み中…」 | | 1.7 秒（get-session・ヘッダー・タスクの一覧が並ぶ）。URL もこのとき変わる |
| SvelteKit | 前の画面を薄くして「読み込み中…」 | | 3.1 秒（`handle` の get-session → 2 つの `load` が並ぶ）。URL もこのとき変わる |
| Angular | URL が変わり、「プロジェクトを読み込み中…」「タスクを読み込み中…」 | | 1.6 秒（ヘッダーとタスクの一覧が並ぶ。ガードは動かない） |

**タスクの一覧 → タスクのリンク**

| | 本文が出る | コメントが出る |
| --- | --- | --- |
| Nuxt | 3.1 秒（get-session → 本文）。そこで「コメントを読み込み中…」 | 4.6 秒（`lazy` は本文の後から） |
| SolidStart | 1.6 秒 | 1.6 秒（本文と並んで取り、同時にそろった） |
| SvelteKit | 3.0 秒 | 3.0 秒（`Promise` で流すが、本文と並んで取るので同時） |
| Angular | 1.5 秒（押した直後から「タスクを読み込み中…」） | 3.1 秒（`@defer` で部品を読んでから取る） |

どのアプリも、一覧 ↔ 詳細の遷移でヘッダーの要素は作り直されず（要素に印を付けて確かめた）、ヘッダーの API も呼ばれなかった。

`API_FAILURE_RATE=0.3` で `/projects/1/tasks/1` を開き直すと、次のようになった。

| | ヘッダーの失敗 | タスク・コメントの失敗 | ログインの確かめ（get-session）の失敗 |
| --- | --- | --- | --- |
| Nuxt | ページの中にエラーと「もう一度」 | ヘッダーは残してエラーと「もう一度」 | error.vue（502） |
| SolidStart | ヘッダーの境界にエラーと「もう一度」 | ヘッダーは残して、それぞれの境界にエラーと「もう一度」 | app.tsx の境界（500） |
| SvelteKit | `routes/+error.svelte`（503） | タスク: `projects/[projectId=id]/+error.svelte`（503、ヘッダーは残る）。コメント: `{:catch}` にエラーと「もう一度」（200） | `routes/+error.svelte`（503） |
| Angular | ヘッダーの所にエラーと「もう一度」 | ヘッダーは残してエラーと「もう一度」 | エラーの画面（503、URL はそのまま） |

「もう一度」を押すと、どれも成功するまで取り直せた（SolidStart は `createAsync` を境界の内側に移した後）。Nuxt の get-session の失敗は `API_FAILURE_RATE=1` で、Angular のヘッダーとタスクの失敗はテスト（`routing.spec.ts`）で確かめた（この 10 回では起きなかった）。

## 違いと理由

React の 3 列は、各公式ドキュメント（[Next.js: loading.js](https://nextjs.org/docs/app/api-reference/file-conventions/loading)・[error.js](https://nextjs.org/docs/app/api-reference/file-conventions/error)、[TanStack Router: Data Loading](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading)・[Not Found Errors](https://tanstack.com/router/latest/docs/framework/react/guide/not-found-errors)、[React Router: Pending UI](https://reactrouter.com/start/framework/pending-ui)・[Error Boundaries](https://reactrouter.com/how-to/error-boundary)）が勧める一般的な形。このリポジトリでの実際の書き方は #8 の節を見る。

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ルートの木 | ディレクトリ | ファイル → 生成された木 | `routes.ts` の表 | `pages/` のファイル | `routes/` のファイル | `routes/` のフォルダ | `app.routes.ts` の表 |
| ネストしたレイアウト | フォルダの `layout.tsx` + `children` | 親のファイル + `<Outlet />` | `route(path, file, [子])` + `<Outlet />` | `[id].vue` + `[id]/` + `<NuxtPage />` | `[id].tsx` + `[id]/` + `props.children` | `+layout.svelte` + `{@render children()}` | `children` + `<router-outlet />` |
| ログイン後の枠 | ルートグループ `(group)/layout.tsx` | pathless `_authed.tsx` | `layout(...)` | `layouts/default.vue`（URL の木とは別） | ルートグループ `(authed).tsx` | ルートのレイアウト（`(group)` も使える） | `path: ''` の親ルート |
| データを取るのは | Server Component | ルーター（`loader`） | ルーター（`loader`） | ページ（`await useFetch`） | ルーター（`preload`）→ 部品が受ける | ルーター（`load`） | 部品（`httpResource`） |
| ローディング | `loading.tsx`（`<Suspense>`）。押した瞬間に fallback | `pendingComponent`（既定で 1 秒後から） | `useNavigation()` を自分で出す | 前の画面のまま + `<NuxtLoadingIndicator>` | 前の画面のまま（`useIsRouting()` を自分で出す） | 前の画面のまま（`navigating` を自分で出す） | 部品の `isLoading()` |
| URL が変わるのは | 押した瞬間 | 押した瞬間 | 読み終わってから | ミドルウェアの後（ページのデータの前） | 読み終わってから | 読み終わってから | チャンクを読んだら（データの前） |
| ヘッダーとタスクの一覧 | 並ぶ | 並ぶ（loader は並列） | 並ぶ | **直列**（親の `await` の後に子） | 並ぶ | 並ぶ | 並ぶ（outlet を外に出したとき） |
| エラー | `error.tsx` | `errorComponent` | `ErrorBoundary` | 値（`error`）を見て出す。投げれば `error.vue` | `<ErrorBoundary>` | `+error.svelte` | 値（`error()`）を見て出す |
| 404 | `notFound()` → `not-found.tsx` | `notFound()` → `notFoundComponent` | `data(..., { status: 404 })` → `ErrorBoundary` | `createError({ status: 404, fatal: true })` → `error.vue` | `null` を返して `<HttpStatusCode code={404}>` | `error(404)` → `+error.svelte` | 部品が出し分け + `RESPONSE_INIT` |
| 404 の HTTP ステータス | 流し始める前なら 404、後なら 200 | 404 | 404 | 404 | 流し始める前なら 404 | 404 | 404 |
| パラメータ | `string` | `params.parse` で数に。`<Link>` も型で確かめる | `string`（typegen で型は付く） | `string`、`validate` で弾く | `string`、`matchFilters` で弾く | matcher で `number` に。`resolve()` で型を確かめる | `string` → `input()` の `transform` |

- **データを取るのが「ルーター」か「部品」か**で、ローディングの見え方が二つに分かれる。ルーターが取る（SolidStart・SvelteKit・React Router・TanStack）と、遷移は「データがそろったら切り替える」ものになり、前の画面を残したまま待つ。部品が取る（Angular・Nuxt の `lazy`）と、遷移はすぐ終わり、部品が自分で「読み込み中…」を出す。Next.js は部品（Server Component）が取るが、`<Suspense>` の fallback をサーバーから先に送るので、押した瞬間に fallback が出る
- **Nuxt の直列**は、`await useFetch` が「コンポーネントの setup の中」にあるから。子のコンポーネントは親の setup が終わるまで作られないので、子のデータは親の後になる。SolidStart・SvelteKit・React Router は「ルートの木を見て、全部の `preload`/`load`/`loader` を先に同時に呼ぶ」ので、この直列が起きない。Angular も素直に書く（outlet を `@if` の中に置く）と同じ直列になる
- **エラーを例外で受けるか、値で受けるか**。React の 3 つ・SolidStart・SvelteKit は「投げて、木の上のいちばん近い境界で受ける」。Nuxt の `useFetch` と Angular の `httpResource` は失敗を値で返し、テンプレートの `if` で出し分ける。前者は「どこまで差し替えるか」を境界の置き場所で宣言でき、後者は部品ごとに書くが、どこに何が出るかは見たまま
- **404 のステータス**は、「HTML を流し始める前に決まるか」で決まる。全部をそろえてから返す Nuxt・SvelteKit・Angular（と TanStack・React Router の loader）は素直に 404 を返せる。ストリーミングする Next.js・SolidStart は、待つ部分（SolidStart の `deferStream`）を決めないと 200 になる
- **パラメータの型**は、SvelteKit 3 の matcher と TanStack の `params.parse` だけが「URL の時点で数にする」。SvelteKit はさらに `resolve()` でリンクも型で確かめる。他は文字列で受け、使う所で数にする

## テスト

| アプリ | テスト |
| --- | --- |
| `apps/nuxt` | [test/nuxt/routing.test.ts](../apps/nuxt/test/nuxt/routing.test.ts)（`parseId`、ページを `renderSuspended` で描き `registerEndpoint` でサーバールートを差し替える。親のページの `<NuxtPage>` はスタブにする。503 →「もう一度」で取り直す、コメントだけの失敗） |
| `apps/solid` | [src/lib/projects.test.ts](../apps/solid/src/lib/projects.test.ts)（`query` が 404・403 を `null`、503 を例外に振り分ける）・[src/components/views.test.tsx](../apps/solid/src/components/views.test.tsx)（`<A>` の href。`MemoryRouter` の中で描く） |
| `apps/svelte` | [project.test.ts](<../apps/svelte/src/routes/projects/[projectId=id]/project.test.ts>)（matcher、レイアウトとページの `load` をそのまま呼ぶ。404・403・503・401・get-session の失敗、コメントが `Promise` で返る）・[page.svelte.test.ts](<../apps/svelte/src/routes/projects/[projectId=id]/page.svelte.test.ts>)（タスクの一覧の描画） |
| `apps/angular` | [src/app/routing.spec.ts](../apps/angular/src/app/routing.spec.ts)（アプリと同じルートと設定で `RouterTestingHarness`。`canMatch`、ヘッダーとタスクの一覧が並んで取られる、404、別のプロジェクトのタスク、「もう一度」、ガードの失敗） |

- `@solidjs/testing-library` の `location` オプションは、Solid Router 1.0 では子をルートとして渡さないので使えず（`<A>` が「Route の中でしか使えない」と投げる）、`MemoryRouter` + `<Route path="*">` で包む関数を書いた
- Nuxt のページのテストでは、`route` に渡した URL への遷移で、ページのミドルウェア（`auth`）も動く。`/api/session` も `registerEndpoint` で差し替える
- ローディングとエラーの見え方（上の表）は、ブラウザで API を遅く・不安定にして確かめた。E2E のテストとしては [#16](https://github.com/o-okn/frontend-catchup/issues/16) で入れる

## 読むファイル

- Nuxt: [app/app.vue](../apps/nuxt/app/app.vue)・[app/layouts/default.vue](../apps/nuxt/app/layouts/default.vue)・[app/error.vue](../apps/nuxt/app/error.vue)・[pages/projects/[projectId].vue](<../apps/nuxt/app/pages/projects/[projectId].vue>)・[[projectId]/index.vue](<../apps/nuxt/app/pages/projects/[projectId]/index.vue>)・[[projectId]/tasks/[taskId]/index.vue](<../apps/nuxt/app/pages/projects/[projectId]/tasks/[taskId]/index.vue>)・[app/utils/api-error.ts](../apps/nuxt/app/utils/api-error.ts)・[server/utils/api.ts](../apps/nuxt/server/utils/api.ts)
- SolidStart: [src/app.tsx](../apps/solid/src/app.tsx)・[src/routes/(authed).tsx](<../apps/solid/src/routes/(authed).tsx>)・[(authed)/projects/[projectId].tsx](<../apps/solid/src/routes/(authed)/projects/[projectId].tsx>)・[[projectId]/index.tsx](<../apps/solid/src/routes/(authed)/projects/[projectId]/index.tsx>)・[[projectId]/tasks/[taskId]/index.tsx](<../apps/solid/src/routes/(authed)/projects/[projectId]/tasks/[taskId]/index.tsx>)・[src/routes/[...404].tsx](<../apps/solid/src/routes/[...404].tsx>)・[src/lib/projects.ts](../apps/solid/src/lib/projects.ts)・[src/components/NotFound.tsx](../apps/solid/src/components/NotFound.tsx)
- SvelteKit: [src/params.ts](../apps/svelte/src/params.ts)・[src/routes/+layout.svelte](../apps/svelte/src/routes/+layout.svelte)・[src/routes/+error.svelte](../apps/svelte/src/routes/+error.svelte)・[projects/[projectId=id]/+layout.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/+layout.server.ts>)・[+error.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/+error.svelte>)・[tasks/[taskId=id]/+page.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.server.ts>)・[+page.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.svelte>)・[src/lib/server/api.ts](../apps/svelte/src/lib/server/api.ts)・[src/hooks.server.ts](../apps/svelte/src/hooks.server.ts)
- Angular: [app.routes.ts](../apps/angular/src/app/app.routes.ts)・[app.config.ts](../apps/angular/src/app/app.config.ts)・[id-param.ts](../apps/angular/src/app/id-param.ts)・[authed-layout/](../apps/angular/src/app/authed-layout)・[project/project-layout.ts](../apps/angular/src/app/project/project-layout.ts)・[project-layout.html](../apps/angular/src/app/project/project-layout.html)・[project/task-detail.html](../apps/angular/src/app/project/task-detail.html)・[not-found/not-found-message.ts](../apps/angular/src/app/not-found/not-found-message.ts)・[navigation-error/navigation-error.ts](../apps/angular/src/app/navigation-error/navigation-error.ts)
- 公式のドキュメント: [Nuxt: pages](https://nuxt.com/docs/4.x/directory-structure/app/pages)・[Nuxt: Error Handling](https://nuxt.com/docs/4.x/getting-started/error-handling)・[Nuxt: useFetch](https://nuxt.com/docs/4.x/api/composables/use-fetch)・[Solid Router の README](https://github.com/solidjs/solid-router)・公式テンプレート（`solidjs/templates` の `solid-start-v2/basic` の `[...404].tsx`）・[SvelteKit: Loading data](https://svelte.dev/docs/kit/load)・[Advanced routing](https://svelte.dev/docs/kit/advanced-routing)・[$app/state](https://svelte.dev/docs/kit/$app-state)・[Migrating to SvelteKit v3](https://svelte.dev/docs/kit/migrating-to-sveltekit-3)・[Angular: Define routes](https://angular.dev/guide/routing/define-routes)・[Route loading strategies](https://angular.dev/guide/routing/loading-strategies)・[Deferred loading with @defer](https://angular.dev/guide/templates/defer)・[Angular: SSR](https://angular.dev/guide/ssr)。Nuxt と Angular は、インストールした版の型定義（`nuxt/dist/pages/runtime/composables.d.ts` の `validate`、`@angular/router` の `withComponentInputBinding`・`withNavigationErrorHandler`）も読んだ
