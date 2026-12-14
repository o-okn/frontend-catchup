# 01. フレームワークは何を解いているか（素の TS で書いて困ったこと）

`apps/vanilla` は、フレームワークを使わずに TypeScript と Vite だけで書いた、比較の基準のアプリ。ログイン、プロジェクトの一覧、タスクの一覧（絞り込みつき）、タスクの作成ができる。

この章は、素で書いて**困ったこと**を並べ、それぞれを以降の章でどのフレームワークがどう解くかの地図にする。フレームワークの機能の多くは、ここに並べた困りごとへの答えとして読むと腑に落ちる。

## やりたいこと

- ログインして、プロジェクトの一覧とタスクの一覧を見る。タスクは状態・担当者・キーワードで絞り込め、絞り込みは URL に残る
- タスクを作る。送信中は二重に送れない
- データの取得中は「読み込み中…」、失敗したらメッセージと「再読み込み」を出す

## 動かし方

```sh
pnpm install
pnpm db:migrate && pnpm db:seed
pnpm --filter api dev         # API を :8787 で立てる
pnpm --filter vanilla dev     # http://localhost:3000
```

API の URL は環境変数 `VITE_API_URL` で変えられる（既定は `http://localhost:8787`）。Vite は `VITE_` で始まる環境変数だけをクライアントのコードに埋め込む（`import.meta.env.VITE_API_URL`）。

```sh
PORT=8790 BETTER_AUTH_URL=http://localhost:8790 pnpm --filter api dev
VITE_API_URL=http://localhost:8790 pnpm --filter vanilla dev
```

## 素の TS ならこう（全体の形）

| ファイル | 役割 |
| --- | --- |
| [src/main.ts](../apps/vanilla/src/main.ts)・[src/app.ts](../apps/vanilla/src/app.ts) | 入口。ログインの状態を確かめてからルーターを動かす |
| [src/lib/router.ts](../apps/vanilla/src/lib/router.ts) | History API の自前のルーター |
| [src/lib/dom.ts](../apps/vanilla/src/lib/dom.ts) | `document.createElement` の薄い包み `h()` |
| [src/lib/store.ts](../apps/vanilla/src/lib/store.ts) | 状態の入れ物。変わったら購読者に知らせるだけ |
| [src/lib/list.ts](../apps/vanilla/src/lib/list.ts) | リストの差分更新（キーで要素を使い回す） |
| [src/lib/api.ts](../apps/vanilla/src/lib/api.ts) | 型付きクライアント（`api/client`）とログインの `fetch` |
| [src/pages/](../apps/vanilla/src/pages) | 画面。`login`・`projects` は全部描き直し、`tasks` は変わったところだけ直す |

依存は Vite・TypeScript（`create-vite` が入れるもの）と、`api`（型付きクライアント）、テストの Vitest・happy-dom だけ。

## 困ったこと 1: 状態と画面の同期

### 第 1 版: 全部描き直す

一番素直なのは「状態が変わったら、その状態から画面全体を作り直す」こと。画面は状態の関数、`view(state)` になる。

```ts
// 第 1 版（コミット 0dafda2 の src/pages/tasks.ts）を縮めたもの
const store = createStore<State>({ tasks: { status: 'loading' }, filters, creating: false })

const render = (state: State) => {
  root.replaceChildren(
    h('form', { className: 'filters' }, /* 状態・担当者の select、検索の input */),
    state.tasks.status === 'loading' ? h('p', null, '読み込み中…') : h('ul', null, ...rows),
    h('form', { className: 'create' }, /* タイトルの input、作成ボタン */),
  )
}
store.subscribe(render)
```

書くのは楽で、「どの状態のときにどう見えるか」だけを考えればよい。ところが動かすとすぐ困る。

- **検索欄のフォーカスが消える。** 入力して 300ms 後に絞り込み → 状態が `loading` に変わる → 全部作り直す → さっきまで打っていた `<input>` は捨てられ、新しい `<input>` に変わる。カーソルが消え、続けて打てない
- **作成フォームに書きかけた文字が消える。** 絞り込みを変えて一覧を読み直すと、作成フォームも作り直される
- **スクロール位置・選択中の文字・`<details>` の開閉**など、DOM が持っている状態も全部リセットされる
- 1 文字ごとに数百の要素を作り直すので遅い

回避策は「入力中の値もフォーカスも全部状態に入れる」こと。ログイン画面（[src/pages/login.ts](../apps/vanilla/src/pages/login.ts)）は全部描き直しのままで、送信のときにメールアドレスとパスワードを状態に入れて、描き直した `<input>` に戻している。入力欄が 2 つなら耐えられるが、画面が大きくなるほど「DOM の状態を状態に写す」コードが増える。

### 第 2 版: 変わったところだけ直す

タスクの画面（[src/pages/tasks.ts](../apps/vanilla/src/pages/tasks.ts)）は、要素をページを開いたときに 1 度だけ作り、状態の**どの部分が変わったか**を見て、その部分の要素だけを直すように書き換えた。

```ts
store.subscribe((state, prev) => {
  if (state.project !== prev.project) renderProject(state)
  if (state.tasks !== prev.tasks || state.filters !== prev.filters) renderTasks(state)
  if (state.creating !== prev.creating || state.createError !== prev.createError) renderCreate(state)
})

const renderCreate = ({ creating, createError: message }: State) => {
  createButton.disabled = creating
  setText(createButton, creating ? '作成中…' : '作成')
  createError.hidden = message === null
  setText(createError, message ?? '')
}
```

タスクの行は、[src/lib/list.ts](../apps/vanilla/src/lib/list.ts) の `reconcileList` で、タスクの `id` をキーに要素を使い回す。なくなった行だけを消し、新しい行だけを作り、順番が違う行だけを動かす。

```ts
reconcileList(list, items, {
  key: (task) => task.id,
  create: createTaskRow,   // 新しく出てきたタスクの <li> を作る
  update: updateTaskRow,   // 前からあるタスクの <li> の文字だけを直す
})
```

フォーカスも入力中の値も残るようになった（[src/pages/tasks.test.ts](../apps/vanilla/src/pages/tasks.test.ts) の「入力欄はそのまま」「入力中の値は消えない」のテスト）。その代わりに、次の難しさを全部自分で背負った。

- **画面の形が 2 か所に分かれる。** 「最初に作る」コードと「変わったら直す」コードが別々にあり、片方だけ直すとずれる。第 1 版の `render(state)` は 1 か所だった
- **どの状態がどの要素に効くかを、手で書く。** `state.tasks !== prev.tasks` の対応を書き忘れると、画面が古いまま残る。足しすぎると無駄に直す
- **リストの差分は別のアルゴリズム。** キーで突き合わせ、消す・作る・動かすを正しい順で行う。キーを付け忘れると（インデックスで突き合わせると）、並べ替えたときに別のタスクの行に入力中の値が残るような不具合になる
- **入力欄を状態から書き戻すかどうか。** 検索欄は「打っている最中は DOM が正」とし、開いたときに 1 度だけ URL の値を入れている。状態から毎回書き戻すと、300ms の遅延の間に打った文字を古い値で上書きしてしまう

### 各フレームワークではこう

「全部描き直すように書けて、実際には変わったところだけ直る」を実現するのが、フレームワークの中心の仕事。やり方が大きく 3 つに分かれる。

| やり方 | フレームワーク | 書く人から見ると |
| --- | --- | --- |
| 仮想 DOM の差分 | React（Next.js・TanStack Start・React Router）、Vue（Nuxt） | 第 1 版のように `view(state)` を書く。フレームワークが前回の結果（仮想 DOM）と比べ、違うところだけを本物の DOM に当てる。リストの `key` は `reconcileList` の `key` と同じ役割 |
| シグナル（細かい購読） | Solid（SolidStart）、Angular の signals、Vue のリアクティビティ | どの値をどの DOM が読んでいるかを、実行時に自動で記録する。値が変わると、それを読んでいる DOM だけを直す。第 2 版の「どの状態がどの要素に効くか」の対応表を自動で作っている |
| コンパイラ | Svelte 5（runes） | コンパイル時にテンプレートを解析し、第 2 版のような「最初に作る」コードと「変わったら直す」コードを生成する |

詳しくは [09 章（リアクティビティ）](09-reactivity.md)で、同じ実験のページを 8 つのアプリに置いて比べる。

## 困ったこと 2: イベントの付け外し

全部描き直す版では、要素ごと捨てるのでリスナーも一緒に消える。困るのは、**作り直さないもの**に付けたリスナーと、ページを離れた後に返ってくる非同期の処理。

- ルーターはページを切り替えるたびに `AbortController` を作り直し、前のページの `signal` を `abort()` する。ページは `signal` を `fetch` に渡し、購読の解除やタイマーの後片付けも `signal` の `abort` に登録する
- これを忘れると、ページを離れた後に届いた応答が、もう表示されていない要素を書き換えたり、次のページの状態を上書きしたりする
- 絞り込みを続けて変えたときの「古い応答が新しい結果を上書きする」問題も同じ根っこ。前のリクエストを中断して防いでいる（[src/pages/tasks.ts](../apps/vanilla/src/pages/tasks.ts) の `loadTasks`）

```ts
let tasksRequest: AbortController | null = null
const loadTasks = async () => {
  tasksRequest?.abort()
  const request = new AbortController()
  tasksRequest = request
  const requestSignal = AbortSignal.any([signal, request.signal]) // ページを離れても、新しい絞り込みでも中断
  // ...
}
```

### 各フレームワークではこう

- **コンポーネントの寿命**: React の `useEffect` の後片付けの関数、Vue の `onUnmounted`、Solid の `onCleanup`、Svelte の `$effect` が返す関数、Angular の `DestroyRef`。テンプレートに書いたイベント（`onClick`・`@click`・`on:click` など）は、フレームワークが要素と一緒に付け外しする
- **データ取得の競合**: TanStack Start（TanStack Router）と React Router の loader、Nuxt の `useFetch`、SvelteKit の `load`、SolidStart の `query`、Angular の `httpResource` などは、前のリクエストを取り消すか、古いリクエストの結果を捨てる仕組みを持つ。[07 章（タスク一覧の絞り込み）](07-data-fetching.md)で比べる

## 困ったこと 3: ルーティング

[src/lib/router.ts](../apps/vanilla/src/lib/router.ts) で、次を全部自分で書いた。

- `<a href>` のクリックを横取りして `history.pushState` し、ページを描き直す。新しいタブで開く（Ctrl・⌘ クリック）、`target`、`download`、別 Origin のリンクは横取りしない
- 戻る・進むは `popstate` で拾う
- `/projects/:projectId` のパターンとパラメータの取り出し
- ログインが要るページの保護（`authed()`）と、ログイン後に元のページへ戻す `?next=`（`//evil.example` のような別ホストへのリダイレクトを弾く）
- 絞り込みを URL の検索パラメータと同期する（`replaceState`）
- 開発サーバーで `/projects/1` を直接開いても `index.html` が返ること（Vite の開発サーバーがしてくれる。本番の配信では自分で設定する）

書いていないもの: 型安全なリンク（`/project/1` と打ち間違えても型エラーにならない）、ページを開く前のデータ取得（今はページを描いてから取りに行くので「読み込み中…」が一瞬出る）、レイアウトの入れ子、スクロール位置の復元、ページ遷移中の表示。

### 各フレームワークではこう

- **ファイルベースのルーティング**: Next.js（App Router）、Nuxt、SvelteKit、SolidStart、TanStack Start（TanStack Router）、React Router v8（`routes.ts` で設定）。ファイルの置き場所がそのまま URL になり、レイアウトの入れ子も表せる
- **ページを開く前のデータ取得**: React Router の `loader`、SvelteKit の `load`、TanStack Router の `loader`、Next.js の Server Components。「読み込み中…」を出す前にデータを揃えられ、SSR なら HTML に最初から入る
- **型安全なリンクと検索パラメータ**: TanStack Router が特に強い。検索パラメータをスキーマで検証し、型を付ける
- [06 章（画面の構成）](06-routing-and-layout.md)と[07 章（タスク一覧の絞り込み）](07-data-fetching.md)で比べる。ログインが要るページの守り方と戻り先（素の TS では `?next=`、05 章の各アプリでは `?redirect=`）は [05 章](05-login.md)

## 困ったこと 4: XSS（文字列を HTML として扱う危険）

タスクのタイトルはユーザーが書いた文字列。テンプレート文字列で HTML を組み立てて `innerHTML` に入れると、タイトルに `<img src=x onerror="...">` と書かれただけで、他の人のブラウザでスクリプトが動く。

```ts
// やってはいけない
list.innerHTML = tasks.map((t) => `<li>${t.title}</li>`).join('')
```

`apps/vanilla` は `innerHTML` を使わず、[src/lib/dom.ts](../apps/vanilla/src/lib/dom.ts) の `h()` で `createElement` と `Text` ノードを組み立てる。文字列は常に文字として入り、HTML として解釈されない（[src/lib/dom.test.ts](../apps/vanilla/src/lib/dom.test.ts)）。

ただし `h()` でも防げないものがある。`href` に `javascript:` で始まる URL を入れると、クリックでスクリプトが動く。ユーザーが入れた URL をリンクにするなら、スキームを確かめる必要がある（このアプリにはまだない）。

### 各フレームワークではこう

- どのフレームワークも、テンプレートに埋め込んだ値は**既定で文字としてエスケープ**する（JSX の `{title}`、Vue の `{{ title }}`、Svelte の `{title}`、Angular の `{{ title }}`）
- HTML として入れるには、わざと目立つ名前の書き方を使う（React の `dangerouslySetInnerHTML`、Vue の `v-html`、Svelte の `{@html}`、Angular の `[innerHTML]`。Angular は入れる前にサニタイズする）
- `href` に入れる URL の扱いはフレームワークによって違う（Angular は URL もサニタイズする）。各章で確かめる

## 困ったこと 5: コードの分割

- **ファイルの分け方**: 画面・ルーター・状態・API の境目は自分で決めた。決まりがないので、人によって違う形になる
- **バンドルの分割**: いまは全ページが 1 つの JS（`vite build` で gzip 後 7 KB ほど）に入っている。ページが増えたら、`import()` でページごとに分けて、ルーターで開くときに読み込むことになる。どこで分けるか、読み込み中に何を出すかも自分で書く
- **サーバーとクライアントの境目**: このアプリは全部ブラウザで動く（CSR）。最初の HTML は空で、JS が読み込まれてから画面ができる。SEO や最初の表示の速さが要るなら SSR が要るが、素の TS で SSR とハイドレーションを書くのは、ルーターとは比べものにならない量になる

### 各フレームワークではこう

- **規約**: ファイルベースのルーティングを持つフレームワークは、ページ・レイアウト・データ取得の置き場所を決めている。Angular はコンポーネント・サービス・DI の形を決めている
- **ページごとの分割**: ファイルベースのルーティングでは、ページごとの分割が自動。Angular はルートの `loadComponent` で分ける
- **SSR・ハイドレーション・Server Components**: [10 章（レンダリングの方式）](10-rendering.md)で比べる。`apps/vanilla` は CSR の基準になる

## 困ったこと 6（おまけ）: ローディング・エラー・二重送信

どれも「状態を 1 つ足して、画面に反映する」だけだが、画面ごとに毎回書く。

- **ローディングとエラー**: [src/lib/load.ts](../apps/vanilla/src/lib/load.ts) の `Load<T>`（`loading` / `error` / `ready`）を画面ごとに持つ。一覧を読み直している間は、前の結果を消さずに「読み込み中…」だけを出す（`aria-busy`）。消すと画面がちらつく
- **二重送信の防止**: ボタンを `disabled` にするだけでは足りない。`disabled` が画面に反映される前に Enter を 2 回押せるので、送信の関数の先頭で `if (store.get().creating) return` と状態を見る（[src/pages/tasks.test.ts](../apps/vanilla/src/pages/tasks.test.ts) の二重送信のテスト）
- **401 と 403**: 401 はログイン画面へ（`?next=` 付き）、403 は API のメッセージを出す（[02-auth-and-cookies.md](02-auth-and-cookies.md)。各フレームワークでは [05 章](05-login.md)・[06 章](06-routing-and-layout.md)。05 章の各アプリは戻り先を `?redirect=` で持つ）

フレームワークでは、React の `<Suspense>` とエラーバウンダリー、`useActionState`・`useFormStatus`、React Router と SvelteKit のフォームの action と送信中の状態、TanStack Query の `isPending`、Angular の `httpResource` などがこれを肩代わりする。[06 章（画面の構成）](06-routing-and-layout.md)と[08 章（タスクの作成・編集）](08-forms-and-mutations.md)で比べる。

## 違いと理由（まとめ）

| 困ったこと | 素の TS でしたこと | フレームワークが肩代わりするもの | 比べる章 |
| --- | --- | --- | --- |
| 状態と画面の同期 | 全部描き直す → 変わったところだけ手で直す、キーでリストを使い回す | 仮想 DOM・シグナル・コンパイラ | [09 章](09-reactivity.md) |
| イベントの付け外し | `AbortController` の `signal` でページごとに後片付け | コンポーネントの寿命、テンプレートのイベント | [09 章](09-reactivity.md)、[07 章](07-data-fetching.md) |
| データ取得の競合 | 前のリクエストを中断 | データ取得のライブラリ、loader | [07 章](07-data-fetching.md) |
| ルーティング | History API、パターンの照合、`?next=` | ファイルベースのルーティング、loader、型安全なリンク | [05 章](05-login.md)、[06 章](06-routing-and-layout.md) |
| XSS | `innerHTML` を使わず `createElement` と `Text` | テンプレートの既定のエスケープ | 各章 |
| コードの分割 | 自分で決める、1 つのバンドル | 規約、ページごとの分割、SSR | [10 章](10-rendering.md)、[13 章](13-build-and-performance.md) |
| ローディング・エラー・二重送信 | `Load<T>`、`disabled` と状態の確認 | Suspense、フォームの action、送信中の状態 | [06 章](06-routing-and-layout.md)、[08 章](08-forms-and-mutations.md) |
| CSS がページ全体に効く（部品どうしでクラス名がぶつかる） | BEM の名前の約束、クラスとスタイルを手で付け外し | CSS Modules、スコープ付きのスタイル（属性・クラス・Shadow DOM）、ルートごとの CSS | [14 章](14-styling.md) |

リアクティビティは [09 章](09-reactivity.md)、レンダリングの方式は [10 章](10-rendering.md)。テストは [11 章](11-testing.md)、デプロイ先とアダプターは [12 章](12-deploy-targets.md)、ビルドとパフォーマンスは [13 章](13-build-and-performance.md)、スタイリングは [14 章](14-styling.md)。ログインは [05 章](05-login.md)、各フレームワークの生成物は [03 章](03-react-meta-frameworks.md)・[04 章](04-other-meta-frameworks.md)。

## テスト

Vitest と happy-dom（Node.js の中で動く DOM の実装）で、描画と状態の同期を確かめる。`fetch` は偽物（[src/test/fake-fetch.ts](../apps/vanilla/src/test/fake-fetch.ts)）に差し替え、API は立てない。

```sh
pnpm --filter vanilla test
```

- [src/pages/tasks.test.ts](../apps/vanilla/src/pages/tasks.test.ts): 読み込み中 → 行の描画、絞り込みと URL、行の使い回し、検索欄のフォーカスが残ること、古い応答で上書きしないこと、エラーと再読み込み、403・401、二重送信
- [src/pages/login.test.ts](../apps/vanilla/src/pages/login.test.ts): 送信中の無効化、パスワード違い、`?next=` の検証
- [src/lib/list.test.ts](../apps/vanilla/src/lib/list.test.ts)・[router.test.ts](../apps/vanilla/src/lib/router.test.ts)・[dom.test.ts](../apps/vanilla/src/lib/dom.test.ts)・[store.test.ts](../apps/vanilla/src/lib/store.test.ts)

## 読むファイル

- [apps/vanilla/src/pages/tasks.ts](../apps/vanilla/src/pages/tasks.ts) — 変わったところだけ直す版。第 1 版（全部描き直す）はコミット `0dafda2` の同じファイル
- [apps/vanilla/src/pages/login.ts](../apps/vanilla/src/pages/login.ts) — 全部描き直す版のまま
- [apps/vanilla/src/lib/list.ts](../apps/vanilla/src/lib/list.ts) — キーでリストを使い回す
- [apps/vanilla/src/lib/router.ts](../apps/vanilla/src/lib/router.ts) — History API のルーター
- [apps/vanilla/src/lib/dom.ts](../apps/vanilla/src/lib/dom.ts) — `h()`
- [apps/vanilla/src/lib/api.ts](../apps/vanilla/src/lib/api.ts) — 型付きクライアントと `credentials: 'include'`
