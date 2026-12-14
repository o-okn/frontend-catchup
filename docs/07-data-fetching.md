# 07. データ取得とキャッシュ・URL の検索パラメータ

いまは React の 3 アプリ（Next.js・TanStack Start・React Router）の節だけで、Nuxt・SolidStart・SvelteKit・Angular の節は別の PR で足す。画面の木とローディング・エラーの出し方は [06 章](06-routing-and-layout.md)、ログインの確かめ方は [05 章](05-login.md)。

## やりたいこと

プロジェクトの詳細（`/projects/:projectId`）のタスクの一覧に、次を付ける。

- 絞り込み: ステータス・担当者（プロジェクトのメンバー）・キーワード（タイトルと本文の部分一致）
- 並べ替え: 作成日・更新日・期限・優先度・タイトル × 昇順・降順
- ページ送り: 1 ページ 10 件（API の既定の 20 件だとシードのデータで 2 ページ目ができないため）

絞り込みの状態は **URL の検索パラメータ** に持つ。URL を共有・再読み込み・戻るをしても同じ一覧が出るようにするため。

```
/projects/1?status=doing&q=お知らせ&sort=dueAt&order=asc&page=2
```

| パラメータ | 値 | URL にないとき |
| --- | --- | --- |
| `status` | `todo` / `doing` / `done` | すべて |
| `assigneeId` | ユーザー ID | すべて |
| `q` | 100 文字まで | なし |
| `sort` | `createdAt` / `updatedAt` / `dueAt` / `priority` / `title` | `createdAt` |
| `order` | `asc` | `desc` |
| `page` | 2 以上の整数 | 1 |

API（`GET /api/projects/:projectId/tasks`）はこの絞り込み・並べ替え・ページを受け付ける（[00 章](00-overview.md)）。画面の側でやることは、次の 5 つ。

1. **URL を読んで型の付いた値にする**: 知らない値（`?status=archived`、`?page=abc`）は捨てて既定に戻す。そのまま API に渡すと 400 になり、手で URL をいじっただけでエラー画面になるため
2. **フォームの操作で URL を変える**: 条件を変えたら 1 ページ目に戻す。既定値は URL に出さない
3. **キーワードの入力はデバウンスする**: 1 文字ごとに API を呼ばず、打ち終わって 300ms 経ってから URL を変える
4. **前のリクエストを取り消す**: 条件を続けて変えたとき、古い条件の結果で新しい条件の画面を上書きしない
5. **ウォーターフォール（直列の取得）を作らない**: 担当者の選択肢（プロジェクトのメンバー）とタスクの一覧を、片方を待ってからもう片方、にしない

そして、取ってきたデータが **どこにキャッシュされるのか** を 3 つで見比べる。

## 素の TS ならこう

フレームワークがないと、上の 5 つを全部自分で書く。

```ts
let controller: AbortController | undefined
let timer: number | undefined

async function render() {
  // 1. URL を読む（知らない値は捨てる）
  const query = parseTaskQuery(new URLSearchParams(location.search))
  // 4. 前のリクエストを取り消す
  controller?.abort()
  controller = new AbortController()
  const res = await fetch(`/api/projects/1/tasks?${toApiQuery(query)}`, {
    credentials: 'include',
    signal: controller.signal,
  })
  drawTaskList(await res.json())
}

form.addEventListener('input', (event) => {
  // 3. デバウンス
  clearTimeout(timer)
  timer = window.setTimeout(() => {
    // 2. URL を変える（文字を打つたびに履歴を増やさないので replaceState）
    history.replaceState(null, '', `?${toSearchString(readForm(form))}`)
    render()
  }, (event.target as HTMLElement).getAttribute('name') === 'q' ? 300 : 0)
})
// 戻る・進むで URL が変わったら描き直す。フォームの中身も URL に合わせる
window.addEventListener('popstate', () => {
  syncForm(form)
  render()
})
```

- ブラウザの `history.replaceState` は `popstate` を起こさないので、URL を変えたら自分で描き直す
- キャッシュはない。同じ条件に戻っても、もう一度 API を呼ぶ。キャッシュしたければ `Map<URL, 結果>` を持ち、いつ捨てるかも自分で決める
- 5 のウォーターフォールは、`Promise.all` で並べて取れば避けられる。ただ画面が部品に分かれると、部品ごとに `await` して直列になりやすい

3 つのフレームワークは、2 と 4 をルーター（遷移）の仕組みに、データの取得とキャッシュを loader や Server Components に任せる。違いは **誰がどこでデータを取り、結果をどこに置くか** にある。

3 つの間で同じにしたこと:

- URL を読む関数（`parseTaskQuery` / `validateTaskSearch`）は、アプリごとに同じ規則で書いた（CLAUDE.md の「共通化のための抽象を作らない」）
- フォームは `<form method="get">`。JS がないときは、ブラウザが普通の GET で送る（空の項目も送られるので、読む側で捨てる）。JS が動いた後は `submit` を止めて、各フレームワークの遷移で URL を変える
- フォームの項目は uncontrolled（`defaultValue`）。変えたときは `new FormData(form)` で今の値を全部読んで URL を作る。controlled（`value` を URL から作る）にすると、遷移が終わって URL が変わるまで、選んだ値が元に戻って見えるため。戻る・進むで URL が変わったときは、`useEffect` でフォームの値を URL に合わせる（入力中の項目は除く）。React Router の公式チュートリアルの検索フォームと同じ形

## Next.js

### URL を読む: ページの `searchParams`（Promise）

`page.tsx` は `searchParams` を Promise で受け取る（`params` と同じ）。`await` してから型の付いた値にする。

```tsx
// apps/next/app/(authed)/projects/[projectId]/page.tsx
export default async function ProjectTasksPage({
  params,
  searchParams,
}: PageProps<"/projects/[projectId]">) {
  const id = parseId((await params).projectId);
  if (id === null) notFound();
  const query = parseTaskQuery(await searchParams);
  const [project, page] = await Promise.all([
    getProject(id),
    getTasks(id, query),
  ]);
  return (
    <TaskFilters members={project.members} query={query}>
      <TaskListView projectId={id} page={page} query={query} />
    </TaskFilters>
  );
}
```

- `searchParams` の値は `string | string[] | undefined`。`?status=a&status=b` なら配列で届くので、先頭を使う（[lib/task-query.ts](../apps/next/lib/task-query.ts)）
- `searchParams` を読むページは、リクエストのたびにサーバーで描く。Cache Components では「URL の検索パラメータ」はリクエストの時にしか分からない値（runtime API）で、`<Suspense>` の中で読む必要がある。このページは同じフォルダの `loading.tsx`（＝ページを包む `<Suspense>`）の中にあるので、そのまま `await` してよい

### ウォーターフォールを作らない: `Promise.all` と `React.cache`

担当者の選択肢にはプロジェクトのメンバーが要る。プロジェクトはレイアウト（ヘッダー）でも取っている。

- ページでも `getProject(id)` を呼ぶが、`getProject` は `React.cache()` で包んであるので、**1 回の描画の中では API を 1 回しか呼ばない**（[lib/projects.ts](../apps/next/lib/projects.ts)、06 章）
- ページの中では `getProject` と `getTasks` を `Promise.all` で並べる。`const project = await getProject(id); const page = await getTasks(...)` と書くと直列になる
- ログインの確かめ（`getCurrentUser`、レイアウトの `<Suspense>` の中）も、同じ描画の中で並んで動く。TanStack Start と React Router との大きな違い（下の「確かめた数字」）

### フォームで URL を変える: Client Component と `router.replace`

絞り込みのフォームは Client Component（[task-filters.tsx](../apps/next/app/(authed)/projects/[projectId]/task-filters.tsx)）。

```tsx
function apply() {
  const values = Object.fromEntries(
    [...new FormData(form)].map(([key, value]) => [key, String(value)]),
  );
  const next = toSearchString({ ...parseTaskQuery(values), page: undefined });
  startTransition(() => {
    router.replace(`${pathname}${next}`, { scroll: false });
  });
}
```

- URL が変わると、Next.js はそのページ（Server Component）を **サーバーでもう一度描き**、結果（RSC Payload）をブラウザに送る。ブラウザでデータを取るコードはない
- `startTransition` の中で遷移させると、新しい結果が届くまで前の画面が残る。`isPending` で一覧を薄くする。一覧（Server Component が描いたもの）は `children` として受け取り、Client Component はそれを包むだけにした（Client Component の中に Server Component を入れる書き方）
- キーワードは `setTimeout` で 300ms のデバウンス。Next.js にデバウンスの仕組みはない
- **前のリクエストの取り消し**: 新しい遷移が始まると、ルーターは前の RSC のリクエストを取り消す（ブラウザで `net::ERR_ABORTED` を確かめた）。サーバーの描画と API への fetch がそこで止まるかは確かめていない（Server Components の中の `fetch` に渡す `signal` はない）
- ページ送りは `<Link href="/projects/1?status=doing&page=2" scroll={false}>`
- `next/form` の `<Form>` も検索のフォーム向けの部品だが、空の項目もそのまま URL に入る。選んだらすぐ変える・既定値を URL に出さない、をするには結局 `onSubmit` を書くことになるので、`router.replace` を直接呼んだ

### キャッシュ: タスクの一覧はキャッシュしない

Next.js 16 の Cache Components（`cacheComponents: true`、create-next-app の既定）では、**何もしなければキャッシュしない**。キャッシュしたいところに `use cache` を書く（同梱のドキュメント `node_modules/next/dist/docs/app/getting-started/caching.md`）。14 までの「`fetch` を既定でキャッシュする」とは考え方が逆になっている。

キャッシュの置き場所は 3 つある（同じ章の「Where cached content is stored」）。

| 書き方 | 置き場所 | このアプリで使えるか |
| --- | --- | --- |
| `'use cache'` | サーバーのメモリ（既定）。全員で共有 | `cookies()`・`headers()`・`searchParams` を中で読めない。Cookie を引数で渡せばキーに入るが、ユーザーごとのデータをサーバーのメモリに持つことになる |
| `'use cache: remote'` | Redis などのキャッシュハンドラー | 同上 |
| `'use cache: private'` | **ブラウザのメモリだけ**（サーバーには残さない）。`cookies()` などを中で読める | 使える。`cacheLife({ stale })` の間はブラウザで使い回す（最低 30 秒） |

タスクの一覧は、ユーザーごと（API が Cookie で判断する）で、#12 で作成・編集が入ると変わる。いまはキャッシュせず、毎回 API を呼ぶことにした。`'use cache: private'` を付ければ「同じ条件に 30 秒以内に戻ったら API を呼ばない」ができるが、次の理由で入れていない。

- キャッシュした関数の中で投げた例外は、境界をまたぐと作り直されて、`redirect()`・`notFound()` などの特別な例外かどうかが残らない（ドキュメントの「Thrown errors」）。ドキュメントは「想定内の失敗は値で返して、呼んだ側で分岐する」を勧めているので、401・404 の扱いを書き直すことになる
- 作成・編集の後に消す（`updateTag` など）仕組みも一緒に要る。#12 で書き込みが入るときにまとめて判断する

キャッシュしなくても、ブラウザには **Client Cache**（ルーターが持つ RSC Payload のキャッシュ）がある。ページは既定ではキャッシュされないが、**戻る・進むでは使い回す**（ドキュメントの用語集の Client Cache）。ページ送りで 2 ページ目へ進んでから戻ると、API を呼ばずにすぐ 1 ページ目が出る（下の「確かめた数字」）。ログイン・ログアウトの Server Action が `cookies().set()` を呼ぶと、この Client Cache は消える（同じく用語集）。

### JS なしでは一覧が見えない

`<form method="get">` は JS なしでも送れる。ただ、一覧は `loading.tsx`（`<Suspense>`）の中でストリーミングされ、後から届いた HTML を `<script>` で差し込んで見せる。JS が動かないと差し込まれないので、**JS なしではフォームも一覧も見えない**（Playwright で JS を切って確かめた）。TanStack Start と React Router は、loader を待ってから HTML を返すので、JS なしでも見える。

## TanStack Start

### URL を読む: `validateSearch` で型を付ける

ルートに `validateSearch` を書くと、URL の検索パラメータがその型になる。`Route.useSearch()` も、`<Link search>` も、`navigate({ search })` も、この型で型検査される。

```tsx
// apps/tanstack/src/routes/_authed/projects/$projectId/index.tsx
export const Route = createFileRoute('/_authed/projects/$projectId/')({
  validateSearch: validateTaskSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps, abortController }) =>
    getTasks({
      data: { projectId: params.projectId, search: deps },
      signal: abortController.signal,
    }),
  // ...
})
```

- TanStack Router は検索パラメータを **JSON として** 読み書きする。`?page=2` は数の `2` で届く（[lib/task-search.ts](../apps/tanstack/src/lib/task-search.ts)）。Next.js と React Router は文字列
- `validateSearch` は自分で書いた関数にした。Zod などのスキーマも渡せるが、依存を足さないため
- 型の付いた値を返すので、検索パラメータを読むところで `as` や `Number()` が要らない。06 章の `params.parse` と同じ考え方（URL の時点で型にする）

### loader が動き直す条件: `loaderDeps`

TanStack Router の loader の結果は、ルーターがブラウザのメモリにキャッシュする。キャッシュのキーは「ルート + パスのパラメータ + `loaderDeps` が返したもの」。

- `loaderDeps` に検索パラメータを返すと、それが変わったときに loader が動き直し、条件ごとに別のキャッシュになる
- 返さないと、検索パラメータが変わっても loader は動かない（キャッシュのキーが同じなので）。公式ガイド（Data Loading）は「loader が使うものだけを返す」を勧めている。この一覧は検索パラメータを全部使うので、全部を返した

### ウォーターフォールを作らない: 親の loader の結果を使う

担当者の選択肢（メンバー）は、親（`$projectId.tsx`）の loader の結果を `getRouteApi('/_authed/projects/$projectId').useLoaderData()` で読む。親と子の loader は並んで動く（06 章）ので、子の loader の中で親の結果を待たない。

### フォームで URL を変える: `navigate({ search })`

```tsx
const navigate = useNavigate({ from: '/projects/$projectId/' })
// ...
void navigate({
  search: { ...next, page: undefined },
  replace: true,
  resetScroll: false,
})
```

- ページ送りは `<Link to="/projects/$projectId" params={{ projectId }} search={(prev) => ({ ...prev, page: page.page + 1 })}>`。今の検索パラメータを関数で受けて、ページだけを変える。`prev` に型が付く
- 遷移を待っている間は `useRouterState({ select: (s) => s.isLoading })` で一覧を薄くする

### 前のリクエストの取り消し: `abortController`

loader は `abortController` を受け取る。公式ガイド（Data Loading）によると「その読み込みが古くなり、ほかに使う人がいなくなったら」止まる。その `signal` をサーバー関数の呼び出し（`getTasks({ data, signal })`）に渡した。サーバー関数の中では、ブラウザからのリクエストの `signal`（`getRequest().signal`）を API の `fetch` に渡した（[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)）。

ただ、条件を続けて変えた実験では、ブラウザでリクエストが取り消されたことは **一度も見えなかった**（下の「確かめた数字」）。追い越された読み込みも、結果は別の条件のキャッシュとして残る（後でその条件に戻れば使える）ので、「使う人がいなくなった」にならないのだと思われる。画面には最後の条件の結果が出る（古い結果で上書きされない）。

### キャッシュ: ルーターのキャッシュ（ブラウザのメモリ）

TanStack Router は、loader の結果を **ブラウザのメモリ** にキャッシュする。既定は次の通り（公式ガイド Data Loading）。

- `staleTime: 0`: 遷移で取った結果はすぐ古いとみなす。古い結果が残っていれば **まずそれを出し、裏で loader を動かし直す**（stale-while-revalidate）
- `gcTime: 5 分`: 使われなくなった結果を 5 分残す
- `preloadStaleTime: 30 秒`: リンクにマウスを載せたとき（`defaultPreload: 'intent'`、create コマンドの既定）に先読みした結果は 30 秒新しいとみなす

同じ条件に戻ったとき、API を待たずに前の結果が出る。ただし、このアプリでは **ログインの確かめ（`_authed` の `beforeLoad` の `getCurrentUser`）が遷移のたびに先に動き、それを待つ** ので、キャッシュがあっても `get-session` 1 回分は待つ（下の「確かめた数字」）。

サーバー側（SSR）でも loader は動くが、サーバーのルーターはリクエストごとに作られるので、サーバーにキャッシュは残らない。

### TanStack Query は入れなかった

issue には「`@tanstack/react-query`（TanStack Start で公式が勧める場合）」とある。勧めているかを公式ドキュメントで確かめ、**勧めてはいない（必要なときに組み合わせるもの）** と判断した。

- TanStack Start の TanStack Query のガイド（2026-09-11 更新）: 「Start は Router の loader で遷移を調整する。TanStack Query はデータ・鮮度・ミューテーションの状態を持てる。**ルートをまたいだクエリのキャッシュ、バックグラウンドの更新、ミューテーションによる無効化が要るときに** 一緒に使う」。入れるなら `@tanstack/react-query` に加えて `@tanstack/react-router-ssr-query`（SSR の受け渡し）も要る
- TanStack Start の「Start vs Next.js」: 「Start は遷移のデータに TanStack Router の loader のキャッシュを使う。別のクエリのキャッシュが要るときは公式の Query の連携も使える」
- TanStack Router の Data Loading のガイド: 「Router のキャッシュは、小〜中規模のアプリの多くに合う」「ルート間でデータをあまり共有しないアプリに向く」「ルートをまたいだキャッシュの共有・重複の排除はない」
- create コマンド（#4）も Query を入れていない（アドオンとして選べるが選んでいない）

この一覧のデータはこのルートでしか使わず、書き込み（#12）もまだない。ルーターのキャッシュで足りる。#12 で「作成・編集の後に、関係する一覧のキャッシュをまとめて消したい」が出てきたら、そこで Query を入れるか判断する。

→ #12（[08 章](08-forms-and-mutations.md#tanstack-query-を入れたusemutation-のためだけ)）で、書き込みの状態を持つためだけに Query を入れた。読むデータは今もルーターのキャッシュが持つ。

## React Router

### URL を読む: loader の `request.url`

loader は Web 標準の `Request` を受け取るので、`new URL(request.url).searchParams` で読む。フォームの GET と同じ形。

```ts
// apps/react-router/app/routes/project-tasks.tsx
export async function loader({ request, params }: Route.LoaderArgs) {
  const projectId = parseId(params.projectId);
  const query = parseTaskQuery(new URL(request.url).searchParams);
  const client = createServerClient(requestCookie(request));
  const res = await client.api.projects[":projectId"].tasks.$get(
    { param: { projectId: String(projectId) }, query: toApiQuery(query) },
    { init: { signal: request.signal } },
  );
  if (res.status !== 200) apiFailure(request, res, "タスク");
  return { projectId, query, page: await res.json() };
}
```

- 型は loader の戻り値から付く（`loaderData.query`）。検索パラメータそのものには型が付かない（`useSearchParams()` は `URLSearchParams`）ので、loader で読んだ値を返して、画面はそれを使った

### フォームで URL を変える: `<Form method="get">` と `useSubmit`

```tsx
<Form ref={formRef} method="get" role="search" onSubmit={...} onChange={...}>
```

- `<Form method="get">` は、JS が動いた後は React Router の遷移として送られ、loader が動き直す。JS なしでは普通の GET のフォーム
- 選んだらすぐ・キーワードはデバウンスして、`useSubmit()` で送る。空の項目と既定値を URL に出さないため、`FormData` そのままではなく、整えた `URLSearchParams` を `submit(params, { method: "get", replace: true, preventScrollReset: true })` に渡した
- 遷移を待っている間は、ログイン後の枠（`authed.tsx`）の `useNavigation()` が「読み込み中…」を出して中身を薄くする（06 章）

### 前のリクエストの取り消し: ルーターが取り消し、`request.signal` を API に渡す

同梱のドキュメント（`docs/explanation/race-conditions.md`）によると、React Router はブラウザと同じく「遷移中に次の遷移が来たら、前のデータのリクエストを取り消して、新しいほうを処理する」。ブラウザで前の `.data` のリクエストが `net::ERR_ABORTED` になることを確かめた。

サーバーでは、loader の `request.signal` を API の `fetch` に渡した。ブラウザが接続を切ったときにこれが止まるかは、サーバーのアダプター次第（確かめていない）。

### 遷移のたびに全部の loader が動く: `shouldRevalidate`

同梱のドキュメント（route-module の `shouldRevalidate`、`how-to/optimize-revalidation.md`）によると、**SSR の framework mode では、既定で遷移のたびに、画面にあるすべての loader が動き直す**（SPA の data mode では「パラメータか検索パラメータが変わったときだけ」）。

そのままだと、絞り込みを変えるたびに、親のプロジェクト（ヘッダー）の loader も API を呼ぶ。06 章の「一覧 ↔ 詳細を行き来してもヘッダーの API を呼び直さない」も、React Router では実は満たしていなかった。プロジェクトのルートに `shouldRevalidate` を足した。

```ts
// apps/react-router/app/routes/project.tsx
export function shouldRevalidate({
  currentUrl, nextUrl, currentParams, nextParams, formMethod, defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (
    (formMethod === undefined || formMethod === "GET") &&
    currentUrl.href !== nextUrl.href &&
    currentParams.projectId === nextParams.projectId
  ) {
    return false;
  }
  return defaultShouldRevalidate;
}
```

- 同じ URL への遷移（エラー画面の「もう一度」の `useRevalidator()`）と、POST など（#12 の作成・編集）は、ドキュメントの勧めどおり `defaultShouldRevalidate` に任せる。いつも `false` を返すと、プロジェクトの読み込みに失敗したときに「もう一度」が効かなくなる
- ログイン後の枠（`authed.tsx`）の loader は API を呼ばない（middleware が入れたユーザーを返すだけ）ので、そのままにした。middleware は `.data` のリクエストのたびに動く

### ウォーターフォールを作らない: `useRouteLoaderData`

担当者の選択肢は、親のルートの loader の結果を `useRouteLoaderData<typeof projectLoader>("routes/project")` で読む。ルートの ID はファイルのパス（拡張子なし）。親と子の loader は並んで動き、ブラウザからは 1 回の `.data` のリクエストにまとまる（single fetch）。

### キャッシュ: ない

React Router は loader の結果をキャッシュしない。遷移のたびに（`shouldRevalidate` で外したものを除き）サーバーの loader が動く。同じ条件に戻っても、もう一度 API を呼ぶ。

- キャッシュしたければ `clientLoader` を書き、自分でブラウザのメモリに持つ（Map や TanStack Query など）。同梱のドキュメント `docs/explanation/state-management.md` は「loader・action・フォームと再検証で同期するので、ブラウザ側のキャッシュはたいてい要らない」「`Cache-Control` でブラウザのキャッシュも使えるが、サーバー側のクエリの最適化やサーバーのキャッシュの方が全員に効く」という立場
- HTTP のキャッシュ（`headers` で `Cache-Control` を返す）も使えるが、ユーザーごとのデータなので使っていない

## キャッシュはどこにあるのか

データの通り道と、キャッシュが置ける場所。実線が今のこのアプリの流れ、【】がキャッシュの置き場所。

```mermaid
flowchart LR
  subgraph Browser[ブラウザ]
    UI[画面]
    NCC["【Next.js の Client Cache】<br/>RSC Payload<br/>戻る・進むで使い回す<br/>use cache: private の結果も置く"]
    TRC["【TanStack Router のキャッシュ】<br/>loader の結果<br/>staleTime 0 / gcTime 5 分"]
    HTTPB["【HTTP キャッシュ】<br/>Cache-Control 次第<br/>（このアプリでは使っていない）"]
  end
  subgraph AppServer[アプリのサーバー（Node.js）]
    RC["【React.cache】<br/>1 回の描画の中だけ<br/>（Next.js の getProject）"]
    UC["【use cache】<br/>サーバーのメモリ・全員で共有<br/>（このアプリでは使っていない）"]
    L[Server Components / loader / サーバー関数]
  end
  API[(API<br/>Hono + SQLite)]
  UI --> NCC --> L
  UI --> TRC --> L
  UI -. React Router はキャッシュなし .-> L
  L --> RC --> API
  L -.-> UC -.-> API
```

| | ブラウザのメモリ | アプリのサーバー | HTTP |
| --- | --- | --- | --- |
| Next.js | Client Cache（RSC Payload）。ページは既定で持たないが、戻る・進むでは使い回す。`use cache: private` の結果は `stale` の間ここに置く | `React.cache` は 1 回の描画の中だけ。`use cache` はサーバーのメモリ（全員で共有）。このアプリでは `React.cache` だけ | 使っていない |
| TanStack Start | ルーターのキャッシュ（loader の結果、`loaderDeps` ごと）。古ければ前の結果を出してから読み直す | なし（SSR のルーターはリクエストごと） | 使っていない |
| React Router | なし（`clientLoader` で自分で持つ） | なし | 使っていない |

Go のバックエンドで言うと、Next.js の `use cache` はプロセスの中の LRU（全員で共有）、`React.cache` はリクエストの `context` に結果を入れておくもの、TanStack Router のキャッシュと Next.js の Client Cache は「ブラウザ側に置いた、ユーザーごとの LRU」に近い。

## 違いと理由

| | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| URL の読み方 | ページの `searchParams`（Promise、文字列） | `validateSearch`（JSON、型付き） | loader の `request.url`（文字列） |
| 型が付くところ | 自分で変換した値 | 検索パラメータそのもの（`useSearch`・`<Link search>`・`navigate`） | loader の戻り値 |
| URL を変える | `router.replace`（Client Component） | `navigate({ search })` | `<Form method="get">` + `useSubmit` |
| 誰がデータを取るか | ページ（Server Component）をサーバーで描き直す | loader → サーバー関数（RPC） | loader（サーバー、`.data` で呼ばれる） |
| 動き直す条件 | URL が変わったらページを描き直す | `loaderDeps` が変わったら | 既定は遷移のたびに全部。`shouldRevalidate` で外す |
| 前のリクエストの取り消し | ルーターが取り消す | `abortController`（今回の実験では取り消しは見えなかった） | ルーターが取り消す。`request.signal` |
| ブラウザのキャッシュ | Client Cache（戻る・進む） | ルーターのキャッシュ（SWR） | なし |
| JS なし | 一覧が見えない（ストリーミング） | 動く | 動く |

- **Next.js は「サーバーで描き直す」**: 絞り込みの変更も、普通の遷移と同じく、ページをサーバーで描いた結果（RSC Payload）を受け取る。ブラウザにデータ取得のコードがない代わりに、ブラウザ側で前の結果を使い回す仕組みは Client Cache（と `use cache: private`）に寄っている
- **TanStack Start は「ブラウザのルーターがデータを持つ」**: 検索パラメータを型付きの状態として扱い、loader の結果をブラウザのキャッシュに持つ。SPA に近い考え方で、SSR は最初の 1 回
- **React Router は「Web 標準に寄せる」**: 検索のフォームは GET のフォーム、loader は `Request` を受ける。キャッシュは持たず、毎回サーバーに聞く。その代わり、どの loader を動かすかを `shouldRevalidate` で細かく決める

## 確かめた数字

API を `API_DELAY_MS=1000`（すべての API を 1 秒遅らせる）で立て、Playwright の Chromium でプロジェクト 1 の一覧を操作した。リクエストの数は、ブラウザからアプリのサーバーへの遷移のデータのリクエスト（Next.js の RSC、TanStack のサーバー関数、React Router の `.data`）。

| 操作 | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| 2 ページ目から「戻る」で 1 ページ目（一度見たページ） | 33ms・0 回 | 1036ms・2 回 | 2082ms・1 回 |
| 「次へ」で 2 ページ目（5 分以内に一度見た） | 1099ms・1 回 | 1072ms・2 回 | 2276ms・1 回 |
| ステータスを選んで 0.3 秒後に別のステータス | 前の RSC が `ERR_ABORTED` | 取り消しなし（送ったのは 3 回） | 前の `.data` が `ERR_ABORTED` |
| 同じく 1.4 秒後に別のステータス | 前の RSC が `ERR_ABORTED` | 取り消しなし（4 回） | 前の `.data` が `ERR_ABORTED` |
| キーワードに 4 文字を 50ms 間隔で打つ（遅延なし） | 1 回 | 2 回（＝遷移 1 回分） | 1 回 |

どの場合も、最後に出るのは最後の条件の結果だった（古い結果で上書きされない）。

- **Next.js** は、戻る・進むなら Client Cache から即座に出る。新しいページでも API 1 回分（1 秒）で出るのは、ログインの確かめ（レイアウトの `getCurrentUser`）とタスクの取得が、同じ描画の中で並んで動くから
- **TanStack Start** は、遷移のたびに `_authed` の `beforeLoad` が `getCurrentUser`（サーバー関数 1 回 = API 1 回）を呼び、それを待ってから loader に進む。キャッシュのあるページは、`beforeLoad` の 1 秒の後すぐに前の結果が出て、loader は裏で動く（2 回目のリクエスト）。キャッシュがなくても 1 秒台なのは、2 ページ目のときも 5 分以内に一度見ていて、キャッシュがあったため
- **React Router** は、`.data` のリクエスト 1 回の中で middleware の `get-session`（1 秒）→ loader（1 秒）と直列に動くので、2 秒かかる。キャッシュはないので、戻るでも同じ
- TanStack と React Router の「ログインの確かめ → データ」の直列は、06 章でも書いたウォーターフォール。直すには「遷移のたびにはサーバーに聞かない（API が 401 を返したらログイン画面へ、で守る）」に変えることになり、ログインの守り方（05 章）の判断を変えるので、この PR では変えていない

## テスト

- URL を読む関数（3 つ）: 既定値は `undefined` にする・知らない値は捨てる・`?status=a&status=b` の扱い・100 文字で切る（[next](../apps/next/lib/task-query.test.ts)・[tanstack](../apps/tanstack/src/lib/task-search.test.ts)・[react-router](../apps/react-router/app/lib/task-query.test.ts)）
- API のクエリになること: `fetch` を差し替えて、送った URL の検索パラメータを確かめる。TanStack はサーバー関数が型どおりでない値を捨てること、React Router と TanStack は `signal` を渡していること
- ページ送りのリンク: 絞り込みを残してページだけを変える。0 件のときの文言
- React Router の `shouldRevalidate`: 同じプロジェクトの中の GET は `false`、別のプロジェクト・同じ URL・POST は既定どおり
- フォームの操作（デバウンス・取り消し・戻る）は単体テストにせず、Playwright で確かめた（E2E は #16）

## 読むファイル

- Next.js
  - [app/(authed)/projects/[projectId]/page.tsx](../apps/next/app/(authed)/projects/[projectId]/page.tsx)
  - [app/(authed)/projects/[projectId]/task-filters.tsx](../apps/next/app/(authed)/projects/[projectId]/task-filters.tsx)
  - [app/(authed)/projects/[projectId]/task-list-view.tsx](../apps/next/app/(authed)/projects/[projectId]/task-list-view.tsx)
  - [lib/task-query.ts](../apps/next/lib/task-query.ts)・[lib/projects.ts](../apps/next/lib/projects.ts)
- TanStack Start
  - [src/routes/_authed/projects/$projectId/index.tsx](../apps/tanstack/src/routes/_authed/projects/$projectId/index.tsx)
  - [src/components/TaskFilters.tsx](../apps/tanstack/src/components/TaskFilters.tsx)・[src/components/TaskListView.tsx](../apps/tanstack/src/components/TaskListView.tsx)
  - [src/lib/task-search.ts](../apps/tanstack/src/lib/task-search.ts)・[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)
- React Router
  - [app/routes/project-tasks.tsx](../apps/react-router/app/routes/project-tasks.tsx)・[app/routes/project.tsx](../apps/react-router/app/routes/project.tsx)
  - [app/components/task-filters.tsx](../apps/react-router/app/components/task-filters.tsx)・[app/components/task-list-view.tsx](../apps/react-router/app/components/task-list-view.tsx)
  - [app/lib/task-query.ts](../apps/react-router/app/lib/task-query.ts)
