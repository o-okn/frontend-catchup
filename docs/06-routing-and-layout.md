# 06. 画面の構成: ルーティング・レイアウト・ローディング・エラー

7 つのアプリ（Next.js・TanStack Start・React Router・Nuxt・SolidStart・SvelteKit・Angular）で、同じ 3 つの画面を作って見比べる。React の 3 つは [#8](https://github.com/o-okn/frontend-catchup/issues/8)、残りの 4 つは [#9](https://github.com/o-okn/frontend-catchup/issues/9) で作った。ルーティングの定義の仕方の基本（ファイルか表か）は [03 章](03-react-meta-frameworks.md#ルーティングの定義の仕方)・[04 章](04-other-meta-frameworks.md#ルーティングの定義の仕方)、ログイン必須のページの守り方は [05 章](05-login.md)。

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

画面の木はこうなる（7 つとも同じ形）。

```
ルート（<html>）
└── ログイン後の枠（アプリ名・ユーザー名・ログアウト）   ← ログイン必須
    ├── /                         プロジェクトの一覧
    └── /projects/:projectId      プロジェクトのヘッダー + 子の差し込み口（<Outlet /> など）
        ├── （index）             タスクの一覧
        └── tasks/:taskId         タスクの詳細とコメント
```

7 つで揃えた決まり:

- **403（メンバーでない）は 404 と同じ「見つかりません」**。プロジェクトがあることを、メンバーでない人に知らせないため
- **URL の ID は正の整数だけ**。数でなければ API を呼ばずに 404
- **別のプロジェクトのタスク**（`/projects/2/tasks/1` など）は 404。API のタスクの詳細はプロジェクトを見ないので、`task.projectId` と URL を比べる
- **タスクの一覧は API の既定の 1 ページ目（20 件）だけ**。20 件を超えたら「先頭の N 件を表示しています」。絞り込みとページ送りは [07 章](07-data-fetching.md)（[#10](https://github.com/o-okn/frontend-catchup/issues/10)・[#11](https://github.com/o-okn/frontend-catchup/issues/11)）
- **タスクの詳細にはコメントの一覧（読むだけ）も出す**。「本文と別に、後から出す」の比較に使う。投稿は [08 章](08-forms-and-mutations.md)（[#12](https://github.com/o-okn/frontend-catchup/issues/12)・[#13](https://github.com/o-okn/frontend-catchup/issues/13)）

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

フレームワークのルーターは、これを「**ルートの木**」として持っている。URL が変わると、木の上から順に「同じルートのまま」か「変わった」かを比べ、変わったところから下だけデータを取り直して描き直す。ローディングとエラーも、木のどの節で受けるかを宣言しておけば、その節から下だけが差し替わる。

7 つの違いは、(1) 木をどこに書くか、(2) **データを取るのがルーター（遷移の前）か、コンポーネント（描いた後）か**、(3) 失敗をどこで受けるか。特に (2) が、ローディングの見え方とエラーの受け方をほとんど決めている。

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

React の 3 つの中で、ここが一番違う（7 つで見ると、SvelteKit の matcher も URL の時点で数にする）。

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
- **`loadComponent` は遅延読み込み**。そのルートに初めて来たときに、コンポーネントのコードを別のチャンクとして読む（`ng serve` のログに `Lazy chunk files` として出る）。Nuxt・SolidStart・SvelteKit はファイルのルーティングなので、ルートごとのチャンク分けをフレームワークが勝手にやる。Angular は書いた人が `import()` で選ぶ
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

ブラウザ（Playwright の Chromium）で、`API_DELAY_MS=1500` の API を相手に、リンクを押した後の画面を 100ms ごとに記録した。React の 3 つの細かい経過は、各節の「ローディング」の表にある。

**プロジェクトの一覧 → プロジェクトのリンク**

| | 押した直後 | 途中 | 中身が出る |
| --- | --- | --- | --- |
| Next.js | URL が変わり、ログイン後の枠 +「プロジェクトを読み込み中…」+「タスクを読み込み中…」（〜115ms） | | 1.6 秒（ヘッダーとタスクの一覧が並ぶ。get-session は動かない） |
| TanStack Start | URL は変わるが、前の画面のまま（ホバーのプリロードなしで押した） | 1.6 秒で `pendingComponent`（枠 +「プロジェクトを読み込み中…」） | 3.1 秒（`beforeLoad` の get-session → loader が並ぶ） |
| React Router | 前の画面を薄くして「読み込み中…」（URL は変わらない） | | 3.1 秒（middleware の get-session → loader が並ぶ）。URL もこのとき変わる |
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

React の 3 つは、この遷移の時間は測っていない。Next.js は本文とコメントを別の `<Suspense>` にしていて、本文が先に出てコメントが後から流れてくる。TanStack Start と React Router は、タスクの詳細の loader がタスクとコメントを `Promise.all` で同時に取り、そろってから切り替わる。

どのアプリも、一覧 ↔ 詳細の遷移でヘッダーは描き直されず、ヘッダーの API も呼ばれなかった（Nuxt・SolidStart・SvelteKit・Angular は、ヘッダーの要素に印を付けて作り直されないことも確かめた）。

`API_FAILURE_RATE=0.3` で `/projects/1/tasks/1` を開き直すと、次のようになった。

| | ヘッダーの失敗 | タスク・コメントの失敗 | ログインの確かめ（get-session）の失敗 |
| --- | --- | --- | --- |
| Next.js | `(authed)/error.tsx`（枠は残り、中身がエラー） | `projects/[projectId]/error.tsx`（枠とヘッダーは残り、中身がエラー。「もう一度」で戻る） | `app/error.tsx`（枠ごとエラーと「もう一度」） |
| TanStack Start | `$projectId.tsx` の `errorComponent`（枠は残る） | 子のルートの `errorComponent`（ヘッダーは残る。「もう一度」で戻る） | `_authed` の `errorComponent` |
| React Router | `project.tsx` の `ErrorBoundary`（503） | `task.tsx` の `ErrorBoundary`（ヘッダーは残る、503） | `root.tsx` の `ErrorBoundary`（500） |
| Nuxt | ページの中にエラーと「もう一度」 | ヘッダーは残してエラーと「もう一度」 | error.vue（502） |
| SolidStart | ヘッダーの境界にエラーと「もう一度」 | ヘッダーは残して、それぞれの境界にエラーと「もう一度」 | app.tsx の境界（500） |
| SvelteKit | `routes/+error.svelte`（503） | タスク: `projects/[projectId=id]/+error.svelte`（503、ヘッダーは残る）。コメント: `{:catch}` にエラーと「もう一度」（200） | `routes/+error.svelte`（503） |
| Angular | ヘッダーの所にエラーと「もう一度」 | ヘッダーは残してエラーと「もう一度」 | エラーの画面（503、URL はそのまま） |

「もう一度」を押すと、どれも成功するまで取り直せた（SolidStart は `createAsync` を境界の内側に移した後。React の 3 つでブラウザで押して確かめたのは Next.js と TanStack Start のタスク・コメントの失敗）。Nuxt の get-session の失敗は `API_FAILURE_RATE=1` で、Angular のヘッダーとタスクの失敗はテスト（`routing.spec.ts`）で確かめた（この 10 回では起きなかった）。

## 違いと理由

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ルートの木 | ディレクトリ | ファイル → 生成された木 | `routes.ts` の表 | `pages/` のファイル | `routes/` のファイル | `routes/` のフォルダ | `app.routes.ts` の表 |
| ネストしたレイアウト | フォルダの `layout.tsx` + `children` | 親のファイルと同じ名前のフォルダ + `<Outlet />` | `route(path, file, [子])` + `<Outlet />` | `[id].vue` + `[id]/` + `<NuxtPage />` | `[id].tsx` + `[id]/` + `props.children` | `+layout.svelte` + `{@render children()}` | `children` + `<router-outlet />` |
| ログイン後の枠 | ルートグループ `(authed)/layout.tsx` | pathless `_authed.tsx` | `layout("routes/authed.tsx", [...])` | `layouts/default.vue`（URL の木とは別） | ルートグループ `(authed).tsx` | ルートのレイアウト（`(group)` も使える） | `path: ''` の親ルート |
| ログインの確かめ | proxy（Cookie）+ API の 401。遷移でレイアウトは再実行しない | `beforeLoad`（遷移のたび、loader の前に直列） | `middleware`（遷移のたび、loader の前に直列） | ルートミドルウェア `auth`（遷移のたび、ページのデータの前） | `(authed).tsx` の `getUser`（ほかの `preload` と並ぶ） | `hooks.server.ts` の get-session → 各 `load` の `requireUser`（遷移のたび、`load` の前に直列） | `authGuard`（枠に入るときに 1 回。子の間の遷移では動かない） |
| データを取るのは | Server Component | ルーター（`loader` → サーバー関数） | ルーター（`loader`） | ページ（`await useFetch`） | ルーター（`preload`）→ 部品が受ける | ルーター（`load`） | 部品（`httpResource`） |
| ローディング | `loading.tsx`（`<Suspense>`）。押した瞬間に fallback | `pendingComponent`。1 秒たってから | `useNavigation()` を自分で出す。前の画面のまま | 前の画面のまま + `<NuxtLoadingIndicator>` | 前の画面のまま（`useIsRouting()` を自分で出す） | 前の画面のまま（`navigating` を自分で出す） | 部品の `isLoading()` |
| URL が変わるのは | 押した瞬間 | 押した瞬間 | 読み終わってから | ミドルウェアの後（ページのデータの前） | 読み終わってから | 読み終わってから | チャンクを読んだら（データの前） |
| ヘッダーとタスクの一覧 | 並ぶ（別の `<Suspense>`） | 並ぶ（loader は並列） | 並ぶ（loader は並列） | **直列**（親の `await` の後に子） | 並ぶ | 並ぶ | 並ぶ（outlet を外に出したとき） |
| エラー | `error.tsx`（Client Component） | `errorComponent` | `ErrorBoundary` | 値（`error`）を見て出す。投げれば `error.vue` | `<ErrorBoundary>` | `+error.svelte` | 値（`error()`）を見て出す |
| 404 | `notFound()` → `not-found.tsx` | `notFound()` → `notFoundComponent` | `data(..., { status: 404 })` → `ErrorBoundary` | `createError({ status: 404, fatal: true })` → `error.vue` | `null` を返して `<HttpStatusCode code={404}>` | `error(404)` → `+error.svelte` | 部品が出し分け + `RESPONSE_INIT` |
| 404 の HTTP ステータス | 200（`<Suspense>` の中で流し始めた後。どこにも合わない URL だけ 404） | 404 | 404 | 404 | 流し始める前なら 404 | 404 | 404 |
| エラー（503）の HTTP ステータス | 200（流し始めた後） | 500 | 503（投げた `data()` のステータス） | `error.vue` なら 503、ページの中に出したら 200 | get-session の失敗（`app.tsx` の境界）は 500 | 503（ストリーミングしたコメントは 200） | 部品の中に出したら 200、ガードの失敗は 503 |
| パラメータ | `string`（`PageProps` で型は付く） | `params.parse` で `number` に。`<Link>` も型で確かめる | `string`（typegen で型は付く） | `string`、`validate` で弾く | `string`、`matchFilters` で弾く | matcher で `number` に。`resolve()` で型を確かめる | `string` → `input()` の `transform` |

- **Next.js** は、画面を Server Components の木として**サーバーで**組み立て、`<Suspense>` の切れ目ごとに流す。だからローディングは「サーバーがまだ流していない部分の fallback」で、ファイル（`loading.tsx`）として木に埋め込める。エラーと 404 も木の中の境界で、ファイルの置き場所が「どこまで差し替えるか」を決める。代わりに、流し始めた後はステータスを変えられない
- **TanStack Start** は、**ブラウザのルーター**が主役。遷移を「`beforeLoad` を直列 → loader を並列 → 描く」という手順として持ち、ローディングは「その手順が `pendingMs` を超えたら出すもの」。型のある木を生成しているので、URL のパラメータを `parse` した型が子のルートと `<Link>` まで伝わる。React の 3 つの中で、URL を型として扱えるのはこれだけ
- **React Router** は、遷移を「**HTTP のリクエスト 1 回**」として扱う。`.data` のリクエストに middleware と loader が応え、そろったら画面と URL を切り替える。ローディングはその「リクエスト中」の状態で、UI はアプリが決める。エラーは HTTP のレスポンス（`data()` のステータス）で表し、SSR のステータスもそのまま。Go の `http.Handler` の感覚に一番近い
- 守り方の違いも、この「遷移とは何か」から来る。React Router と TanStack は遷移のたびにサーバー（`.data` / サーバー関数の RPC）を通るので、そこでログインを確かめる。Next.js はレイアウトを遷移で描き直さないので、レイアウトでの確かめは最初の 1 回で、以降は proxy と API の 401 に任せる
- **データを取るのが「ルーター」か「部品」か**で、ローディングの見え方が二つに分かれる。ルーターが取る（SolidStart・SvelteKit・React Router・TanStack）と、遷移は「データがそろったら切り替える」ものになり、前の画面を残したまま待つ。部品が取る（Angular・Nuxt の `lazy`）と、遷移はすぐ終わり、部品が自分で「読み込み中…」を出す。Next.js は部品（Server Component）が取るが、`<Suspense>` の fallback をサーバーから先に送るので、押した瞬間に fallback が出る
- **Nuxt の直列**は、`await useFetch` が「コンポーネントの setup の中」にあるから。子のコンポーネントは親の setup が終わるまで作られないので、子のデータは親の後になる。SolidStart・SvelteKit・React Router は「ルートの木を見て、全部の `preload`/`load`/`loader` を先に同時に呼ぶ」ので、この直列が起きない。Angular も素直に書く（outlet を `@if` の中に置く）と同じ直列になる
- **エラーを例外で受けるか、値で受けるか**。React の 3 つ・SolidStart・SvelteKit は「投げて、木の上のいちばん近い境界で受ける」。Nuxt の `useFetch` と Angular の `httpResource` は失敗を値で返し、テンプレートの `if` で出し分ける。前者は「どこまで差し替えるか」を境界の置き場所で宣言でき、後者は部品ごとに書くが、どこに何が出るかは見たまま
- **404 のステータス**は、「HTML を流し始める前に決まるか」で決まる。全部をそろえてから返す Nuxt・SvelteKit・Angular（と TanStack・React Router の loader）は素直に 404 を返せる。ストリーミングする Next.js・SolidStart は、待つ部分（SolidStart の `deferStream`）を決めないと 200 になる
- **パラメータの型**は、SvelteKit 3 の matcher と TanStack の `params.parse` だけが「URL の時点で数にする」。SvelteKit はさらに `resolve()` でリンクも型で確かめる。他は文字列で受け、使う所で数にする

## テスト

| アプリ | テスト |
| --- | --- |
| `apps/next` | [lib/projects.test.ts](../apps/next/lib/projects.test.ts)（API の 401・403・404・503 をどの道に振り分けるか。`next/navigation` を `vi.mock`）・[views.test.tsx](<../apps/next/app/(authed)/projects/[projectId]/views.test.tsx>)（部品の描画） |
| `apps/tanstack` | [src/server/projects.test.ts](../apps/tanstack/src/server/projects.test.ts)（サーバー関数が `notFound`・`redirect`・`Error` を投げ分ける）・[-$projectId.test.ts](../apps/tanstack/src/routes/_authed/projects/-$projectId.test.ts)（`params.parse`）・[src/components/views.test.tsx](../apps/tanstack/src/components/views.test.tsx)（`<Link>` の href。小さなルーターの中で描く） |
| `apps/react-router` | [app/routes/projects.test.ts](../apps/react-router/app/routes/projects.test.ts)（loader をそのまま呼ぶ）・[app/routes/auth.test.ts](../apps/react-router/app/routes/auth.test.ts)（middleware）・[app/components/route-error-view.test.tsx](../apps/react-router/app/components/route-error-view.test.tsx)（`createRoutesStub` で、loader が投げたものを `ErrorBoundary` が描く） |
| `apps/nuxt` | [test/nuxt/routing.test.ts](../apps/nuxt/test/nuxt/routing.test.ts)（`parseId`、ページを `renderSuspended` で描き `registerEndpoint` でサーバールートを差し替える。親のページの `<NuxtPage>` はスタブにする。503 →「もう一度」で取り直す、コメントだけの失敗） |
| `apps/solid` | [src/lib/projects.test.ts](../apps/solid/src/lib/projects.test.ts)（`query` が 404・403 を `null`、503 を例外に振り分ける）・[src/components/views.test.tsx](../apps/solid/src/components/views.test.tsx)（`<A>` の href。`MemoryRouter` の中で描く） |
| `apps/svelte` | [project.test.ts](<../apps/svelte/src/routes/projects/[projectId=id]/project.test.ts>)（matcher、レイアウトとページの `load` をそのまま呼ぶ。404・403・503・401・get-session の失敗、コメントが `Promise` で返る）・[page.svelte.test.ts](<../apps/svelte/src/routes/projects/[projectId=id]/page.svelte.test.ts>)（タスクの一覧の描画） |
| `apps/angular` | [src/app/routing.spec.ts](../apps/angular/src/app/routing.spec.ts)（アプリと同じルートと設定で `RouterTestingHarness`。`canMatch`、ヘッダーとタスクの一覧が並んで取られる、404、別のプロジェクトのタスク、「もう一度」、ガードの失敗） |

- `<Link>` はルーターの中でしか描けないので、TanStack は `createRouter` + `createMemoryHistory`、React Router は `createRoutesStub` で包んで描いている。Next.js の `<Link>` はルーターなしでも描ける
- `@solidjs/testing-library` の `location` オプションは、Solid Router 1.0 では子をルートとして渡さないので使えず（`<A>` が「Route の中でしか使えない」と投げる）、`MemoryRouter` + `<Route path="*">` で包む関数を書いた
- Nuxt のページのテストでは、`route` に渡した URL への遷移で、ページのミドルウェア（`auth`）も動く。`/api/session` も `registerEndpoint` で差し替える
- ローディングとエラーの見え方（上の表）は、ブラウザ（Playwright の Chromium）で `API_DELAY_MS`・`API_FAILURE_RATE` を付けた API を相手に確かめた。E2E のテストは [11 章](11-testing.md)（ログインからログアウトまでのシナリオ。ローディングとエラーの見え方は E2E にしていない）

## 読むファイル

- Next.js: [app/(authed)/layout.tsx](<../apps/next/app/(authed)/layout.tsx>)・[app/(authed)/projects/[projectId]/layout.tsx](<../apps/next/app/(authed)/projects/[projectId]/layout.tsx>)・[page.tsx](<../apps/next/app/(authed)/projects/[projectId]/page.tsx>)・[loading.tsx](<../apps/next/app/(authed)/projects/[projectId]/loading.tsx>)・[error.tsx](<../apps/next/app/(authed)/projects/[projectId]/error.tsx>)・[not-found.tsx](<../apps/next/app/(authed)/projects/[projectId]/not-found.tsx>)・[tasks/[taskId]/page.tsx](<../apps/next/app/(authed)/projects/[projectId]/tasks/[taskId]/page.tsx>)・[app/not-found.tsx](../apps/next/app/not-found.tsx)・[app/error.tsx](../apps/next/app/error.tsx)・[lib/projects.ts](../apps/next/lib/projects.ts)
- TanStack Start: [src/routes/\_authed.tsx](../apps/tanstack/src/routes/_authed.tsx)・[src/routes/\_authed/projects/$projectId.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId.tsx)・[$projectId/index.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/index.tsx)・[$projectId/tasks/$taskId.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/tasks/$taskId.tsx)・[src/routes/\_\_root.tsx](../apps/tanstack/src/routes/__root.tsx)・[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)・[src/components/RouteStatus.tsx](../apps/tanstack/src/components/RouteStatus.tsx)
- React Router: [app/routes.ts](../apps/react-router/app/routes.ts)・[app/routes/authed.tsx](../apps/react-router/app/routes/authed.tsx)・[app/routes/project.tsx](../apps/react-router/app/routes/project.tsx)・[app/routes/project-tasks.tsx](../apps/react-router/app/routes/project-tasks.tsx)・[app/routes/task.tsx](../apps/react-router/app/routes/task.tsx)・[app/lib/api.server.ts](../apps/react-router/app/lib/api.server.ts)・[app/components/route-error-view.tsx](../apps/react-router/app/components/route-error-view.tsx)・[app/context.ts](../apps/react-router/app/context.ts)・[app/root.tsx](../apps/react-router/app/root.tsx)
- Nuxt: [app/app.vue](../apps/nuxt/app/app.vue)・[app/layouts/default.vue](../apps/nuxt/app/layouts/default.vue)・[app/error.vue](../apps/nuxt/app/error.vue)・[pages/projects/[projectId].vue](<../apps/nuxt/app/pages/projects/[projectId].vue>)・[[projectId]/index.vue](<../apps/nuxt/app/pages/projects/[projectId]/index.vue>)・[[projectId]/tasks/[taskId]/index.vue](<../apps/nuxt/app/pages/projects/[projectId]/tasks/[taskId]/index.vue>)・[app/utils/api-error.ts](../apps/nuxt/app/utils/api-error.ts)・[server/utils/api.ts](../apps/nuxt/server/utils/api.ts)
- SolidStart: [src/app.tsx](../apps/solid/src/app.tsx)・[src/routes/(authed).tsx](<../apps/solid/src/routes/(authed).tsx>)・[(authed)/projects/[projectId].tsx](<../apps/solid/src/routes/(authed)/projects/[projectId].tsx>)・[[projectId]/index.tsx](<../apps/solid/src/routes/(authed)/projects/[projectId]/index.tsx>)・[[projectId]/tasks/[taskId]/index.tsx](<../apps/solid/src/routes/(authed)/projects/[projectId]/tasks/[taskId]/index.tsx>)・[src/routes/[...404].tsx](<../apps/solid/src/routes/[...404].tsx>)・[src/lib/projects.ts](../apps/solid/src/lib/projects.ts)・[src/components/NotFound.tsx](../apps/solid/src/components/NotFound.tsx)
- SvelteKit: [src/params.ts](../apps/svelte/src/params.ts)・[src/routes/+layout.svelte](../apps/svelte/src/routes/+layout.svelte)・[src/routes/+error.svelte](../apps/svelte/src/routes/+error.svelte)・[projects/[projectId=id]/+layout.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/+layout.server.ts>)・[+error.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/+error.svelte>)・[tasks/[taskId=id]/+page.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.server.ts>)・[+page.svelte](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.svelte>)・[src/lib/server/api.ts](../apps/svelte/src/lib/server/api.ts)・[src/hooks.server.ts](../apps/svelte/src/hooks.server.ts)
- Angular: [app.routes.ts](../apps/angular/src/app/app.routes.ts)・[app.config.ts](../apps/angular/src/app/app.config.ts)・[id-param.ts](../apps/angular/src/app/id-param.ts)・[authed-layout/](../apps/angular/src/app/authed-layout)・[project/project-layout.ts](../apps/angular/src/app/project/project-layout.ts)・[project-layout.html](../apps/angular/src/app/project/project-layout.html)・[project/task-detail.html](../apps/angular/src/app/project/task-detail.html)・[not-found/not-found-message.ts](../apps/angular/src/app/not-found/not-found-message.ts)・[navigation-error/navigation-error.ts](../apps/angular/src/app/navigation-error/navigation-error.ts)
- 公式のドキュメント（React の 3 つ）: Next.js は `apps/next/node_modules/next/dist/docs/app/` の `api-reference/file-conventions/`（`layout.md`・`loading.md`・`error.md`・`not-found.md`・`dynamic-routes.md`）と `getting-started/error-handling.md`・`getting-started/caching.md`。TanStack は [Data Loading](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading)・[Not Found Errors](https://tanstack.com/router/latest/docs/framework/react/guide/not-found-errors)・[Path Params](https://tanstack.com/router/latest/docs/framework/react/guide/path-params)・[Server Functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions)。React Router は `apps/react-router/node_modules/react-router/docs/` の `how-to/middleware.md`・`how-to/error-boundary.md`・`start/framework/pending-ui.md`・`start/framework/routing.md`
- 公式のドキュメント（4 つ）: [Nuxt: pages](https://nuxt.com/docs/4.x/directory-structure/app/pages)・[Nuxt: Error Handling](https://nuxt.com/docs/4.x/getting-started/error-handling)・[Nuxt: useFetch](https://nuxt.com/docs/4.x/api/composables/use-fetch)・[Solid Router の README](https://github.com/solidjs/solid-router)・公式テンプレート（`solidjs/templates` の `solid-start-v2/basic` の `[...404].tsx`）・[SvelteKit: Loading data](https://svelte.dev/docs/kit/load)・[Advanced routing](https://svelte.dev/docs/kit/advanced-routing)・[$app/state](https://svelte.dev/docs/kit/$app-state)・[Migrating to SvelteKit v3](https://svelte.dev/docs/kit/migrating-to-sveltekit-3)・[Angular: Define routes](https://angular.dev/guide/routing/define-routes)・[Route loading strategies](https://angular.dev/guide/routing/loading-strategies)・[Deferred loading with @defer](https://angular.dev/guide/templates/defer)・[Angular: SSR](https://angular.dev/guide/ssr)。Nuxt と Angular は、インストールした版の型定義（`nuxt/dist/pages/runtime/composables.d.ts` の `validate`、`@angular/router` の `withComponentInputBinding`・`withNavigationErrorHandler`）も読んだ
