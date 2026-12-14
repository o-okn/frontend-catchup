# 06. 画面の構成: ルーティング・レイアウト・ローディング・エラー

いまは React の 3 アプリ（Next.js・TanStack Start・React Router）の節だけで、Nuxt・SolidStart・SvelteKit・Angular は [#9](https://github.com/o-okn/frontend-catchup/issues/9) で足す。ルーティングの定義の仕方の基本（ファイルか表か）は [03 章](03-react-meta-frameworks.md#ルーティングの定義の仕方)、ログイン必須のページの守り方は [05 章](05-login.md)。

## やりたいこと

3 つの画面を作り、URL で行き来できるようにする。

| URL | 画面 | 使う API |
| --- | --- | --- |
| `/` | プロジェクトの一覧 | `GET /api/projects` |
| `/projects/:projectId` | プロジェクトの詳細（タスクの一覧） | `GET /api/projects/:projectId`・`GET /api/projects/:projectId/tasks` |
| `/projects/:projectId/tasks/:taskId` | タスクの詳細とコメント | `GET /api/tasks/:taskId`・`GET /api/tasks/:taskId/comments` |

この章で見比べるのは、次の 4 つ。

1. **ネストしたレイアウト**: プロジェクトの名前・説明・メンバー（ヘッダー）は、タスクの一覧と詳細で共通。タスクの一覧 ↔ 詳細を行き来しても、ヘッダーは描き直さず、API も呼び直さない。その外側には、ログイン後の全画面で共通の枠（アプリ名・ユーザー名・ログアウト）がある
2. **ローディング表示**: API が遅いとき、遷移の間に何を出すか
3. **エラー表示と 404**: API が落ちたとき（503）、ないもの（404）・メンバーでないもの（403）を開いたとき、URL がどのルートにも合わないとき
4. **ルートのパラメータの型**: URL の `:projectId` は文字列。どこで数に変え、どこまで型が付くか

画面の木はこうなる（3 つとも同じ形）。

```
ルート（<html>）
└── ログイン後の枠（アプリ名・ユーザー名・ログアウト）   ← ログイン必須
    ├── /                         プロジェクトの一覧
    └── /projects/:projectId      プロジェクトのヘッダー + <Outlet />
        ├── （index）             タスクの一覧
        └── tasks/:taskId         タスクの詳細とコメント
```

API の遅延と失敗は、API を立てるときのスイッチで再現できる（[README](../README.md)）。

```sh
API_DELAY_MS=1500 pnpm --filter api dev       # 全部の /api/* を 1.5 秒遅らせる
API_FAILURE_RATE=0.3 pnpm --filter api dev    # 30% の確率で 503 を返す
```

403（メンバーでない）は、`ren@example.com` でログインしてプロジェクト 2（`/projects/2`）を開くと出せる。

## 素の TS ならこう

SPA で書くなら、ルーターは History API の上に自分で作る（`apps/vanilla` の `src/lib/router.ts`、[#3](https://github.com/o-okn/frontend-catchup/issues/3)）。

```ts
// URL のパターンと pathname を比べ、合えばパラメータを返す
matchPath('/projects/:projectId', '/projects/1') // → { projectId: '1' }（文字列）

// <a> のクリックを横取りして pushState し、ページを描き直す
document.addEventListener('click', (event) => { /* ... */ navigate(url) })
window.addEventListener('popstate', render)
```

そのうえで、この章の 4 つを全部自分で書くことになる。

- **ネストしたレイアウト**: 「ルートが合った → そのページの関数を呼ぶ」だけだと、毎回全部描き直す。ヘッダーを残すには、「前の URL と今の URL で、どこまで同じルートか」を比べて、変わったところから下だけを描き直す仕組みが要る。ヘッダーのデータ（プロジェクト）を取り直さない判断も自分でする
- **ローディング**: `fetch` の前に「読み込み中…」を出し、終わったら差し替える。遷移が重なったら前の `fetch` を `AbortController` で取り消さないと、古い応答が後から来て画面を上書きする
- **エラー**: `try/catch` で `res.status` を見て、404 ならこの画面、503 ならこの画面、と分ける。「ヘッダーは残して中身だけエラー」にするなら、どこまでを差し替えるかも自分で決める
- **パラメータ**: `params.projectId` は `string`。`Number()` して `NaN` を弾くのも、リンクを組み立てるときに `/projects/${id}` と書き間違えないのも、自分の注意だけが頼り

フレームワークのルーターは、これを「**ルートの木**」として持っている。URL が変わると、木の上から順に「同じルートのまま」か「変わった」かを比べ、変わったところから下だけデータを取り直して描き直す。ローディングとエラーも、木のどの節で受けるかを宣言しておけば、その節から下だけが差し替わる。3 つの違いは、その宣言をどこに・どう書くか。

## Next.js

### ルートの木: ディレクトリ + 決まった名前のファイル

```
app/
├── layout.tsx                 ← <html>（全ページ）
├── error.tsx                  ← この下の例外（ログイン後の枠ごと失敗したとき）
├── not-found.tsx              ← notFound() とどこにも合わない URL
├── login/page.tsx
└── (authed)/                  ← 括弧のフォルダは URL に出ない（ルートグループ）
    ├── layout.tsx             ← ログイン後の枠
    ├── error.tsx
    ├── page.tsx               ← /
    └── projects/[projectId]/
        ├── layout.tsx         ← プロジェクトのヘッダー
        ├── loading.tsx        ← page.tsx と下のルートを包む <Suspense> の fallback
        ├── error.tsx          ← page.tsx と下のルートの例外
        ├── not-found.tsx      ← page.tsx と下のルートの notFound()
        ├── page.tsx           ← /projects/1（タスクの一覧）
        └── tasks/[taskId]/
            ├── loading.tsx
            └── page.tsx       ← /projects/1/tasks/16
```

1 つのフォルダ（ルートの節）の中で、決まった名前のファイルは次の入れ子に組み立てられる（`node_modules/next/dist/docs/app/getting-started/project-structure.md` の「Component hierarchy」）。

```tsx
<Layout>
  <ErrorBoundary fallback={<Error />}>        {/* error.tsx */}
    <Suspense fallback={<Loading />}>         {/* loading.tsx */}
      <NotFoundBoundary fallback={<NotFound />}> {/* not-found.tsx */}
        <Page />                              {/* page.tsx、または子のフォルダの <Layout> */}
```

大事なのは、**`error.tsx`・`loading.tsx`・`not-found.tsx` は同じフォルダの `layout.tsx` を包まない**こと。だから `projects/[projectId]/error.tsx` は、タスクの一覧や詳細の失敗を受けても、同じフォルダの `layout.tsx`（プロジェクトのヘッダー）は残す。逆に、ヘッダー（レイアウト）の中で起きた失敗は、一つ外（`(authed)/error.tsx`）が受ける。

### ネストしたレイアウトと params

```tsx
// apps/next/app/(authed)/projects/[projectId]/layout.tsx
export default function ProjectLayout({
  children,
  params,
}: LayoutProps<"/projects/[projectId]">) {
  return (
    <>
      <Suspense fallback={<p>プロジェクトを読み込み中…</p>}>
        {params.then(({ projectId }) => (
          <ProjectHeader projectId={projectId} />
        ))}
      </Suspense>
      {children}
    </>
  );
}

async function ProjectHeader({ projectId }: { projectId: string }) {
  const id = parseId(projectId);
  if (id === null) notFound();
  const project = await getProject(id); // Server Component なので、そのまま API を呼ぶ
  return <ProjectHeaderView project={project} />;
}
```

- `params` は **Promise**。`cacheComponents: true`（create コマンドの既定。[03 章](03-react-meta-frameworks.md)）では、`generateStaticParams` で前もって値を挙げない動的なパラメータは「リクエストのときにしか分からない値」で、`<Suspense>` の内側で読まないと `build` がエラーになる。レイアウトの先頭で `await params` すると、レイアウトごと殻（static shell）から外れるので、**Promise のまま `<Suspense>` の中の部品に渡して、そこで待つ**。`node_modules/next/dist/docs/app/getting-started/caching.md` の「Maximizing the static shell」の形
- `LayoutProps<"/projects/[projectId]">`・`PageProps<...>` は `next typegen` がディレクトリから生成する型。`params` は `Promise<{ projectId: string }>` で、**型は付くが、値は文字列のまま**。数に変えるのは自分（[lib/projects.ts](../apps/next/lib/projects.ts) の `parseId`）
- レイアウトはデータを子に渡せない（props で `children` に値を渡す口がない）。子のページもプロジェクトが要るなら、同じ `getProject(id)` をもう一度呼ぶ。`getProject` は React の `cache()` で包んであるので、1 回の描画の中なら API は 1 回しか呼ばれない（`docs/app/api-reference/file-conventions/layout.md` の「Fetching Data」）
- タスクの一覧 ↔ 詳細の遷移では、`projects/[projectId]/layout.tsx` は描き直されない。サーバーは、変わった節（`page.tsx`）の分だけ RSC Payload を返す

### ローディング: `loading.tsx` と `<Suspense>`

`loading.tsx` は、同じフォルダの `page.tsx`（と子のフォルダ）を包む `<Suspense>` の `fallback` になる。

```tsx
// apps/next/app/(authed)/projects/[projectId]/loading.tsx
export default function Loading() {
  return <p>タスクを読み込み中…</p>;
}
```

`API_DELAY_MS=1500` で、一覧からプロジェクトのリンクを押したときの画面（Playwright で 100ms ごとに見た）:

| 押してから | URL | 画面 |
| --- | --- | --- |
| 〜115ms | `/projects/1` | ログイン後の枠 +「プロジェクトを読み込み中…」+「タスクを読み込み中…」 |
| 〜1.6 秒 | `/projects/1` | ヘッダーとタスクの一覧 |

- **押した瞬間に URL が変わり、殻と fallback が出る**。fallback はリンクがプリフェッチしてあるので、サーバーを待たずに出せる（`loading.md` の「Instant Loading States」）
- ヘッダー（`getProject`）とタスクの一覧（`getTasks`）は、別の `<Suspense>` の中なので**並んで**取られ、合計は API 1 回分の 1.5 秒
- ログインの確かめ（`get-session`）は遷移のたびには走らない。ユーザー名は `(authed)/layout.tsx` にあり、レイアウトは遷移で描き直されないため。遷移のたびに動くのは proxy（Cookie があるかだけ）と、各データ取得での API の 401
- タスクの詳細は、本文とコメントを別の `<Suspense>` にした。本文が先に出て、コメントは後から流れてくる（ストリーミング）

### エラー: `error.tsx`・`not-found.tsx`・`notFound()`

API の失敗を、3 つの道に振り分けている（[lib/projects.ts](../apps/next/lib/projects.ts)）。

```ts
// apps/next/lib/projects.ts
function fail(res: { status: number }, what: string): never {
  if (res.status === 401) redirect("/login");
  if (res.status === 404 || res.status === 403) notFound();
  throw new Error(`${what}を読み込めませんでした（${res.status}）`);
}
```

- `notFound()` は特別な例外を投げ、一番近い `not-found.tsx` が受ける。タスクがない（`/projects/1/tasks/99999`）ときは `projects/[projectId]/not-found.tsx` が受けるのでヘッダーは残る。プロジェクトがない（`/projects/999`）ときはレイアウトの中で投げるので、外側の `app/not-found.tsx` が受ける。どこにも合わない URL（`/nope`）も `app/not-found.tsx`
- 普通の例外は一番近い `error.tsx` が受ける。`error.tsx` は **Client Component**（`'use client'`）でなければならない。エラーの境界（Error Boundary）はブラウザで動く React の機能で、「もう一度」のボタン（`retry()`）も要るため。`retry()` は、その境界の中身をサーバーから取り直して描き直す
- Next.js 16.5 の `error.tsx` の props は `{ error: unknown, retry }`（`docs/app/api-reference/file-conventions/error.md`）。以前の版の `{ error: Error, reset }` から変わっている（`reset` はまだあるが、取り直さずに描き直すだけ）
- **本番では、Server Component で投げた例外の `message` はブラウザに届かない**。中身を漏らさないよう、「An error occurred in the Server Components render. The specific message is omitted in production builds…」という英語の決まった文に差し替えられ、サーバーのログと突き合わせるための `digest` が付く（`node_modules/next/dist/server/app-render/create-error-handler.js`）。そのため [error-view.tsx](<../apps/next/app/(authed)/error-view.tsx>) は、`message` を出すのを開発中（`NODE_ENV === "development"`）だけにした。開発中は「タスクを読み込めませんでした（503）」、本番では「読み込めませんでした」になる。理由まで見せたいなら、例外にせず「失敗を表す値」を返して描く（`getting-started/error-handling.md` の「Handling expected errors」）

`API_FAILURE_RATE=0.3` で `/projects/1/tasks/1` を何度か開くと、どの API が落ちたかで出る場所が変わる。

| 落ちた API | 受ける境界 | 画面 |
| --- | --- | --- |
| `get-session`（ログイン後の枠のユーザー名） | `app/error.tsx` | 枠ごとエラーと「もう一度」 |
| プロジェクト（ヘッダー） | `(authed)/error.tsx` | 枠は残り、中身がエラー |
| タスク・コメント | `projects/[projectId]/error.tsx` | 枠とヘッダーは残り、中身がエラー。「もう一度」で戻る |

### HTTP のステータス

`<Suspense>` の中で `notFound()` や例外を投げると、すでに 200 で HTML を流し始めているので、**ステータスは 200 のまま**（404 の画面には `<meta name="robots" content="noindex">` が付く）。`loading.md` の「Status codes」の通り。実際、`/projects/999`・`/projects/1/tasks/99999` はどちらも 200 だった。どこにも合わない `/nope` だけは、描き始める前に分かるので 404。

## TanStack Start

### ルートの木: ファイル + 生成された木

```
src/routes/
├── __root.tsx                          ← <html>（shellComponent）、どこにも合わない URL（notFoundComponent）
├── login.tsx
├── _authed.tsx                         ← ログイン後の枠（URL に出ない）
└── _authed/
    ├── index.tsx                       ← /
    ├── projects/$projectId.tsx         ← プロジェクトのヘッダー + <Outlet />
    └── projects/$projectId/
        ├── index.tsx                   ← /projects/1（タスクの一覧）
        └── tasks/$taskId.tsx           ← /projects/1/tasks/16
```

`$projectId.tsx` と、同じ名前のフォルダ `$projectId/` を並べると、ファイルの方が親（レイアウト）、フォルダの中が子になる。親のコンポーネントの `<Outlet />` に子が入る。ローディング・エラー・404 は、ファイルを分けず、**ルートのオプション**として書く。

```tsx
// apps/tanstack/src/routes/_authed/projects/$projectId.tsx
export const Route = createFileRoute('/_authed/projects/$projectId')({
  params: {
    parse: ({ projectId }) => {
      const id = parseId(projectId)          // 正の整数でなければ false
      return id === false ? false : { projectId: id }
    },
    stringify: ({ projectId }) => ({ projectId: String(projectId) }),
  },
  loader: ({ params }) => getProject({ data: { projectId: params.projectId } }),
  pendingComponent: () => <Pending what="プロジェクト" />,
  errorComponent: RouteError,
  notFoundComponent: () => <NotFoundView what="プロジェクト" />,
  component: ProjectLayout,
})

function ProjectLayout() {
  const project = Route.useLoaderData()
  return (
    <>
      <ProjectHeaderView project={project} />
      <Outlet />
    </>
  )
}
```

### パラメータの型: `params.parse` で URL の時点で数にする

3 つの中で、ここが一番違う。

- `params.parse` で `{ projectId: '1' }` → `{ projectId: 1 }` にすると、**このルートと子のルートの `params.projectId` が `number` になる**。子の [\_authed/projects/$projectId/index.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/index.tsx) の loader は、`Number()` せずに `params.projectId` をそのまま API に渡している
- `<Link>` も型が付く。`to` はルートの ID（`'/projects/$projectId/tasks/$taskId'`）で、`params` に何を渡すかが決まる。`params={{ projectId: task.projectId, taskId: task.id }}` と数を渡せば、`stringify` が URL の文字列に戻す。`to` の綴りを間違えたり、`taskId` を忘れたり、文字列を渡したりすると `tsc` が止める
- `parse` が `false` を返すと「このルートには合わなかった」ことになり、ほかの候補を探す（[Path Params](https://tanstack.com/router/latest/docs/framework/react/guide/path-params)）。どこにも合わないので、`/projects/abc` は API を呼ぶ前に `__root.tsx` の `notFoundComponent`（404）になる
- Next.js と React Router のパラメータは `string`。数に変える関数（`parseId`）は自分で書いて、ページごとに呼ぶ。リンクは `` `/projects/${id}` `` という文字列で、綴りの間違いは型で捕まらない

### データ: loader からサーバー関数を呼ぶ

loader はサーバーとブラウザの両方で動く（最初の表示はサーバー、その後の遷移はブラウザ。[03 章](03-react-meta-frameworks.md)）。API を呼ぶのは `createServerFn` のサーバー関数（[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)）で、ブラウザからは RPC になる。

```ts
// apps/tanstack/src/server/projects.ts
function fail(res: { status: number }, what: string): never {
  if (res.status === 401) throw redirect({ to: '/login' })
  if (res.status === 404 || res.status === 403) throw notFound()
  throw new Error(`${what}を読み込めませんでした（${res.status}）`)
}
```

- サーバー関数の中で投げた `redirect`・`notFound`・`Error` は、RPC を越えて、呼んだ側（ブラウザの loader）でも同じものとして投げ直される（[Server Functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions) の「Error handling」）。だから「API の 404 → ルートの `notFoundComponent`」が、サーバーでもブラウザでも同じ道を通る
- 親（`$projectId.tsx`）と子（`index.tsx`・`tasks/$taskId.tsx`）の loader は**並んで動く**。タスクの詳細の loader は、タスクとコメントを `Promise.all` で同時に取る
- レイアウトのデータは `Route.useLoaderData()` で、子は親のデータを読みたければ `getRouteApi('/_authed/projects/$projectId').useLoaderData()` で読める（今回は使っていない）。一覧 ↔ 詳細の遷移で親の loader を呼び直すかどうかは、ルーターの loader のキャッシュ（`staleTime`）の設定で決まる。キャッシュは [#10](https://github.com/o-okn/frontend-catchup/issues/10) で扱う

### ローディング: `pendingComponent` と `pendingMs`

`pendingComponent` は、loader が **`pendingMs`（既定 1 秒）より長くかかったとき**に出る。出したら **`pendingMinMs`（既定 0.5 秒）は出し続ける**（ちらつき防止。[Data Loading](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading)）。速い遷移では何も出さず、前の画面のまま待つ。

`API_DELAY_MS=1500` で、プロジェクトのリンクを（ホバーのプリロードなしで）押したとき:

| 押してから | URL | 画面 |
| --- | --- | --- |
| 〜1.6 秒 | `/projects/1` | 前の画面（プロジェクトの一覧）のまま |
| 1.6〜3.1 秒 | `/projects/1` | 枠 +「プロジェクトを読み込み中…」 |
| 3.1 秒〜 | `/projects/1` | ヘッダーとタスクの一覧 |

- **3.1 秒かかるのは、`_authed` の `beforeLoad`（ログインの確かめ、`get-session` 1.5 秒）が loader より前に、直列に動くから**。TanStack Router は「`beforeLoad` を親から順に直列 → loader を並列」の順で動く。`beforeLoad` は遷移のたびに動くので、API が遅いとその分がまるまる足される。ログインの確かめをキャッシュするか、loader の方に寄せるかは設計の選択（今回は #6 の形のまま）
- URL は押した瞬間に変わるが、画面は前のまま。Next.js が「すぐ fallback に切り替える」のと逆で、「1 秒以内に終わるならローディングを見せない」を既定にしている
- 実際の操作では、リンクにマウスを乗せた時点でプリロードが始まる（[src/router.tsx](../apps/tanstack/src/router.tsx) の `defaultPreload: 'intent'`、create コマンドの既定）。押す前に読み終わっていれば、待たずに切り替わる

### エラー: `errorComponent`・`notFoundComponent`

- `errorComponent` は、そのルートの `beforeLoad`・loader・描画の失敗を受け、そのルートの部分だけを差し替える。タスクの一覧で落ちれば、親のヘッダーは残る
- 「もう一度」は `reset()` ではなく `router.invalidate()` にした（[src/components/RouteStatus.tsx](../apps/tanstack/src/components/RouteStatus.tsx)）。`reset()` はエラーの境界を戻すだけで loader をやり直さない。loader の失敗からの回復は `invalidate()` で loader から取り直す（Data Loading のガイドの通り）
- `notFound()` は一番近い `notFoundComponent` を持つルートが受ける（`notFoundMode: 'fuzzy'`、既定）。`/projects/999` は `$projectId.tsx`、`/projects/1/tasks/99999` は `tasks/$taskId.tsx` の `notFoundComponent`（ヘッダーは残る）。どこにも合わない URL は `__root.tsx`
- `_authed` の `beforeLoad` が落ちる（API が落ちていてログインの状態を確かめられない）と、レイアウトごと描けないので、`_authed` の `errorComponent` だけが出る。これを付けないと、ルートの既定の「Something went wrong!」が出る
- サーバー関数が投げた `Error` は、シリアライズされてブラウザに届き、`message` を読める（Server Functions のガイドの「Error handling」。本番のビルドでの見え方は確かめていない）。Next.js の「本番では `message` を消す」とは考え方が違うので、API の内部の情報を `message` に入れないよう気をつける

### HTTP のステータス

SSR で loader が `notFound()` を投げると 404、例外なら 500 を返す（`/projects/999` は 404、API の 503 で落ちたときは 500）。Next.js と違い、loader を全部待ってから HTML を返すので、ステータスを決めてから送れる。

## React Router

### ルートの木: `routes.ts` の表

```ts
// apps/react-router/app/routes.ts
export default [
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  layout("routes/authed.tsx", [                       // URL に出ないレイアウト
    index("routes/home.tsx"),                         // /
    route("projects/:projectId", "routes/project.tsx", [
      index("routes/project-tasks.tsx"),              // /projects/1
      route("tasks/:taskId", "routes/task.tsx"),      // /projects/1/tasks/16
    ]),
  ]),
] satisfies RouteConfig;
```

- `layout()` は URL を持たないルート、`route()` の第 3 引数が子のルート。親のコンポーネントの `<Outlet />` に子が入る
- 木の形は、ファイルの置き場所ではなくこの表で決まる。ファイルはどこに置いてもよく、`routes/` に平らに並べた
- 各ルートモジュールが `loader`・`default`（コンポーネント）・`ErrorBoundary` を決まった名前で export する。ローディングは export ではなく、`useNavigation()` で自分で出す

### ログインの守り: レイアウトの `middleware`（#6 の loader から移した）

#6 では一覧の loader の先頭で `requireUser` を呼んでいた（[05 章](05-login.md#react-router)）。#8 でログイン必須のページが 3 つになり、全部を `routes/authed.tsx` の下に置いたので、**レイアウトの `middleware` で守る**形に移した。

```tsx
// apps/react-router/app/routes/authed.tsx
export const middleware: Route.MiddlewareFunction[] = [
  async ({ request, context }) => {
    context.set(userContext, await requireUser(request)); // いなければ redirect を投げる
  },
];

export function loader({ context }: Route.LoaderArgs) {
  return { user: context.get(userContext) };
}
```

判断の理由（インストールした 8.5.4 に同梱の `node_modules/react-router/docs/how-to/middleware.md` を読んで決めた）:

- **親の loader では子を守れない。** loader は親子で並んで動き、子の loader だけを `.data` で直接呼ぶこともできる。だからレイアウトの loader で `redirect` を投げても、子の loader（API を呼ぶ）は動いてしまう。ドキュメントの「Authentication」は「守る loader・action ごとに確かめるか、それより前に動くサーバーの middleware で確かめる」としている
- **middleware は v8 で常に有効**（v7 の `future.v8_middleware` は v8 で消えた。`node_modules/react-router/CHANGELOG.md`）。middleware は loader より前に、親から子の順に動く。`next()` を呼ぶ前に `redirect` を投げれば、この下の loader・action は 1 つも動かない。ページを足すとき、守りを書き忘れることがない
- 守る場所は**パスの前方一致ではなく、守りたいルートのレイアウト**に付ける（ドキュメントの警告。`url.pathname.startsWith(...)` は URL のエンコードの違いで漏れることがある）
- レイアウトに `loader` を置いたのは、ヘッダーにユーザー名を出すためと、**ブラウザでの遷移でもサーバーの middleware を動かすため**。サーバーの middleware は、HTML のリクエストと `.data` のリクエストでしか動かない。ブラウザでの遷移で `.data` が飛ぶのは、合ったルートのどれかに `loader` があるとき（ドキュメントの「Server Middleware」）。今は子が全部 loader を持つので要らないが、loader のない子を足しても守りが外れないようにした
- ユーザーは `createContext<User>()` で作った型付きの `context` に入れる（[app/context.ts](../apps/react-router/app/context.ts)）。下の loader は `context.get(userContext)` で読める
- それでも、子の loader は API の 401 を受けたらログイン画面へ飛ばす（`apiFailure`）。セッションが middleware の後で切れることもあるため

### パラメータ

`params.projectId` の型は `react-router typegen` が `routes.ts` から作り、`string` になる（親の `:projectId` も子に引き継がれ、`task.tsx` の loader では `params.projectId` と `params.taskId` の両方が `string`）。数に変えるのは自分で、正の整数でなければ API を呼ばずに `data(..., { status: 404 })` を投げる（[app/lib/api.server.ts](../apps/react-router/app/lib/api.server.ts) の `parseId`）。リンクは `` <Link to={`/projects/${id}`}> `` の文字列。

### ローディング: `useNavigation`

React Router は、**遷移先の loader が全部終わるまで、前の画面を出したまま待つ**。その間の状態は `useNavigation()` で読める。レイアウトに置くと、この下のどの遷移でも出る。

```tsx
// apps/react-router/app/routes/authed.tsx
const navigation = useNavigation();
const loading = navigation.state === "loading";
// ...
{loading && <p role="status">読み込み中…</p>}
<div className={loading ? "opacity-50" : undefined}>
  <Outlet />
</div>
```

`API_DELAY_MS=1500` で、プロジェクトのリンクを押したとき:

| 押してから | URL | 画面 |
| --- | --- | --- |
| 〜3.1 秒 | `/`（変わらない） | 前の画面（プロジェクトの一覧）を薄くして、「読み込み中…」 |
| 3.1 秒〜 | `/projects/1` | ヘッダーとタスクの一覧 |

- **URL は読み終わってから変わる**。Next.js・TanStack は押した瞬間に変わる
- 3.1 秒は、`.data` のリクエストの中で middleware（`get-session` 1.5 秒）が先に動き、そのあと親（プロジェクト）と子（タスク）の loader が並んで 1.5 秒かかるため。TanStack の `beforeLoad` と同じく、ログインの確かめが遷移のたびに直列に入る
- ページの一部だけを先に出したいなら、loader から Promise をそのまま返し、`<Suspense>` と `<Await>` で待つこともできる（`docs/how-to/suspense.md`）。今回は使わず、「全部そろってから切り替える」既定のままにした
- 最初の表示（SSR）は、loader を全部待ってから HTML を返す。ローディングの表示は出ない

### エラー: `ErrorBoundary` と `data()`

loader が投げたものは、一番近い `ErrorBoundary` を export しているルートが受け、そのルートの部分だけを差し替える。

```ts
// apps/react-router/app/lib/api.server.ts
export function apiFailure(request: Request, res: { status: number }, what: string): never {
  if (res.status === 401) throw redirectToLogin(request);
  if (res.status === 404 || res.status === 403) {
    throw data(`${what}が見つかりません`, { status: 404 });
  }
  throw data(`${what}を読み込めませんでした（${res.status}）`, { status: res.status });
}
```

- 404 も 503 も、`data(本文, { status })` を投げて同じ `ErrorBoundary` で受け、`isRouteErrorResponse(error)` と `error.status` で分ける（[app/components/route-error-view.tsx](../apps/react-router/app/components/route-error-view.tsx)）。Next.js・TanStack のように「404 の境界」と「エラーの境界」が別れていない
- `data()` で投げたものは、本番でも本文（メッセージ）がそのまま届く。普通の `Error` を投げると、本番では中身が消される（ルートの `ErrorBoundary` は開発中だけ `message` を出す）
- 「もう一度」は `useRevalidator().revalidate()`。今のページの loader をやり直す
- どこにも合わない URL（`/nope`）は、ルートの [app/root.tsx](../apps/react-router/app/root.tsx) の `ErrorBoundary` が 404 として受ける
- middleware が `Error` を投げる（`get-session` が 503）と、loader が 1 つも動いていないので、「loader を持つ一番上のルート」から上で `ErrorBoundary` を探す（middleware のドキュメントの「`next()` and Error Handling」）。`authed.tsx` は `ErrorBoundary` を持たないので、`root.tsx` が受ける

### HTTP のステータス

SSR では、投げた `data()` のステータスがそのまま HTTP のステータスになる。`/projects/999` は 404、API の 503 で落ちたときは 503、middleware の例外は 500。

## 違いと理由

| | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| ルートの木 | ディレクトリ | ファイル → 生成された木 | `routes.ts` の表 |
| ネストしたレイアウト | フォルダの `layout.tsx` + `children` | 親のファイルと同じ名前のフォルダ + `<Outlet />` | `route(path, file, [子])` + `<Outlet />` |
| ログイン後の枠 | ルートグループ `(authed)/layout.tsx` | pathless `_authed.tsx` | `layout("routes/authed.tsx", [...])` |
| ローディング | `loading.tsx`（`<Suspense>`）。押した瞬間に fallback | `pendingComponent`。1 秒たってから | `useNavigation()` を自分で出す。前の画面のまま |
| URL が変わるのは | 押した瞬間 | 押した瞬間 | 読み終わってから |
| エラー | `error.tsx`（Client Component） | `errorComponent` | `ErrorBoundary` |
| 404 | `notFound()` → `not-found.tsx` | `notFound()` → `notFoundComponent` | `data(..., { status: 404 })` → `ErrorBoundary` |
| 404・エラーの HTTP ステータス | 200（流し始めた後なら） | 404・500 | 404・503 など投げたもの |
| パラメータの型 | `string`（`PageProps` で型は付く） | `params.parse` で `number` に。`<Link>` も型で確かめる | `string`（typegen で型は付く） |
| ログインの確かめ | proxy（Cookie）+ API の 401。遷移でレイアウトは再実行しない | `beforeLoad`（遷移のたび、loader の前に直列） | `middleware`（遷移のたび、loader の前に直列） |

- **Next.js** は、画面を Server Components の木として**サーバーで**組み立て、`<Suspense>` の切れ目ごとに流す。だからローディングは「サーバーがまだ流していない部分の fallback」で、ファイル（`loading.tsx`）として木に埋め込める。エラーと 404 も木の中の境界で、ファイルの置き場所が「どこまで差し替えるか」を決める。代わりに、流し始めた後はステータスを変えられない
- **TanStack Start** は、**ブラウザのルーター**が主役。遷移を「`beforeLoad` を直列 → loader を並列 → 描く」という手順として持ち、ローディングは「その手順が `pendingMs` を超えたら出すもの」。型のある木を生成しているので、URL のパラメータを `parse` した型が子のルートと `<Link>` まで伝わる。3 つの中で、URL を型として扱えるのはこれだけ
- **React Router** は、遷移を「**HTTP のリクエスト 1 回**」として扱う。`.data` のリクエストに middleware と loader が応え、そろったら画面と URL を切り替える。ローディングはその「リクエスト中」の状態で、UI はアプリが決める。エラーは HTTP のレスポンス（`data()` のステータス）で表し、SSR のステータスもそのまま。Go の `http.Handler` の感覚に一番近い
- 守り方の違いも、この「遷移とは何か」から来る。React Router と TanStack は遷移のたびにサーバー（`.data` / サーバー関数の RPC）を通るので、そこでログインを確かめる。Next.js はレイアウトを遷移で描き直さないので、レイアウトでの確かめは最初の 1 回で、以降は proxy と API の 401 に任せる

## テスト

| アプリ | テスト |
| --- | --- |
| `apps/next` | [lib/projects.test.ts](../apps/next/lib/projects.test.ts)（API の 401・403・404・503 をどの道に振り分けるか。`next/navigation` を `vi.mock`）・[views.test.tsx](<../apps/next/app/(authed)/projects/[projectId]/views.test.tsx>)（部品の描画） |
| `apps/tanstack` | [src/server/projects.test.ts](../apps/tanstack/src/server/projects.test.ts)（サーバー関数が `notFound`・`redirect`・`Error` を投げ分ける）・[-$projectId.test.ts](../apps/tanstack/src/routes/_authed/projects/-$projectId.test.ts)（`params.parse`）・[src/components/views.test.tsx](../apps/tanstack/src/components/views.test.tsx)（`<Link>` の href。小さなルーターの中で描く） |
| `apps/react-router` | [app/routes/projects.test.ts](../apps/react-router/app/routes/projects.test.ts)（loader をそのまま呼ぶ）・[app/routes/auth.test.ts](../apps/react-router/app/routes/auth.test.ts)（middleware）・[app/components/route-error-view.test.tsx](../apps/react-router/app/components/route-error-view.test.tsx)（`createRoutesStub` で、loader が投げたものを `ErrorBoundary` が描く） |

`<Link>` はルーターの中でしか描けないので、TanStack は `createRouter` + `createMemoryHistory`、React Router は `createRoutesStub` で包んで描いている。Next.js の `<Link>` はルーターなしでも描ける。

ローディングとエラーの見え方（上の表）は、ブラウザ（Playwright の Chromium）で `API_DELAY_MS`・`API_FAILURE_RATE` を付けた API を相手に確かめた。E2E のテストとしては #16 で入れる。

## 読むファイル

- Next.js: [app/(authed)/layout.tsx](<../apps/next/app/(authed)/layout.tsx>)・[app/(authed)/projects/[projectId]/layout.tsx](<../apps/next/app/(authed)/projects/[projectId]/layout.tsx>)・[page.tsx](<../apps/next/app/(authed)/projects/[projectId]/page.tsx>)・[loading.tsx](<../apps/next/app/(authed)/projects/[projectId]/loading.tsx>)・[error.tsx](<../apps/next/app/(authed)/projects/[projectId]/error.tsx>)・[not-found.tsx](<../apps/next/app/(authed)/projects/[projectId]/not-found.tsx>)・[tasks/[taskId]/page.tsx](<../apps/next/app/(authed)/projects/[projectId]/tasks/[taskId]/page.tsx>)・[app/not-found.tsx](../apps/next/app/not-found.tsx)・[app/error.tsx](../apps/next/app/error.tsx)・[lib/projects.ts](../apps/next/lib/projects.ts)
- TanStack Start: [src/routes/\_authed.tsx](../apps/tanstack/src/routes/_authed.tsx)・[src/routes/\_authed/projects/$projectId.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId.tsx)・[$projectId/index.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/index.tsx)・[$projectId/tasks/$taskId.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/tasks/$taskId.tsx)・[src/routes/\_\_root.tsx](../apps/tanstack/src/routes/__root.tsx)・[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)・[src/components/RouteStatus.tsx](../apps/tanstack/src/components/RouteStatus.tsx)
- React Router: [app/routes.ts](../apps/react-router/app/routes.ts)・[app/routes/authed.tsx](../apps/react-router/app/routes/authed.tsx)・[app/routes/project.tsx](../apps/react-router/app/routes/project.tsx)・[app/routes/project-tasks.tsx](../apps/react-router/app/routes/project-tasks.tsx)・[app/routes/task.tsx](../apps/react-router/app/routes/task.tsx)・[app/lib/api.server.ts](../apps/react-router/app/lib/api.server.ts)・[app/components/route-error-view.tsx](../apps/react-router/app/components/route-error-view.tsx)・[app/context.ts](../apps/react-router/app/context.ts)・[app/root.tsx](../apps/react-router/app/root.tsx)
- 公式のドキュメント: Next.js は `apps/next/node_modules/next/dist/docs/app/` の `api-reference/file-conventions/`（`layout.md`・`loading.md`・`error.md`・`not-found.md`・`dynamic-routes.md`）と `getting-started/error-handling.md`・`getting-started/caching.md`。TanStack は [Data Loading](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading)・[Not Found Errors](https://tanstack.com/router/latest/docs/framework/react/guide/not-found-errors)・[Path Params](https://tanstack.com/router/latest/docs/framework/react/guide/path-params)・[Server Functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions)。React Router は `apps/react-router/node_modules/react-router/docs/` の `how-to/middleware.md`・`how-to/error-boundary.md`・`start/framework/pending-ui.md`・`start/framework/routing.md`
