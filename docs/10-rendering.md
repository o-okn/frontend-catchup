# 10. レンダリングの方式: SSR・CSR・RSC・ストリーミング・ハイドレーション

8 つのアプリのタスク一覧（`/projects/1`）を開いたとき、**サーバーから何が返ってきて、ブラウザで何が起きているか**を観察して比べる。[09 章](09-reactivity.md)は「開いた後に値が変わったとき何が動くか」の章だった。この章はその手前、「最初の画面がどうやってできるか」の章。

## やりたいこと

同じ画面（ログインした佐藤 葵で、プロジェクト 1 のタスク一覧の 1 ページ目 10 件）について、次を確かめる。

1. サーバーが返す HTML に何が入っているか（タスクの一覧が HTML に描かれているか、ハイドレーションのためのデータがどれだけ入っているか）
2. JS を切って開くと何が見えるか
3. JS ありで開くと、どれだけの JS を読み、ハイドレーションのときにデータを取り直すか
4. API が遅いとき、HTML はいつ届き始め、一覧はいつ届くか（ストリーミング）
5. 1 つのページを SSR から CSR（SPA）に切り替えると何が変わるか
6. Angular のインクリメンタルハイドレーション、Next.js の Server Components と Client Components の境目

### 言葉

| 言葉 | 意味 |
| --- | --- |
| CSR（クライアントサイドレンダリング） | サーバーはほぼ空の HTML と JS を返し、ブラウザの JS がデータを取って DOM を作る。SPA |
| SSR（サーバーサイドレンダリング） | リクエストごとにサーバーでコンポーネントを動かし、中身の入った HTML を返す |
| ハイドレーション | SSR の HTML に、ブラウザで同じコンポーネントをもう一度動かしてイベントや状態を結び付け、操作できるようにすること |
| ストリーミング | HTML を全部そろえてから返すのではなく、できた部分から順に流す。遅い部分は後から届き、JS が置き場所に差し込む |
| RSC（React Server Components） | サーバーでしか動かないコンポーネント。ブラウザには描いた結果（RSC Payload）だけが届き、そのコードは届かない |
| islands | ページの大半は JS なしの静的な HTML にし、操作が要る部品（島）だけをハイドレーションする |
| インクリメンタルハイドレーション | ページの一部のハイドレーションを、画面に入った・触られたなどのきっかけまで遅らせる（Angular） |
| resumability | ハイドレーションでコンポーネントを動かし直さず、サーバーの続きから再開する考え方（Qwik。このリポジトリでは名前だけ） |

### 測り方

`pnpm build` の後、API（`:8787`）と 8 つのアプリを本番のサーバーで立てた（ポートは README。Angular の SSR のサーバーは `NG_ALLOWED_HOSTS=localhost` が要る。[09 章](09-reactivity.md#動かして確かめる)）。

- **サーバーが返す HTML**: [e2e/rendering/inspect-html.mjs](../e2e/rendering/inspect-html.mjs)。依存なしの Node のスクリプトで、API にログインして Cookie を取り、各アプリのページを `fetch` で取る。本文のかたまりが届いた時刻、タスクのタイトルが「マークアップ」と「`<script>` の中」のどちらに入っているか、ハイドレーションのデータの `<script>` の大きさを出す。圧縮はさせない（`Accept-Encoding: identity`。`vite preview` の圧縮が本文をためてしまい、ストリーミングが見えなくなるため）
- **ブラウザでの観察**: worktree の外のスクリプトで、既存の playwright-core と Chromium（headless shell）を使った（`@playwright/test` はこの後の [11 章](11-testing.md) で入った）。JS を切ったコンテキストで開いて見えるタイトルの数、JS ありで開いて `networkidle` までに読んだ JS（展開後の大きさ）と、出たデータのリクエスト
- **遅い API**: すべてを遅らせるのは API の `API_DELAY_MS=1000`。一部だけを遅らせるのは [e2e/rendering/slow-api-proxy.mjs](../e2e/rendering/slow-api-proxy.mjs)（依存なしの中継。パスが正規表現に合うものだけ遅らせる）で、アプリのサーバーの API の URL をこちらに向けた

## 方式ごとの図: サーバーで何が動き、何が送られ、ブラウザで何が動くか

### CSR（vanilla）

```mermaid
sequenceDiagram
  participant B as ブラウザ
  participant S as 静的なファイルのサーバー
  participant A as API
  B->>S: GET /projects/1
  S-->>B: 空の HTML（0.5 KB）と script 1 つ
  Note over B: 白い画面
  B->>S: JS を読む
  Note over B: JS が動き始める
  B->>A: get-session
  B->>A: projects/1 と tasks
  A-->>B: JSON
  Note over B: ここで初めて一覧の DOM を作る
```

サーバーは何も描かない。画面ができるまでに「HTML → JS → API」の 3 往復が直列に並ぶ。

### SSR + ハイドレーション（TanStack Start・React Router・Nuxt・SvelteKit・Angular）

```mermaid
sequenceDiagram
  participant B as ブラウザ
  participant S as アプリのサーバー
  participant A as API
  B->>S: GET /projects/1（Cookie）
  S->>A: ログインの確かめ、プロジェクト、タスク（Cookie を転送）
  A-->>S: JSON
  Note over S: コンポーネントを動かして HTML を作る
  S-->>B: 一覧の入った HTML と、同じデータの JSON（script）
  Note over B: 一覧が見える（まだ押せない）
  B->>S: JS を読む
  Note over B: ハイドレーション: 同じコンポーネントをもう一度動かし、<br/>script の JSON を使って DOM にイベントを結び付ける
  Note over B: 押せるようになる
```

**全部そろうまで 1 バイトも返さない**。API が遅いと、その間ずっと白い画面になる。届いた後は JS なしでも見える。データは「HTML」と「ハイドレーション用の JSON」の 2 回送られる（下の表のタイトルが「10 / 10」）。

### ストリーミング SSR（Next.js・SolidStart、SvelteKit のストリーミングした Promise）

```mermaid
sequenceDiagram
  participant B as ブラウザ
  participant S as アプリのサーバー
  participant A as API
  B->>S: GET /projects/1
  S-->>B: 殻の HTML（ヘッダー、「読み込み中…」）
  Note over B: 殻が見える
  S->>A: タスク（遅い）
  A-->>S: JSON
  S-->>B: 同じ応答の続き: 中身の HTML（hidden）と差し込む script
  Note over B: script が「読み込み中…」を中身に入れ替える
  Note over B: ハイドレーション
```

1 つの HTTP 応答の中で、先に殻を返し、遅い部分を後から流す。後から届いた部分を置き場所に入れるのは JS なので、**JS を切ると後から届いた部分は見えない**（Next.js の一覧、SvelteKit のコメント。07・08 章）。

### RSC（Next.js）

```mermaid
flowchart LR
  subgraph サーバー
    P["page.tsx（Server Component）<br/>API を呼ぶ"] --> L["TaskListView（Server Component）<br/>行の HTML になる"]
    P --> F["TaskFilters（'use client'）<br/>props だけが送られる"]
  end
  subgraph 送られるもの
    H["HTML"]
    R["RSC Payload<br/>要素の木の JSON と<br/>Client Component への参照"]
  end
  subgraph ブラウザ
    J["Client Component の JS だけ"] --> HY["TaskFilters だけを<br/>ハイドレーション"]
  end
  P --> H
  P --> R
  R --> HY
```

Server Component は、**描いた結果**（要素の木）だけが送られ、そのコードはブラウザに届かない。ブラウザで動くのは `'use client'` の部品だけ。

### islands（Astro）とインクリメンタルハイドレーション（Angular）

```
islands（Astro）: 既定は JS なし、島だけ足す

  [静的な HTML]                       JS なし
  [島: <Filters client:load />]       <- すぐ JS を読んでハイドレーション
  [静的な HTML]                       JS なし
  [島: <Comments client:visible />]   <- 画面に入ったら JS を読んでハイドレーション

インクリメンタルハイドレーション（Angular）: 既定は全部ハイドレーション、ブロックだけ遅らせる

  [ページの部品]                                  すぐハイドレーション
  [@defer (on viewport; hydrate on viewport)]     HTML はある。画面に入るまで JS を読まない
  [ページの部品]                                  すぐハイドレーション
```

## 素の TS ならこう

`apps/vanilla` は CSR の基準。サーバー（`vite preview`。本番なら静的なファイルの置き場）は、どの URL にも同じ 0.5 KB の `index.html` を返す。中身は `<div id="app">` と `<script type="module">` 1 つだけで、タスクのことは何も知らない。

- JS を切ると何も出ない（`body` が空）
- JS ありでは、JS（20.8 KB）を読んでから、ブラウザが API に `get-session` → `projects/1`・`tasks` を呼んで描く（[src/app.ts](../apps/vanilla/src/app.ts) の `startApp`）
- ハイドレーションはない。最初の DOM も JS が作るので、「サーバーの HTML と食い違う」問題も起きない

素の TS で SSR をするなら、同じ描画のコードをサーバーで動かして HTML の文字列を作り、取ったデータを `<script type="application/json">` に入れて返し、ブラウザでは「DOM を作り直さずに、今ある DOM にイベントを付ける」コードを別に書くことになる。描画の関数を 2 通り（文字列を作る版と、既存の DOM に付ける版）持つか、1 つの関数を 2 つのモードで動かす仕組みが要る。フレームワークの SSR とハイドレーションは、この「1 つのコンポーネントを 2 つの環境で動かす」仕組みそのもの。

## 観察 1: サーバーが返す HTML

API は遅らせず、`node e2e/rendering/inspect-html.mjs` の結果。タイトルは 1 ページ目の 10 件を探した数。

| アプリ | HTML | 一覧の HTML | タイトル（マークアップ / script） | ハイドレーションのデータ（インラインの script） |
| --- | --- | --- | --- | --- |
| vanilla | 0.5 KB | なし | 0 / 0 | なし |
| Next.js | 29.1 KB | あり（`<div hidden id="S:…">` の中） | 10 / 10 | RSC Payload（`self.__next_f.push`）20.5 KB |
| TanStack Start | 12.1 KB | あり | 10 / 10 | ルーターの dehydrate（`$_TSR`）5.1 KB |
| React Router | 15.2 KB | あり | 10 / 10 | loader のデータ（turbo-stream、`streamController.enqueue`）4.3 KB、ルートの情報（`__reactRouterContext`・`__reactRouterManifest`）3.8 KB |
| Nuxt | 10.7 KB | あり | 10 / 10 | ペイロード（`<script id="__NUXT_DATA__" type="application/json">`）3.8 KB |
| SolidStart | 15.0 KB | あり | 10 / 10 | `_$HY.r[…]`（`query` の結果。seroval でシリアライズ）4.7 KB |
| SvelteKit | 13.0 KB | あり | 10 / 10 | `kit.start(…, { data: […] })` の中の `load` の結果 4.2 KB |
| Angular | 16.5 KB | あり | 10 / 10 | 転送キャッシュ（`<script id="ng-state" type="application/json">`）4.8 KB |

- SSR の 7 つは、**同じタイトルが HTML のマークアップと `<script>` の両方に入っている**。マークアップは見せるため、`<script>` はハイドレーションのとき同じ画面を作り直すため（JS はマークアップからデータを読み戻せない）。これがハイドレーションの重さの 1 つ（下の「ハイドレーションの何が重いのか」）
- 中身の形はそれぞれ違う。Nuxt・Angular は JSON、SolidStart・TanStack Start は seroval（`Promise` や `Date` も運べる JS の式）、React Router は turbo-stream（JSON に参照と Promise を足した形）、SvelteKit は devalue の JS の式、Next.js は RSC Payload（行ごとの JSON。下の Next.js の節）
- Next.js だけが 20 KB と大きい。データだけでなく「描いた要素の木」を送るため（下）
- Angular の HTML には、ほかに `ng-event-dispatch-contract` の小さな script がある。ハイドレーションの前に押されたクリックなどを覚えておき、ハイドレーションの後に流し直す（event replay。下の Angular の節）

## 観察 2: JS を切ると、JS ありだと

ブラウザで開いた結果。JS は展開後の大きさで、ページを開いて `networkidle` までに読んだ分。

| アプリ | JS なしで見えるもの | JS（ファイル数・展開後） | 開いた後に出たデータのリクエスト |
| --- | --- | --- | --- |
| vanilla | 何も出ない | 1・20.8 KB | API に `get-session`・`projects/1`・`tasks` |
| Next.js | 「プロジェクトを読み込み中…」「タスクを読み込み中…」だけ | 12・467.9 KB | なし（出たのはリンク先の先読みの RSC 8 回） |
| TanStack Start | 一覧と絞り込みのフォーム | 10・385.5 KB | なし |
| React Router | 一覧と絞り込みのフォーム | 9・365.1 KB | なし（出たのはリンク先のルートの情報 `/__manifest` 1 回） |
| Nuxt | 一覧と絞り込みのフォーム | 16・245.9 KB | なし |
| SolidStart | 一覧と絞り込みのフォーム | 18・130.3 KB | なし |
| SvelteKit | 一覧と絞り込みのフォーム | 18・121.7 KB | なし |
| Angular | 一覧と絞り込みのフォーム | 7・385.0 KB | API に `get-session`（ガード。05 章） |

- JS なしの結果は [07 章](07-data-fetching.md#違いと理由)の「JS なし」の行と同じ（Next.js だけが見えない）。Next.js は一覧が HTML に入っているのに見えない。`loading.tsx`（`<Suspense>`）の中身は `<div hidden>` に入って届き、それを「読み込み中…」と入れ替えるのが JS のため。レイアウトのプロジェクトのヘッダーも `<Suspense>` の中なので、同じく見えない
- ハイドレーションのときに一覧を取り直すアプリはない。7 つとも上の表の `<script>` のデータを使う（07 章で 4 つについて確かめたことを、React の 3 つでも確かめた）。Angular の `get-session` は転送キャッシュに入らないガードの呼び出し（[05 章](05-login.md#angular)）
- JS の量は React の 3 つと Angular が多く、Solid・Svelte が少ない。仮想 DOM のランタイムを持つか（React・Vue）、コンパイラが部品ごとの DOM の操作に変えるか（Solid・Svelte）の違い（[09 章](09-reactivity.md)）。数字は展開後で、圧縮後の比較とビルドの話は [13 章](13-build-and-performance.md)

## 観察 3: API が遅いとき（ストリーミング）

### すべての API を 1 秒遅らせる（`API_DELAY_MS=1000`）

`SHOW_CHUNKS=1 node e2e/rendering/inspect-html.mjs` の結果。時刻はリクエストからの ms。

| アプリ | 応答のヘッダーが届いた | 一覧が届いた | 本文のかたまり |
| --- | --- | --- | --- |
| vanilla | 5ms | —（HTML には入らない） | 1 |
| Next.js | 7ms（14ms までに殻 10 KB） | 1028ms | 10 |
| TanStack Start | 2041ms | 2041ms | 1 |
| React Router | 2042ms | 2042ms | 1 |
| Nuxt | 3045ms | 3046ms | 1 |
| SolidStart | 1025ms | 1028ms | 2 |
| SvelteKit | 2032ms | 2032ms | 1 |
| Angular | 2055ms | 2058ms | 1 |

- **Next.js だけが、API を待たずに HTML を返し始める**。最初の 10 KB（7〜14ms）は、ビルドのときに作った静的な殻（Partial Prerendering。[03 章](03-react-meta-frameworks.md)）で、ヘッダーと「読み込み中…」が入っている。1 秒後に一覧が同じ応答の続きとして流れてくる。ログインの確かめ・プロジェクト・タスクが同じ描画の中で並んで動くので 1 秒で済む（[07 章](07-data-fetching.md#確かめた数字)）
- **SolidStart** もストリーミングするが、ヘッダーが届くのは 1 秒後。ユーザー（[(authed).tsx](<../apps/solid/src/routes/(authed).tsx>)）とプロジェクト（[[projectId].tsx](<../apps/solid/src/routes/(authed)/projects/[projectId].tsx>)）の `createAsync` に `deferStream: true` を付けていて（06 章。未ログインの 302・404 のステータスを返すため）、それが届くまで流し始めないから。一覧の `createAsync` には付けていないので、一覧は 2 つ目のかたまりで流れてくる。`preload` で 3 つが並んで動くので、2 つ目もほぼ同時（3ms 後）
- TanStack Start・React Router・SvelteKit・Angular は 2 秒、Nuxt は 3 秒。ログインの確かめを待ってからデータを取る直列（07 章のウォーターフォール）が、そのまま最初の 1 バイトまでの時間になる。全部をそろえてから返すので、待つ時間は白い画面

### 一部だけ遅い: コメントだけ 3 秒遅らせる

タスクの詳細（`/projects/1/tasks/1`）は、本文とコメントを別々に取る。[slow-api-proxy.mjs](../e2e/rendering/slow-api-proxy.mjs) でコメントの API だけを 3 秒遅らせ、他は遅らせない。

```sh
node e2e/rendering/slow-api-proxy.mjs     # :8788 → :8787、/comments だけ 3 秒
API_URL=http://localhost:8788 PORT=3005 node apps/solid/.output/server/index.mjs   # アプリをこちらに向ける
MARKERS="トップページのワイヤーフレームを作る,着手しました。" PAGE_PATH=/projects/1/tasks/1 SHOW_CHUNKS=1 \
  node e2e/rendering/inspect-html.mjs next tanstack react-router nuxt solid svelte angular
```

表は 7 つのアプリをこちらに向けて立てて流した結果。SvelteKit のコメントはマークアップに入らない（データの script だけ）ので、スクリプトの「届いた」の列は「—」になる。表の 3022ms は `SHOW_CHUNKS=1` の本文のかたまりの時刻（2 つ目のかたまり、データの script）から読んだ。

| アプリ | 本文（タイトル）が届いた | コメントが届いた | コメントの届き方 |
| --- | --- | --- | --- |
| Next.js | 17ms | 3023ms | 後から HTML（`<div hidden>`）と差し込む script で |
| TanStack Start | 3032ms | 3032ms | 全部そろえてから 1 回で |
| React Router | 3038ms | 3038ms | 全部そろえてから 1 回で |
| Nuxt | 3044ms | 3044ms | 全部そろえてから 1 回で |
| SolidStart | 18ms | 3024ms | 後から HTML と差し込む script で |
| SvelteKit | 22ms | 3022ms（データだけ） | 後から **データの script だけ**。HTML はブラウザの JS が描く |
| Angular | 20ms | —（HTML に入らない） | `@defer` の `@placeholder` を描くだけ。ブラウザが部品の JS を読んでから API を呼ぶ |

- **ストリーミングする 3 つ**（Next.js・SolidStart・SvelteKit）は、遅いコメントを待たずに本文を返す。3 つとも「待つ部分」を宣言している: Next.js はコメントを別の `<Suspense>` に、SolidStart は本文にだけ `deferStream` を付け、SvelteKit は `load` からコメントを `await` しない Promise のまま返す（06 章）
- SvelteKit は後から届くのが **データ**（`load` の Promise の結果）で、HTML はブラウザの `{#await}` が描く。だから JS なしでは「コメントを読み込み中…」のまま（[08 章](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)）。Next.js・SolidStart は描いた HTML を後から流すが、差し込むのが JS なので、JS なしではやはり見えない
- TanStack Start・React Router もストリーミングの仕組み自体は持つ（loader から `await` しない Promise を返し、`<Await>`・`<Suspense>` で受ける。React Router は同梱の `docs/how-to/suspense.md`）。このアプリでは loader で `await` しているので使っていない。Nuxt の `useFetch` は SSR では待ってから描く（`server: false` にするとサーバーでは取らず、ブラウザで取る）
- Angular は**ストリーミングしない**。代わりに `@defer` で「サーバーでは描かない」を選んでいる。下の「インクリメンタルハイドレーション」で、これを「サーバーで描き、ハイドレーションだけ遅らせる」に変えると、今度は SSR が 3 秒のコメントを待つ（応答まで 3095ms）

## 観察 4: 1 つのページを SSR から CSR に切り替える

一覧のページだけを CSR にする設定を、**一時的に**入れてビルドし直して観察し、元に戻した（アプリの本体の挙動は変えていない。[11 章](11-testing.md)の E2E が今の挙動に依存する）。設定の書き方はインストール済みの版の型定義と公式ドキュメントで確かめた。

| アプリ | 一時的に入れた設定 | HTML | JS なし | ブラウザが取るデータ |
| --- | --- | --- | --- | --- |
| TanStack Start | 一覧のルートに `ssr: false` | 4.7 KB。レイアウト（ヘッダー・プロジェクト）は SSR、一覧の場所は `pendingComponent`（「タスクを読み込み中…」） | ヘッダーまで見える、一覧は見えない | loader のサーバー関数 1 回（`/_serverFn/…`） |
| TanStack Start | 一覧のルートに `ssr: 'data-only'` | 7.6 KB。一覧の場所は `pendingComponent`、**データ（タイトル 10 件）は script に入る** | 同上 | なし（loader はサーバーで動いた） |
| Nuxt | `nuxt.config.ts` に `routeRules: { '/projects/*': { ssr: false } }` | 1.5 KB。**中身は空**（ヘッダーも描かない） | 何も出ない | アプリのサーバールートに `/api/session`・`/api/projects/1`・`/api/projects/1/tasks` |
| SvelteKit | 一覧の `+page.server.ts` に `export const ssr = false` | 2.0 KB。**中身は空**（レイアウトも描かない） | 何も出ない | `__data.json` 1 回（サーバーの `load` はそのまま使う） |
| Angular | `app.routes.server.ts` の先頭に `{ path: 'projects/:projectId', renderMode: RenderMode.Client }` | 3.5 KB。**中身は空**、転送キャッシュもない | 何も出ない | API に `get-session`・`projects/1`・`tasks` |

どの場合も JS の量は SSR のときと変わらなかった（Angular 385.0 KB、SvelteKit 121.7 KB など）。CSR にして減るのは HTML とハイドレーションのデータで、JS は減らない。

- **TanStack Start は「ルートの木の途中から」CSR にできる**。親（`_authed`・`$projectId`）は SSR のままで、子のルートだけがブラウザで描かれる。子は親より SSR を強くできない（`ssr: false` の下で `true` にしても効かない）。`'data-only'` は「データの取得はサーバー、描くのはブラウザ」で、ハイドレーションの食い違いを起こしやすい部品（`window` を読むチャートなど）に向く
- **Nuxt・SvelteKit・Angular は「URL ごと」**。そのページを開いたときは、レイアウトを含めてページ全体がブラウザで描かれる。設定の単位は Nuxt が URL のパターン（`routeRules`）、SvelteKit がルートのファイル（`+page`・`+layout` から `export`）、Angular がサーバーのルートの表（`ServerRoute` の `renderMode`）
- SvelteKit の `ssr = false` は「サーバーで描かない」だけで、`+page.server.ts` の `load` はサーバーで動き続ける（ブラウザが `__data.json` で呼ぶ）。Angular は転送キャッシュもなくなり、vanilla と同じ形（ブラウザが API を直接呼ぶ）になる
- CSR にしたページへアプリの中から遷移したときは、どのみちブラウザで描くので違いはない。違いが出るのは、その URL を直接開いたとき・再読み込みしたとき

一時的に試さなかった 3 つ（設定の場所だけ）:

- **Next.js** にはページを丸ごと CSR にする設定はない。`'use client'` の部品の中で `next/dynamic` の `ssr: false` を使うと、その部品だけサーバーで描かない（同梱の `docs/app/guides/lazy-loading.md`。「Client Component でだけ効く」）。SPA として作るなら、Client Component でブラウザからデータを取る（`docs/app/guides/single-page-applications.md`）
- **React Router** の `ssr: false`（`react-router.config.ts`）はアプリ全体の SPA モード。ルートごとには、`loader` の代わりに `clientLoader` と `HydrateFallback` を export すると、SSR ではそのルートの `HydrateFallback` だけを描き、データはブラウザで取る（同梱の `docs/start/framework/rendering.md`・`docs/how-to/client-data.md`）
- **SolidStart** の `ssr`（`vite.config.ts` の `solidStart({ ssr })`）はアプリ全体で、`true`・`false`・`'data-only'`。部品ごとには `clientOnly`（`@solidjs/start` の型定義）

## 各フレームワークではこう

### Next.js: Server Components と Client Components の境目

一覧のページ（[page.tsx](<../apps/next/app/(authed)/projects/[projectId]/page.tsx>)）は Server Component で、`'use client'` の [TaskFilters](<../apps/next/app/(authed)/projects/[projectId]/task-filters.tsx>) に、Server Component の [TaskListView](<../apps/next/app/(authed)/projects/[projectId]/task-list-view.tsx>) を `children` として渡している。

```tsx
// apps/next/app/(authed)/projects/[projectId]/page.tsx（Server Component）
return (
  <TaskFilters members={project.members} query={query}>
    <TaskListView projectId={id} page={page} query={query} />
  </TaskFilters>
);
```

HTML の中の RSC Payload（`self.__next_f.push([1, "…"])` の文字列をつなげたもの）を行に分けると、この境目がそのまま見える。

```
27:I[82720,["$2","$7","$8"],"TaskFilters"]
18:["$","$L27",null,{"members":[{"id":"user-aoi","name":"佐藤 葵",…}],"query":{…},
    "children":["$","section",null,{"children":[["$","div",null,{"className":"mb-2 flex …",
    "children":[["$","h2",null,{"className":"font-semibold","children":["タスク（",16," 件）"]}],…
```

- `I[…]` の行は「Client Component への参照」（どの JS のチャンクの、どの export か）。`$L27` がそれを使う場所で、props（`members`・`query`）は JSON で送られる。だから Client Component の props は JSON にできる値に限られる
- `children` には `TaskListView` という名前は出てこない。**描いた結果の要素の木**（`section`・`div`・`h2`…）が入っている。`TaskListView` のコードはブラウザに届かず、ブラウザの React はこの木を `TaskFilters` の `children` としてそのまま置く
- ハイドレーションで動くのは `TaskFilters` などの Client Component だけ。Server Component の部分は、ブラウザでは関数として動き直さない
- その代わり、要素の木は HTML と RSC Payload の 2 回送られる（観察 1 の 20.5 KB）。絞り込みを変えたときも、新しい木を RSC Payload で受け取る（07 章）

Next.js の「ハイドレーションを軽くする」解き方は、**ブラウザで動き直すコンポーネントを減らす**こと。既定がサーバーで、`'use client'` を書いたファイルとそこから import したものだけがブラウザの JS になる。

### TanStack Start・React Router: 全部をハイドレーションする SSR

どちらも、ルートのコンポーネントは全部サーバーとブラウザの両方で動く。サーバーで動いた loader の結果を HTML に入れ、ブラウザのルーターがそれを使ってもう一度同じ木を描く。

- TanStack Start は `$_TSR` の script で、ルーターの状態（各ルートの loader の結果）を seroval で送る。上の「SSR から CSR」の通り、`ssr` でルートの木の途中から CSR・data-only にできる
- React Router は `window.__reactRouterContext.streamController.enqueue(…)` で loader のデータを turbo-stream で送る。名前の通りストリームなので、loader が Promise を返せば後から流せる（このアプリではしていない）
- React Router には RSC のモードもある（同梱の `docs/how-to/react-server-components.md`。実験的と書かれている）。このアプリでは使っていない

### Nuxt: ペイロード

`<script id="__NUXT_DATA__" type="application/json">` に `useFetch` の結果（`nuxtApp.payload`）が入る。中身は devalue の形の JSON で、同じ値を参照で共有する（`[{"data":1,…},["ShallowReactive",2],…]` のように、値の位置を番号で指す）。ハイドレーションでは `useFetch` が同じ key でここから読み、取り直さない（[07 章](07-data-fetching.md#サーバーからブラウザへ-ペイロード)）。

Nuxt にも部品ごとにハイドレーションを遅らせる仕組み（lazy hydration）がある。自動で import される部品に `Lazy` を付けて `<LazyTaskComments hydrate-on-visible />` のように書くと、サーバーでは描き、ブラウザではきっかけ（`hydrate-on-visible`・`hydrate-on-idle`・`hydrate-on-interaction`・`hydrate-when`・`hydrate-never` など）までハイドレーションしない。手で書くなら `defineLazyHydrationComponent('visible', () => import(…))`（`nuxt/dist/app/composables/lazy-hydration.d.ts`）。Angular のインクリメンタルハイドレーションと同じ考え方で、このアプリでは使っていない。

`routeRules` の `ssr: false` は「そのページの部品をサーバーのバンドルから外し、ブラウザでだけ描く」（公式の Rendering Modes の Hybrid Rendering）。上の通り、URL ごとに中身が空になる。

### SolidStart: `sharedConfig` とストリーミング

`_$HY.r["…"] = …` の script に、`query` の結果が seroval の形で入る。ハイドレーションでは `createAsync` が同じキーでここから読む。

SolidStart は既定でストリーミングする。`<Suspense>` の中で待っている `createAsync` があれば、その fallback を先に流し、届いたら中身の HTML と差し込む script を流す。`deferStream: true` を付けた値だけは、届くまで流し始めない（06 章）。一覧のページでヘッダーが 1 秒後なのはそのため（ユーザーとプロジェクトに付けている）。

コンパイルされた JSX は、ハイドレーションのとき既存の DOM を `data-hk` 属性で見つけ、そこにシグナルの effect を結び付ける（09 章。仮想 DOM の木を作り直して比べるのではない）。JS が少ないのはこのため。

### SvelteKit: `load` の結果の埋め込みと、ストリーミングした Promise

ページの最後の script で `kit.start(app, element, { …, data: [ … ] })` を呼び、`load` の結果をそのまま渡す（devalue の形）。ハイドレーションでは `load` を呼び直さない。

`load` が `await` しない Promise を返すと、その部分だけを後からデータとして流す（観察 3 のコメント）。Next.js・SolidStart と違って、後から届くのは HTML ではなくデータで、描くのはブラウザ。

ページごとの `ssr`・`csr` は `+page`・`+layout`（`.server` も可）から `export` する（公式の Page options）。`csr = false` にすると JS を 1 つも送らず、フォームの強化もリンクの遷移もなくなる。ページ単位の「島なし」に近い。

### Angular: 転送キャッシュ、event replay、インクリメンタルハイドレーション

- サーバーの `HttpClient` の応答は、`<script id="ng-state">` の転送キャッシュ（`TransferState`）に入る。ハイドレーションが終わるまでの同じリクエストはここから返る（05・07 章）
- HTML の要素には `ngh` 属性（ハイドレーションの情報）と `jsaction` 属性（`click:;` など）が付く。`jsaction` は event replay の印で、HTML の先頭の小さな script（`ng-event-dispatch-contract`）が、JS が届く前のクリックや入力を覚えておき、ハイドレーションの後に流し直す。「見えているのに押しても反応しない」時間の取りこぼしを防ぐ
- `app.routes.server.ts` の `renderMode` で、ルートごとに `Server`・`Client`・`Prerender` を選ぶ（`@angular/ssr` の型定義）。このアプリは全部 `Server`

#### インクリメンタルハイドレーション

Angular 22 では、インクリメンタルハイドレーションは `provideClientHydration()` で**既定で有効**（`withIncrementalHydration()` は v22 で deprecated。`@angular/platform-browser` の型定義と公式ガイド）。使うには `@defer` に `hydrate` のきっかけを書く。

タスクの詳細のコメントは今 `@defer (on viewport)` で、サーバーでは `@placeholder` だけを描く（06 章）。これを一時的に `@defer (on viewport; hydrate on viewport)` に変えて観察した（元に戻した）。

| | `@defer (on viewport)`（今） | `@defer (on viewport; hydrate on viewport)`（一時的に） |
| --- | --- | --- |
| サーバーの HTML | 「コメントを読み込み中…」 | コメントの一覧（転送キャッシュにもコメントが入る） |
| コメントの API だけ 3 秒遅いときの応答 | 20ms | 3095ms（コメントを待ってから返す。ストリーミングしない） |
| 開いた直後 | 部品の JS は読まない | コメントは見えるが、部品の JS は読まない（`ngb` 属性の付いた、まだハイドレーションしていないブロック） |
| 画面に入ったとき | 部品の JS を読み、API でコメントを取って描く | 部品の JS を読んでハイドレーションする（`ngb` が消える）。このとき API にコメントをもう一度取りに行った |

- `hydrate` のきっかけを付けたブロックは、サーバーでは中身を描き、ブラウザでは**きっかけが来るまで JS を読まず、動かさない**。ページの他の部分はふつうにハイドレーションする。きっかけは `on viewport`・`on interaction`・`on idle`・`on hover`・`on timer`・`on immediate`・`when 条件`・`never`
- 画面に入ったときにコメントをもう一度取りに行ったのは、転送キャッシュが「アプリが安定するまで（最初のハイドレーションまで）」しか使われないためと考えられる（確かめたのは「リクエストが出た」ことだけ）
- islands との違い: islands は「既定は JS なし、島だけ足す」、インクリメンタルハイドレーションは「既定は全部ハイドレーション、ブロックだけ遅らせる」。どちらも「ページ全体を一度にハイドレーションしない」ための仕組み

## ハイドレーションの何が重いのか

上の観察から、SSR + ハイドレーションには次のコストがある。

1. **同じデータを 2 回送る**: HTML のマークアップと、ハイドレーション用の `<script>`（観察 1 の「10 / 10」）。Next.js はさらに、要素の木そのものを送る
2. **全部の部品の JS を読む**: 見た目が静的な部分（ヘッダー、一覧の行）も、ハイドレーションのためにコンポーネントのコードが要る（観察 2 の 120〜470 KB）
3. **全部の部品をもう一度動かす**: ブラウザで同じコンポーネントを最初から動かし、HTML と同じ結果になるかを確かめながらイベントを付ける。React・Vue は仮想 DOM の木を作り直し、Solid・Svelte・Angular は DOM を辿って結び付ける
4. **見えているのに押せない時間**: HTML が見えてからハイドレーションが終わるまで、ボタンやフォームは反応しない（JS なしで動く `<form>` を除く。08 章）
5. **サーバーとブラウザで食い違うと壊れる**: 日時・`window`・乱数などで結果が変わると、ハイドレーションの警告や描き直しになる。CSR にする・`ssr: 'data-only'`・`clientOnly`・`ssr: false` の `dynamic` は、その逃げ道でもある

### 各フレームワークの解き方

| 解き方 | 何を減らすか | このリポジトリでは |
| --- | --- | --- |
| RSC（Next.js） | 2・3 を減らす。Server Component のコードは送らず、動き直さない。その代わり要素の木を送る（1 は増える） | Next.js の全ページ。`'use client'` は絞り込み・フォームなど |
| ストリーミング | 白い画面の時間を減らす（ハイドレーションの量は減らない） | Next.js・SolidStart・SvelteKit（Promise） |
| コンパイラで細かく結び付ける（Solid・Svelte） | 2・3 を軽くする。仮想 DOM のランタイムがなく、部品は DOM の操作になる | SolidStart・SvelteKit |
| インクリメンタルハイドレーション（Angular）・lazy hydration（Nuxt） | 2・3 を後回しにする。ブロック・部品ごとに、きっかけが来るまで JS を読まない | Angular で一時的に試しただけ（上） |
| event replay（Angular） | 4 を和らげる。JS が届く前の操作を覚えて流し直す | Angular の全ページ（既定） |
| islands（Astro） | 2・3 をなくす。島でない部分は JS を送らない | なし（下） |
| resumability（Qwik） | 3 をなくす。サーバーの状態を HTML に書き出し、ブラウザは動き直さずに続きから再開する | なし（名前だけ） |

## Astro との比較: islands

[Astro](https://docs.astro.build/en/concepts/islands/) は、ページを既定で **JS なしの HTML** にする。UI の部品（React・Vue・Svelte・Solid などのコンポーネントも使える）は、何も書かなければサーバーで HTML になるだけで、JS は送られない。操作が要る部品にだけ `client:*` の指示を書き、その部品だけを「島」として別々にハイドレーションする。

```astro
---
// Astro のページ（例。このリポジトリのコードではない）
import TaskFilters from '../components/TaskFilters.tsx'
import TaskList from '../components/TaskList.astro'
import Comments from '../components/Comments.tsx'
// tasks・members はこのフロントマターでサーバーから取る（省略）
---
<TaskList tasks={tasks} />                         <!-- HTML だけ。JS なし -->
<TaskFilters client:load members={members} />     <!-- この部品だけハイドレーション -->
<Comments client:visible taskId={1} />            <!-- 画面に入ったらハイドレーション -->
```

- `client:load`（すぐ）・`client:idle`（ブラウザが暇になったら）・`client:visible`（画面に入ったら）などで、島ごとに JS を読む時を決める。島は互いに独立していて、重い島が軽い島を待たせない
- サーバー側にも島がある（server islands）。`server:defer` を付けた部品は、ページの本体と別に後からサーバーで描かれ、それまで fallback を出す。ページの本体はキャッシュしやすく、ユーザーごとの部分だけを後から描く
- 「component island」という言葉は 2019 年に Etsy の Katie Sylor-Miller が使い始め、2020 年に Jason Miller（Preact の作者）が広めた（Astro のドキュメントより）

本人の個人のナレッジベース（okn-pkb）も Astro で作っている。

### ここまでの方式と並べる

| | 既定で JS を送るか | 静的な部分のコード | 部分ごとの選び方 |
| --- | --- | --- | --- |
| CSR（vanilla） | 送る（全部） | ブラウザで動く | なし |
| SSR + ハイドレーション（TanStack Start・React Router・Nuxt・SolidStart・SvelteKit・Angular） | 送る（全部） | ブラウザでもう一度動く | ルート・URL ごとに CSR にできる（観察 4） |
| RSC（Next.js） | Client Component の分だけ | 送らない（描いた結果を RSC Payload で送る） | ファイルごとの `'use client'` |
| インクリメンタルハイドレーション（Angular） | 送る（ブロックの分は後から） | きっかけが来るまで動かない | `@defer` のブロックごとの `hydrate` |
| islands（Astro） | 島の分だけ | 送らない（HTML だけ） | 部品ごとの `client:*` |

RSC と islands は、どちらも「静的な部分のコードを送らない」。違いは境目の引き方で、RSC は **コンポーネントの木の中で**サーバーとクライアントを入れ子にでき（Client Component の `children` に Server Component を入れられる）、ページの遷移も RSC Payload で続ける（SPA のまま）。islands は **ページが主で島が従**で、島どうしは独立し、ページの遷移はふつうの HTML の読み込み（MPA）が既定。このタスク管理のように、画面のほとんどが操作の対象で、絞り込み・作成・楽観的更新が続くアプリでは、島が大きくなって islands の利点が小さくなる。ブログ・ドキュメント・個人のナレッジベースのように、読むのが主で操作が少ないページでは、islands がほぼ JS なしで済む。

## 違いと理由

| | vanilla | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 最初の HTML | 空 | 殻 → ストリーミング | 全部そろえて | 全部そろえて | 全部そろえて | ストリーミング（`deferStream` までは待つ） | 全部そろえて（Promise は後から） | 全部そろえて |
| ハイドレーションのデータ | — | RSC Payload（要素の木） | `$_TSR`（seroval） | turbo-stream | `__NUXT_DATA__`（devalue） | `_$HY.r`（seroval） | `kit.start` の `data`（devalue） | `ng-state`（転送キャッシュ） |
| ブラウザで動き直す部品 | —（最初から描く） | Client Component だけ | 全部 | 全部 | 全部 | 全部（DOM に結び付ける） | 全部（DOM に結び付ける） | 全部（`hydrate` の `@defer` は後で） |
| JS なしで一覧 | 見えない | 見えない | 見える | 見える | 見える | 見える | 見える | 見える |
| ページを CSR にする単位 | （いつも CSR） | 部品（`dynamic` の `ssr: false`） | ルート（`ssr`、木の途中から） | アプリ（`ssr: false`）、ルートは `clientLoader` + `HydrateFallback` | URL（`routeRules`） | アプリ（`ssr`）、部品は `clientOnly` | ルートのファイル（`export const ssr`） | ルート（`renderMode`） |
| ハイドレーションを軽くする仕組み | — | RSC | — | （RSC は実験的） | lazy hydration（部品ごと） | コンパイラ | コンパイラ | インクリメンタルハイドレーション、event replay |

- **Next.js が違う理由**: React の Server Components を前提に、「コンポーネントはサーバーで動くのが既定」に倒した。ハイドレーションの量を減らす代わりに、HTML と RSC Payload の両方で要素の木を送り、ページの遷移でもサーバーで描いた木を受け取る（07・08 章の「サーバーで描き直す」）。PPR とストリーミングで「最初の 1 バイト」を API から切り離せるのも、描画がサーバーにあるから
- **TanStack Start・React Router・Nuxt・SvelteKit・Angular が「全部そろえて」返す理由**: ステータス（404・リダイレクト）とヘッダーを、HTML を流し始める前に決められる（06 章）。その代わり、最初の 1 バイトが一番遅い API に引きずられる。ストリーミングは、待たない部分を開発者が選んだときだけ（SvelteKit の Promise、React Router・TanStack の Promise）
- **SolidStart が「ストリーミングが既定」な理由**: Solid の SSR は最初から非同期の `<Suspense>` を流す作りで、待つ部分は逆に `deferStream` で選ぶ
- **Angular がストリーミングでなく `@defer` で解く理由**: Angular の SSR は「アプリが安定する（待っている仕事がなくなる）まで待って、HTML を 1 回で返す」作り。遅い部分を分けるのは「サーバーで描かない（`@defer`）」か「描くがハイドレーションを遅らせる（`hydrate`）」で、遅いデータを後から流す方法はない
- **Go で言うと**: SSR は `html/template` で全部描いてから `Write` する素朴なハンドラに、ブラウザ用の JSON を足したもの。ストリーミングは `http.Flusher` で殻を先に `Flush` し、遅い部分を同じ応答に後から書く形（Next.js・SolidStart は、それをコンポーネントの `<Suspense>` の境目で自動でやる）。RSC は「テンプレートを実行した結果の木」を JSON にして返す API、islands は「静的な HTML に、`<script>` を部品ごとに少しだけ足す」昔ながらの形を、部品の単位で整理し直したもの

## 動かして確かめる

```sh
pnpm build
pnpm db:migrate && pnpm db:seed
(cd packages/api && node dist/index.js)            # API_DELAY_MS=1000 を付けると観察 3
# 各アプリを本番のサーバーで立てる（ポートは README。Angular は NG_ALLOWED_HOSTS=localhost）
node e2e/rendering/inspect-html.mjs                # 8 つのアプリの /projects/1
SHOW_CHUNKS=1 node e2e/rendering/inspect-html.mjs next solid   # 本文のかたまりの時刻も出す
```

- JS を切った表示は、ブラウザの開発者ツールの「JavaScript を無効にする」（Chrome は Command Menu の Disable JavaScript）で同じものが見える
- ハイドレーションのデータは、ページのソースを開いて上の表の `<script>`（`__NUXT_DATA__`・`ng-state` など）を探す
- ブラウザの観察（JS の量、ハイドレーションのリクエスト）は Playwright で取った。そのスクリプトはリポジトリに入れていない（`e2e/` に `@playwright/test` が入ったので移せる。[11 章](11-testing.md)）

## 読むファイル

- [e2e/rendering/inspect-html.mjs](../e2e/rendering/inspect-html.mjs)・[slow-api-proxy.mjs](../e2e/rendering/slow-api-proxy.mjs) — この章の観察のスクリプト
- [apps/vanilla/index.html](../apps/vanilla/index.html)・[src/app.ts](../apps/vanilla/src/app.ts) — CSR の基準
- [apps/next/app/(authed)/projects/[projectId]/page.tsx](<../apps/next/app/(authed)/projects/[projectId]/page.tsx>)・[task-filters.tsx](<../apps/next/app/(authed)/projects/[projectId]/task-filters.tsx>)・[loading.tsx](<../apps/next/app/(authed)/projects/[projectId]/loading.tsx>) — Server と Client の境目、ストリーミングの境目
- [apps/tanstack/src/routes/\_authed/projects/$projectId/index.tsx](<../apps/tanstack/src/routes/_authed/projects/$projectId/index.tsx>) — `ssr` を書く場所
- [apps/react-router/app/routes/project-tasks.tsx](../apps/react-router/app/routes/project-tasks.tsx)・[react-router.config.ts](../apps/react-router/react-router.config.ts)
- [apps/nuxt/nuxt.config.ts](../apps/nuxt/nuxt.config.ts) — `routeRules` を書く場所
- [apps/solid/src/routes/(authed).tsx](<../apps/solid/src/routes/(authed).tsx>)・[(authed)/projects/[projectId].tsx](<../apps/solid/src/routes/(authed)/projects/[projectId].tsx>) — `deferStream`
- [apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.server.ts](<../apps/svelte/src/routes/projects/[projectId=id]/tasks/[taskId=id]/+page.server.ts>) — Promise のまま返す（ストリーミング）
- [apps/angular/src/app/app.routes.server.ts](../apps/angular/src/app/app.routes.server.ts)・[app.config.ts](../apps/angular/src/app/app.config.ts)・[project/task-detail.html](../apps/angular/src/app/project/task-detail.html) — `renderMode`、`provideClientHydration`、`@defer`
- 公式のドキュメント: [TanStack Start: Selective SSR](https://tanstack.com/start/latest/docs/framework/react/guide/selective-ssr)・[Nuxt: Rendering Modes](https://nuxt.com/docs/4.x/guide/concepts/rendering)・[SvelteKit: Page options](https://svelte.dev/docs/kit/page-options)・[Angular: Incremental Hydration](https://angular.dev/guide/incremental-hydration)・[Astro: Islands architecture](https://docs.astro.build/en/concepts/islands/)。Next.js と React Router はパッケージに同梱の docs（`node_modules/next/dist/docs/`・`node_modules/react-router/docs/`）
