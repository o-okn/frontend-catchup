# 07. データ取得とキャッシュ・URL の検索パラメータ

この PR では Nuxt・SolidStart・SvelteKit・Angular の節を書く。React の 3 アプリ（Next.js・TanStack Start・React Router）の節と「キャッシュはどこにあるのか」の図は別の PR（#10）が書いていて、合流のときに 1 つの章にまとめる。下の「違いと理由」の表の React の 3 列は、その PR の実装と docs に合わせた。画面の木とローディング・エラーの出し方は [06 章](06-routing-and-layout.md)、ログインの確かめ方は [05 章](05-login.md)。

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

7 つのアプリで、パラメータの名前・既定値・知らない値の扱いを揃えた（E2E で同じシナリオを流すため）。API（`GET /api/projects/:projectId/tasks`）はこの絞り込み・並べ替え・ページを受け付ける（[00 章](00-overview.md)）。画面の側でやることは、次の 5 つ。

1. **URL を読んで型の付いた値にする**: 知らない値（`?status=archived`、`?page=abc`）は捨てて既定に戻す。そのまま API に渡すと 400 になり、手で URL をいじっただけでエラー画面になるため
2. **フォームの操作で URL を変える**: 条件を変えたら 1 ページ目に戻す。既定値は URL に出さない。履歴は増やさない（replace）し、一番上へスクロールもしない
3. **キーワードの入力はデバウンスする**: 1 文字ごとに API を呼ばず、打ち終わって 300ms 経ってから URL を変える
4. **前のリクエストを取り消す**: 条件を続けて変えたとき、古い条件の結果で新しい条件の画面を上書きしない
5. **ウォーターフォール（直列の取得）を作らない**: 担当者の選択肢（プロジェクトのメンバー）とタスクの一覧を、片方を待ってからもう片方、にしない

そして、取ってきたデータが **どこにキャッシュされるのか** を見比べる。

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

- キャッシュはない。同じ条件に戻っても、もう一度 API を呼ぶ。キャッシュしたければ `Map<URL, 結果>` を持ち、いつ捨てるかも自分で決める
- 5 のウォーターフォールは `Promise.all` で避けられる。ただ画面が部品に分かれると、部品ごとに `await` して直列になりやすい

4 つのフレームワークは、2 をルーターの遷移に、データの取得を「URL が変わったら動き直すもの」（`useFetch`・`query`・`load`・`httpResource`）に任せる。違いは **何が URL の変化を拾い、誰がどこでデータを取り、前の結果をどこに置くか** にある。

4 つで同じにしたこと:

- URL を読む関数（`parseTaskQuery`）は、アプリごとに同じ規則で書いた（CLAUDE.md の「共通化のための抽象を作らない」）。`?status=a&status=b` は先頭を使う
- フォームは `<form method="get">`。JS がないときは、ブラウザが普通の GET で送る（空の項目も送られるので、読む側で捨てる）。JS が動いた後は `submit` を止めて、各フレームワークの遷移で URL を変える。セレクトは選んだらすぐ、キーワードは 300ms のデバウンス
- **キーワードの欄を URL から作り直さない**: 打ち終わって 300ms 後に URL を変え、データがそろって URL（とそこから作った値）が変わるころには、続きを打っているかもしれない。そのとき欄を URL の値で書き換えると、打った文字が消える。そこで欄には「最初の値」だけを渡し、戻る・進む・ページ送りで URL が変わったときに、**フォーカスのない欄だけ** を URL に合わせる。Nuxt 以外の 3 つは React と同じく、DOM の欄の値を直接書き換える。Nuxt はフォームの値をコンポーネントの状態（`v-model`）に持ち、それを合わせる

## Nuxt

### URL を読む: `useRoute().query`

`useRoute().query` は vue-router の `LocationQuery`（値は `string | null | (string | null)[]`）。`computed` で型の付いた値にする。

```ts
// apps/nuxt/app/pages/projects/[projectId]/index.vue
const route = useRoute()
const projectId = computed(() => parseId(route.params.projectId))
const query = computed(() => parseTaskQuery(route.query))

const { data, error, refresh, status } = await useFetch(
  () => `/api/projects/${projectId.value}/tasks`,
  { query: () => toSearchQuery(query.value) },
)
```

- `parseTaskQuery` は [shared/utils/task-query.ts](../apps/nuxt/shared/utils/task-query.ts)。Nuxt 4 の `shared/` に置いたものは、ページ（`app/`）とサーバールート（`server/`）の両方で自動で import される。サーバールート（[server/api/projects/[projectId]/tasks.get.ts](../apps/nuxt/server/api/projects/[projectId]/tasks.get.ts)）は `getQuery(event)` を同じ関数でもう一度確かめてから API に渡す（このルートは誰からでも呼べるため）。1 ページの件数（`perPage=10`）はサーバールートが足す
- 検索パラメータだけが変わる遷移では、ページのコンポーネントは作り直されない（`<NuxtPage>` の key はパスとパラメータから作られ、検索パラメータを含まない）。パスが同じなので、Nuxt の既定の `scrollBehavior` は一番上へスクロールしない

### URL が変わると `useFetch` が取り直す

`useFetch` の `query` に getter（や `computed`）を渡すと、値が変わったときに取り直す（公式の `useFetch` のページ: "When a reactive fetch option is updated it will trigger a refetch"）。インストール済みの 4.7 のソースで次を確かめた。

- `useFetch` の key は URL とオプション（`query` を含む）から作られる。**条件ごとに別の key** になる
- key が変わると、新しい key の `data` の初期値に **前の key の `data` を使う**。取り直している間も前の一覧が残り、`status` が `'pending'` になる。この間は一覧を薄くした（`aria-busy`）
- key が変わると、前の key で取得中のリクエストがあれば、その `signal` を abort してから新しい key で取り始める（同じ key のときは `dedupe: 'cancel'` が既定）。ただしこのアプリでは、条件を続けて変えても、前の遷移はたいていミドルウェア（下）の段階で打ち切られ、`useFetch` まで進まない

### サーバーからブラウザへ: ペイロード

最初の表示（SSR）では、サーバーで `useFetch` が取った結果が HTML の中のペイロード（`nuxtApp.payload`）に入ってブラウザに届く。ハイドレーションのとき、ブラウザの `useFetch` はそれを使い、もう一度は取らない（ブラウザから `/api/projects/1/tasks` へのリクエストが出ないことを確かめた）。

ハイドレーションの後は使わない。`getCachedData` の既定は「ハイドレーション中ならペイロード、それ以外は `nuxtApp.static.data`（`payloadExtraction` のときだけ入る）」なので、**遷移（戻る・進むを含む）のたびに取り直す**。前に見た条件に戻ってもキャッシュはない（下の「確かめた数字」）。

### 担当者の選択肢: `useNuxtData` で親のデータを読む

メンバーは親のページ（[[projectId].vue](../apps/nuxt/app/pages/projects/[projectId].vue)）がもう取っている。親の `useFetch` に `key: () => projectKey(id)` を付け、子は `useNuxtData(projectKey(id))` で同じデータを読む。子でもう一度 `useFetch('/api/projects/1')` を書くと、ハイドレーションの後の遷移では取り直す（上の `getCachedData`）。

### フォームで URL を変える: `router.replace`

[TaskFilters.vue](../apps/nuxt/app/components/TaskFilters.vue) はフォームの値をコンポーネントの状態に持ち（`reactive` + `v-model`）、変えたら `router.replace({ path, query })` を呼ぶ。

```ts
async function apply() {
  clearTimeout(timer)
  const next = parseTaskQuery({ ...fields })
  await router.replace({ path: route.path, query: toSearchQuery({ ...next, page: undefined }) })
}
```

- 最初は `navigateTo(..., { replace: true })` で書いたが、**並べ替えと順を続けて選ぶと 2 つ目が消えた**。`navigateTo` は「ルートミドルウェアの中で呼ばれたら、遷移せずに行き先を返す」（ミドルウェアから `return navigateTo(...)` するための作り。4.7 の `navigateTo` のソース）。1 つ目の遷移の `auth` ミドルウェア（`/api/session` を待っている）の間に 2 つ目を呼ぶと、そのミドルウェアの中とみなされて何も起きない。ボタンなどの操作からの遷移は `useRouter()` の `replace` / `push` にした
- ページ送りは `<NuxtLink :to="{ path, query }">`

### ルートミドルウェアが遷移のたびに動く

検索パラメータだけが変わる遷移でも、ページの `auth` ミドルウェア（[05 章](05-login.md)）が動き、`/api/session`（API の get-session）を待ってから `useFetch` が取り直す。API を 1 秒遅らせると、条件を変えてから 2 秒かかる（get-session → タスクの一覧の直列）。TanStack Start の `beforeLoad`・React Router の middleware と同じ形のウォーターフォール。直すとログインの守り方を変えることになるので、この PR では変えていない。

## SolidStart

### URL を読む: `useSearchParams` と `preload` の `location.query`

```tsx
// apps/solid/src/routes/(authed)/projects/[projectId]/index.tsx
export const route = {
  preload: ({ params, location }) => {
    void getTasks(Number(params.projectId), parseTaskQuery(location.query));
  }
} satisfies RouteDefinition<"/projects/:projectId">;

export default function ProjectTasks(props: RouteSectionProps) {
  const [searchParams] = useSearchParams();
  const query = createMemo(() => parseTaskQuery(searchParams), undefined, {
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b)
  });
  // ...
}

function Tasks(props: { projectId: number; query: TaskQuery }) {
  const page = createAsync(() => getTasks(props.projectId, props.query));
  // ...
}
```

- `useSearchParams()` の値はプロキシ（`Record<string, string | string[]>`）で、読んだキーが変わると読んだところだけが動き直す（シグナル）
- `preload` は検索パラメータだけが変わる遷移でも動き、描画より先に取り始める。部品の `createAsync` は同じ引数で `getTasks` を呼ぶので、`preload` が始めたリクエストをそのまま受け取る（`query` が引数をキーにして重複を省く）

### キャッシュのキー: `query` の引数

`getTasks` は `query(fn, "tasks")` で包んだサーバー関数（`"use server"`）。キャッシュのキーは名前と引数（`tasks[1,{"status":"doing"}]`）なので、**条件ごとに別のキャッシュ** になる。

- サーバー関数はブラウザから RPC で呼ばれ、引数は誰でも作れる。中で `parseTaskQuery` をもう一度通してから API に渡す（[lib/projects.ts](../apps/solid/src/lib/projects.ts)）
- 条件が変わると `createAsync` が新しい Promise を読む。遷移は transition の中で進むので、データがそろうまで **前の一覧が出たまま**（06 章の `useIsRouting()` で薄くなる）

キャッシュの持ち方（`@solidjs/router` 1.0.3 の `query` のソースで確かめた）:

- 使われている間（`createAsync` が読んでいる間）と、取ってから 5 秒の間は、同じキーで呼んでも取り直さない
- 戻る・進む（`intent: "native"`）では、古くても前の結果を使う。使われなくなったキャッシュは 3 分（`CACHE_TIMEOUT`）を過ぎると捨てる
- そのため、2 ページ目から戻ると API を呼ばずに一瞬で前の一覧が出る（下の「確かめた数字」）。プロジェクトのヘッダーの `getProject` は、レイアウトが読み続けているので、条件を変えても呼び直さない

### 担当者の選択肢: 同じ `query` を読む

子のページでも `createAsync(() => getProject(projectId()))` を書く。親のレイアウトが同じキーを読んでいるので、API は呼ばずにその結果を使う。

### フォームで URL を変える: `setSearchParams`

[TaskFilters.tsx](../apps/solid/src/components/TaskFilters.tsx) は `useSearchParams()` の setter を呼ぶ。

```ts
setSearchParams(
  { status: next.status, assigneeId: next.assigneeId, q: next.q, sort: next.sort, order: next.order, page: undefined },
  { replace: true }
);
```

- setter は **今の検索パラメータに混ぜる**。`undefined`・`''`・`null` のキーは消える。全部のキーを渡して、URL を作り直す形にした（混ぜるので、新しいキーは後ろに付く）
- 一番上へのスクロールは setter の既定でしない。ページ送りは `<A href="/projects/1?page=2" noScroll>`

### ログインの確かめも並んで動く

06 章の `(authed).tsx` の `getUser(path)` は、戻り先（パスと検索パラメータ）がキーに入っているので、検索パラメータが変わるたびに呼ばれる。ただ `preload` は全部のルートで同時に動くので、`getUser` と `getTasks` は並ぶ（API を 1 秒遅らせて 1 秒台）。

## SvelteKit

### URL を読む: `load` の `url.searchParams`

```ts
// apps/svelte/src/routes/projects/[projectId=id]/+page.server.ts
export const load: PageServerLoad = async (event) => {
	requireUser(event);
	const query = parseTaskQuery(event.url.searchParams);
	const res = await apiClient(API_URL, event.request).api.projects[':projectId'].tasks.$get({
		param: { projectId: String(event.params.projectId) },
		query: toApiQuery(query)
	});
	if (res.status !== 200) return await throwApiError(res, event.url, 'プロジェクト');
	return { tasks: await res.json(), query };
};
```

`load` が動き直す条件は、SvelteKit が **`load` の中で何を読んだか** で決める（公式の Loading data の「Rerunning load functions」）。

- `url.searchParams.get('status')` を読むと、`status` が変わったときに動き直す。キーごとに見ている（`?x=1&y=1` → `?x=1&y=2` で、`x` だけを読む `load` は動かない）。`parseTaskQuery` は 6 つのキーを `get` で読むので、関係のない検索パラメータ（`?utm=...`）が変わっても動かない
- プロジェクトのレイアウトの `load`（ヘッダー）は検索パラメータを読まないので動かない。ブラウザのリクエストは `/projects/1/__data.json?status=doing&x-sveltekit-invalidated=001` の 1 つで、`001` は「ルートのレイアウト・プロジェクトのレイアウト・ページのうち、ページだけを動かして」という意味。React Router の `shouldRevalidate` を、読んだものから自動で決めている
- `load` が返した `query` をページとフォームが使う（`data.query`）

### `+page.server.ts` と `+page.ts` の違い

SvelteKit の `load` には 2 種類ある。

| | `+page.server.ts`（サーバーの `load`） | `+page.ts`（ユニバーサルな `load`） |
| --- | --- | --- |
| どこで動くか | いつもサーバー。ブラウザでの遷移では `__data.json` で呼ばれる | 最初の表示はサーバー（とハイドレーション）、その後の遷移は **ブラウザ** |
| 使えるもの | `cookies`・`locals`・`request`・秘密の環境変数（`$app/env/private`） | `fetch`・`url`・`params`・`data`（サーバーの `load` の結果） |
| 返せるもの | devalue で送れるもの（JSON・Date・Map など） | 何でも（クラス、コンポーネントも） |
| 公式の使い分け | DB・秘密の値・Cookie を使うとき | 外の API を資格情報なしで呼ぶとき、送れない値を返すとき |

このアプリは `+page.server.ts` だけを使い、`+page.ts` は使っていない。理由は 05 章の形（ブラウザの Cookie を **アプリのサーバーが** API に転送する。API の URL もサーバーだけが知る）を続けるため。`+page.ts` でタスクを取ると、遷移ではブラウザが API を直接呼ぶことになり、Angular と同じく「API の URL をブラウザに渡す」「API の CORS で `credentials` を許す」が要る。代わりに、検索パラメータを変えるたびの通り道は「ブラウザ → アプリのサーバー（`__data.json`）→ API」の 2 段になる。両方を置くと、サーバーの `load` が先に動き、その結果が `+page.ts` の `data` に入る（公式の例は「サーバーで取ったものに、ブラウザでしか作れないものを足す」）。

### `invalidate`: 自分で動き直させる

URL の変化で動き直すのは自動なので、この一覧では `invalidate` を呼んでいない。`invalidate(url)` は「その URL を `fetch` した `load`、または `depends('app:tasks')` で名前を付けた `load` を動き直させる」もの（`$app/navigation`）。#13 の作成・編集の後に一覧を取り直すときに使う。全部を動き直させる `invalidateAll` は、インストール済みの 3.5 の型定義で `refreshAll` に置き換わる予定（`@deprecated Use refreshAll instead`）になっていて、06 章の「もう一度」も `refreshAll()` を使っている。

### フォームで URL を変える: `goto` と `resolve`

```ts
// apps/svelte/src/routes/projects/[projectId=id]/TaskFilters.svelte
const search = toSearchString({ ...next, page: undefined });
void goto(resolve(`/projects/[projectId=id]${search}`, { projectId }), {
	replace: true,
	reset: false
});
```

- SvelteKit 3 の `goto` は `replace`（履歴を置き換える）と `reset: false`（スクロールとフォーカスをそのまま）。2 系の `replaceState`・`noScroll`・`keepFocus` は非推奨になった
- `resolve` はルート ID の後ろに検索パラメータを付けられる（型は `RouteIdWithSearchOrHash`）。create コマンドが入れた ESLint の `svelte/no-navigation-without-resolve` は、`resolve()` の戻り値（`ResolvedPathname`）以外を `goto` や `<a href>` に渡すと怒るので、`toSearchString` の戻り値の型を `` `?${string}` | '' `` にして `resolve` に渡した
- ページ送りのリンクは `<nav data-sveltekit-reset="false">` の中の `<a href>`（属性はリンクの祖先に付けてよい）
- キーワードの欄は `defaultValue`（Svelte 5 の、最初の値だけを入れる書き方）

### 前のリクエストは取り消さない、キャッシュもない

- ブラウザでの遷移の `__data.json` には `signal` が付いていない（3.5 の `load_data` のソース）。続けて条件を変えると両方の応答が届くが、新しい遷移が始まった時点で前の遷移の結果は捨てられ、画面には最後の条件の結果が出る
- `load` の結果をブラウザで覚えておく仕組みはない。戻る・進むでも `load` が動く。リンクにマウスを載せたときの先読み（`data-sveltekit-preload-data="hover"`、create コマンドの `app.html` の既定）だけが、押す前に取っておく仕組み
- サーバーでは `hooks.server.ts` の `handle` が `__data.json` のリクエストのたびに get-session を呼び、それを待ってから `load` が動く（06 章）。API を 1 秒遅らせると 2 秒かかる

## Angular

### URL を読む: 検索パラメータも `input()` に入る

06 章で入れた `withComponentInputBinding()` は、パスのパラメータだけでなく **検索パラメータも同じ名前の `input()` に入れる**（`@angular/router` 22.3 の型定義の説明。URL からなくなると `undefined` になる）。

```ts
// apps/angular/src/app/project/task-list.ts
readonly status = input<string>();
readonly assigneeId = input<string>();
readonly q = input<string>();
readonly sort = input<string>();
readonly order = input<string>();
readonly page = input<string>();

protected readonly query = computed(
  () => parseTaskQuery({ status: this.status(), /* ... */ page: this.page() }),
  { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
);
```

公式のガイド（Read route state）は `ActivatedRoute.queryParams`（Observable）の例が中心で、`input()` で受ける書き方は `withComponentInputBinding` の API の説明にある。`ActivatedRoute` を注入して `toSignal` する書き方もあるが、06 章でパスのパラメータを `input()` で受けたのに合わせた。

### データを取る: `httpResource`

```ts
protected readonly tasks = httpResource<TaskPage>(() => ({
  url: `${this.apiUrl}/api/projects/${this.projectId()}/tasks`,
  params: toApiParams(this.query()),
}));
```

- `resource` と `httpResource` は、インストール済みの 22.3 の型定義で `@publicApi 22.0`（正式）。公式のガイドは `httpResource` を「`HttpClient` のリアクティブな包み。状態と応答をシグナルで返す」と説明し、**データの読み込みに使い、POST・PUT などの書き込みには `HttpClient` を直接使う** ように勧めている。06 章と同じく、コンポーネントが `httpResource` で取る
- 中で読んだシグナル（`projectId()`・`query()`）が変わると取り直す。公式のガイド: 「前のリクエストが終わっていなければ、取り消してから次を出す」。ブラウザで前のリクエストが `net::ERR_ABORTED` になることを確かめた。4 つの中で、取り消しが目に見えるのは Angular だけ（ブラウザが API を直接呼ぶので、取り消しがそのまま API への fetch の取り消しになる）
- `params` は `Record<string, string | number | boolean>` で、`undefined` の値を入れられない。`toApiParams` で `undefined` を落としてから渡す

### 取り直している間の前の一覧: `linkedSignal`

条件が変わって取り直している間、`httpResource` の状態は `'loading'` になり、**`value()` は `undefined` に戻る**（`reload()` のときの `'reloading'` は前の値を残す）。そのままだと条件を変えるたびに一覧が消えて「タスクを読み込み中…」になる。

公式のガイドは、前の値を残す例として `resourceFromSnapshots` を使う書き方を載せているが、`resourceFromSnapshots` は experimental。正式な `linkedSignal`（`@publicApi 20.0`）で、最後に取れた一覧を覚えておくようにした。

```ts
protected readonly shown = linkedSignal<TaskPage | undefined, TaskPage | undefined>({
  source: () => (this.tasks.hasValue() ? this.tasks.value() : undefined),
  computation: (page, previous) =>
    page ?? (this.tasks.isLoading() ? previous?.value : undefined),
});
```

テンプレートは `shown()` を出し、`tasks.isLoading()` の間は薄くする（`aria-busy`）。エラーになったら前の一覧は捨てる。

### 担当者の選択肢: 親のコンポーネントを `inject` する

タスクの一覧は、プロジェクトのレイアウト（[project-layout.ts](../apps/angular/src/app/project/project-layout.ts)）の `<router-outlet />` の中に描かれる。`<router-outlet />` の中のコンポーネントは、外側のコンポーネントを `inject(ProjectLayout)` で受け取れる（DI の木が要素の木に沿うため）。レイアウトの `project`（`httpResource`）を公開して、そのメンバーを使った。API は呼び直さない。

### フォームで URL を変える: `router.navigate([], { queryParams })`

```ts
void this.router.navigate([], {
  relativeTo: this.route,
  queryParams: toQueryParams({ ...next, page: undefined }),
  replaceUrl: true,
});
```

- `queryParamsHandling` を指定しなければ、検索パラメータは置き換え（`'merge'` で混ぜる、`'preserve'` で残す）
- スクロールは、`provideRouter` に `withInMemoryScrolling` を付けていないので、遷移しても動かない
- ページ送りは `<a [routerLink]="[]" [queryParams]="...">`
- デバウンスは `setTimeout`。22 には `debounced()`（シグナルを遅らせて `Resource` にする）があるが experimental なので使っていない
- 欄の最初の値は `[value]`・`[attr.selected]`。`<option>` に `[selected]`（プロパティ）を書くと、サーバーの HTML に `selected` が出ず、JS なしで開くと選ばれていなかった（ブラウザで確かめて直した）。URL が変わったときに欄を合わせるのは `afterRenderEffect`（ブラウザでだけ動く）

### サーバーからブラウザへ、キャッシュ

- 最初の表示（SSR）でサーバーの `httpResource` が取った応答は、`HttpClient` の転送キャッシュ（05 章の `withHttpTransferCacheOptions`）で HTML に入り、ハイドレーションのときに使われる（ブラウザからタスクの一覧のリクエストが出ないことを確かめた）
- その後はキャッシュがない。戻る・進むでも、条件ごとに API を呼ぶ
- ブラウザが API を直接呼び、ガードはログイン後の枠に入るときに 1 回だけ動く（06 章）ので、条件を変えるたびの get-session がない。API を 1 秒遅らせて 1 秒台

## キャッシュはどこにあるのか

React の 3 つを含めた図は #10 の同じ節にある。4 つの分を表にする。

| | ブラウザのメモリ | アプリのサーバー | サーバーからブラウザへの受け渡し |
| --- | --- | --- | --- |
| Nuxt | `useFetch` の key ごとの `data`（`nuxtApp._asyncData`）。ただし遷移のたびに取り直す（`getCachedData` の既定はハイドレーションのときだけ）。取り直している間は前の key の `data` を出す | なし（リクエストごと） | ペイロード（`nuxtApp.payload`） |
| SolidStart | `query` のキャッシュ（キー＝名前と引数）。使われている間と 5 秒は再利用、戻る・進むでは古くても再利用、使われなくなって 3 分で捨てる | なし（リクエストごとの `query` のキャッシュは、同じリクエストの中の重複を省くだけ） | `createAsync` の結果をストリーミングの HTML に入れる（`sharedConfig`） |
| SvelteKit | なし（先読みだけ） | なし | `load` の結果を HTML に入れる（`__data.json` と同じ形） |
| Angular | なし | なし | `HttpClient` の転送キャッシュ（`TransferState`） |

4 つとも、**サーバーにはキャッシュを置いていない**。データはユーザーごと（API が Cookie で判断する）なので、全員で共有するキャッシュには向かない。HTTP のキャッシュ（`Cache-Control`）も使っていない。ブラウザのメモリに置くのは SolidStart だけで、TanStack Start のルーターのキャッシュ（`staleTime 0` で、まず古い結果を出してから読み直す）と Next.js の Client Cache（戻る・進むで使い回す）に近い。

Go のバックエンドで言うと、SolidStart の `query` は「呼び出しの引数をキーにしたプロセス内のキャッシュ」をブラウザに置いたもので、Nuxt のペイロード・Angular の転送キャッシュ・SvelteKit の埋め込みは「サーバーで取った結果をレスポンスに同梱して、クライアントが同じリクエストを出し直さないようにする」仕組み。

## 違いと理由

React の 3 列は #10 の実装と docs に合わせた。

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| URL の読み方 | ページの `searchParams`（Promise、文字列） | `validateSearch`（JSON、型付き） | loader の `request.url`（文字列） | `useRoute().query`（文字列・null・配列） | `useSearchParams()`・`preload` の `location.query`（文字列・配列） | `load` の `url.searchParams` | 検索パラメータも `input()` に入る（文字列） |
| 型が付くところ | 自分で変換した値 | 検索パラメータそのもの | loader の戻り値 | 自分で変換した値（`computed`） | 自分で変換した値（`createMemo`） | `load` の戻り値（`data.query`） | 自分で変換した値（`computed`） |
| URL を変える | `router.replace` | `navigate({ search })` | `<Form method="get">` + `useSubmit` | `router.replace`（`navigateTo` はミドルウェアの最中だと遷移しない） | `setSearchParams`（今の値に混ぜる） | `goto(resolve(...), { replace, reset: false })` | `router.navigate([], { queryParams, replaceUrl })` |
| 誰がデータを取るか | ページ（Server Component）をサーバーで描き直す | loader → サーバー関数（RPC） | loader（サーバー、`.data`） | ページの `useFetch` → アプリのサーバールート → API | `preload` と `createAsync` → `query` のサーバー関数（RPC） | `+page.server.ts` の `load`（`__data.json`） | コンポーネントの `httpResource` → API を直接 |
| 動き直す条件 | URL が変わったらページを描き直す | `loaderDeps` が変わったら | 既定は遷移のたびに全部。`shouldRevalidate` で外す | `useFetch` の `query` の getter が変わったら | `query` の引数が変わったら（`createAsync` が読むシグナル） | `load` の中で読んだキーが変わったら（自動） | `httpResource` の中で読んだシグナルが変わったら |
| 前のリクエストの取り消し | ルーターが取り消す | `abortController`（取り消しは見えなかった） | ルーターが取り消す。`request.signal` | `dedupe: 'cancel'`（見えたのはミドルウェアの段階での打ち切り） | なし（古い結果は捨てる） | なし（古い結果は捨てる） | 取り消す（`ERR_ABORTED` が見えた） |
| ブラウザのキャッシュ | Client Cache（戻る・進む） | ルーターのキャッシュ（SWR） | なし | なし（取り直す間は前の `data` を出す） | `query` のキャッシュ（5 秒・戻る進む） | なし | なし（前の値は `linkedSignal` で自分で残す） |
| 条件を変えるたびのログインの確かめ | 並ぶ（同じ描画の中） | 直列（`beforeLoad`） | 直列（middleware） | 直列（ルートミドルウェア） | 並ぶ（`preload`） | 直列（`handle`） | なし（ガードは枠に入るときだけ） |
| JS なし | 一覧が見えない（ストリーミング） | 動く | 動く | 動く | 動く | 動く | 動く |

- **Nuxt は「リアクティブな値が変わったら取り直す」**: `useFetch` は Vue の `watch` で、URL から作った `computed` が変わったら取り直す。ルーターはデータのことを知らない（ページのコンポーネントは作り直されない）。サーバーとブラウザで同じ `useFetch` が動き、最初の 1 回だけペイロードで受け渡す
- **SolidStart は「ルーターの `preload` で先に取り始め、キーで重ねる」**: 遷移が決まった時点で `preload` が取り始め、部品の `createAsync` は同じキーの Promise を受け取る。キャッシュが「引数のキー」でできているので、ブラウザのキャッシュも自然に条件ごとになる
- **SvelteKit は「`load` が読んだものから、動き直す `load` を決める」**: 開発者は依存を書かない。`url.searchParams.get` を読んだかどうかで、どの `load` を動かすかが決まる（React Router の `shouldRevalidate` を手で書く代わり）。データはいつもサーバーの `load` から来る
- **Angular は「シグナルの依存で取り直す」**: ルーターは URL を `input()` に入れるだけで、データはコンポーネントの `httpResource` がシグナルの依存で取る。ブラウザが API を直接呼ぶ SPA に近い形で、取り消しも HTTP のレベルで起きる。その代わり、条件が変わったときに前の値を残すのは自分で書く

## 確かめた数字

API を `API_DELAY_MS=1000`（すべての API を 1 秒遅らせる）で立て、Playwright の Chromium でプロジェクト 1 の一覧を操作した。時間はリンクを押してから一覧が変わるまで。リクエストは、ブラウザから出たデータのリクエスト（Nuxt はサーバールート、SolidStart はサーバー関数、SvelteKit は `__data.json`、Angular は API）。

| 操作 | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- |
| 「次へ」で 2 ページ目（初めて） | 2142ms（`/api/session` → タスク） | 1083ms（`getUser`・`getTasks` が並ぶ） | 2075ms（`__data.json` 1 回。中で get-session → `load`） | 1092ms（API 1 回） |
| 「戻る」で 1 ページ目（一度見た） | 2077ms | 21ms・0 回（キャッシュ） | 2059ms | 1039ms |
| 「次へ」で 2 ページ目（5 秒以内に一度見た） | 2086ms | 19ms・0 回（キャッシュ） | 2057ms | 1072ms |
| ステータスを選んで 0.3 秒後に別のステータス | 3083ms。`/api/session` 2 回・タスク 1 回（1 つ目の遷移はミドルウェアの段階で打ち切り） | 1360ms。2 組とも最後まで届く | 2367ms。`__data.json` 2 回とも届く | 1369ms。前のリクエストが `ERR_ABORTED` |
| キーワードに 4 文字を 50ms 間隔で打つ | タスク 1 回 | `getTasks` 1 回（`getUser` と 1 組） | `__data.json` 1 回 | API 1 回 |

どの場合も、最後に出るのは最後の条件の結果だった（古い結果で上書きされない）。

- 最初の表示（SSR）の後、ブラウザからタスクの一覧のリクエストは 4 つとも出ない（ペイロード・`sharedConfig`・`load` の埋め込み・転送キャッシュ）。Angular はガードの get-session だけが出る（05 章）
- 検索パラメータを変えても、プロジェクトのヘッダーの API は 4 つとも呼び直さない（Nuxt はページを作り直さない、SolidStart はレイアウトが同じキーを読み続ける、SvelteKit はレイアウトの `load` が検索パラメータを読まない、Angular はレイアウトの `projectId()` が変わらない）
- 2 秒かかる Nuxt と SvelteKit は、ログインの確かめ（get-session）→ タスクの一覧の直列。SolidStart は `preload` で並ぶ。Angular は遷移のたびには確かめない
- ほかに、ページ送り・ステータス・並べ替え・キーワード・担当者を順に操作して、URL・件数・並び順が 4 つで同じになること、キーワードを打っている間にフォーカスと入力が残ること、タスクの詳細へ行って戻るとフォームと一覧が元のまま、戻る（replace なので最初の `/projects/1`）でフォームの中身も空に戻ること、`?status=xxx&page=abc&sort=id&order=up` で既定の 16 件、JS を切って `?q=&status=done&assigneeId=&sort=createdAt&order=desc`（GET のフォームが送る形）で 4 件とフォームの「完了」、を確かめた

## テスト

- URL を読む関数（4 つ）: 既定値は `undefined` にする・知らない値は捨てる・`?status=a&status=b` の扱い・100 文字で切る（[nuxt](../apps/nuxt/test/nuxt/data-fetching.test.ts)・[solid](../apps/solid/src/lib/task-query.test.ts)・[svelte](../apps/svelte/src/lib/task-query.test.ts)・[angular](../apps/angular/src/app/task-query.spec.ts)）
- API に送るクエリ: Nuxt はページがサーバールートに送る検索パラメータ（`registerEndpoint`）、SolidStart はサーバー関数が型どおりでない引数を捨てて `perPage=10` を足すこと、SvelteKit は `load` が API に送るクエリ、Angular はアプリと同じルートと設定で URL から `httpResource` のリクエストまで（`HttpTestingController`）
- ページ送りのリンク（絞り込みを残してページだけを変える）と 0 件の文言（4 つ）
- Angular はフォームでステータスを変えると URL が変わり、取り直している間も前の一覧を薄くして出すこと
- デバウンス・取り消し・戻るは単体テストにせず、Playwright で確かめた（E2E は #16）

## 読むファイル

- Nuxt
  - [app/pages/projects/[projectId]/index.vue](../apps/nuxt/app/pages/projects/[projectId]/index.vue)・[app/components/TaskFilters.vue](../apps/nuxt/app/components/TaskFilters.vue)
  - [shared/utils/task-query.ts](../apps/nuxt/shared/utils/task-query.ts)・[server/api/projects/[projectId]/tasks.get.ts](../apps/nuxt/server/api/projects/[projectId]/tasks.get.ts)
- SolidStart
  - [src/routes/(authed)/projects/[projectId]/index.tsx](../apps/solid/src/routes/(authed)/projects/[projectId]/index.tsx)
  - [src/components/TaskFilters.tsx](../apps/solid/src/components/TaskFilters.tsx)・[src/components/TaskList.tsx](../apps/solid/src/components/TaskList.tsx)
  - [src/lib/task-query.ts](../apps/solid/src/lib/task-query.ts)・[src/lib/projects.ts](../apps/solid/src/lib/projects.ts)
- SvelteKit
  - [src/routes/projects/[projectId=id]/+page.server.ts](../apps/svelte/src/routes/projects/[projectId=id]/+page.server.ts)・[+page.svelte](../apps/svelte/src/routes/projects/[projectId=id]/+page.svelte)・[TaskFilters.svelte](../apps/svelte/src/routes/projects/[projectId=id]/TaskFilters.svelte)
  - [src/lib/task-query.ts](../apps/svelte/src/lib/task-query.ts)
- Angular
  - [src/app/project/task-list.ts](../apps/angular/src/app/project/task-list.ts)・[task-list.html](../apps/angular/src/app/project/task-list.html)
  - [src/app/project/task-filters.ts](../apps/angular/src/app/project/task-filters.ts)・[task-filters.html](../apps/angular/src/app/project/task-filters.html)
  - [src/app/task-query.ts](../apps/angular/src/app/task-query.ts)
