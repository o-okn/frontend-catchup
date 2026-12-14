# 11. テスト: コンポーネントのテストと E2E

## やりたいこと

- 各アプリの単体・コンポーネントのテスト（`pnpm -r test`、05〜10 章の「テスト」）と、ブラウザで全部をつないで流す E2E の役割を分ける
- 1 つのシナリオを 8 つのアプリに流す: **ログイン → プロジェクトを開く → タスクを絞り込む → タスクを作る → ステータスを変える → コメントを書く → ログアウト**
- アプリごとの差（URL、ラベル、ない画面）は小さな設定で吸収し、テストの本体は 1 つにする。要素はアクセシブルなロールとラベルで探す
- フレームワークによって「何がテストしやすく、何が E2E でしか確かめられないか」が違う。その違いがどこから来るかを書く

## 素の TS ならこう

vanilla のテストは Vitest + happy-dom（Node.js の中の DOM）で、`fetch` を偽物に差し替える（[01 章](01-what-frameworks-solve.md#テスト)）。ページは「`root` の要素と `fetch` を受け取って DOM を作る関数」なので、そのまま呼んで DOM を見ればよい。フレームワークの実行環境（ルーター、サーバー、コンパイラ）がないので、テストの環境を作る手間はほとんどない。

その代わり、テストできるのは「自分が書いた DOM の操作」だけで、本物のブラウザの挙動（フォーカス、`history`、Cookie、CORS）と本物の API は通らない。そこは E2E で確かめる。これは 7 つのフレームワークでも同じで、違うのは「フレームワークの実行環境を、テストの中でどこまで再現できるか」。

## 役割分担

| | コンポーネント・単体のテスト（各アプリの `pnpm test`） | E2E（`e2e/`、`pnpm e2e`） |
| --- | --- | --- |
| 動かすもの | 部品・関数・ルートの関数（loader・action・`load`）を 1 つずつ | 本番のビルドの 8 つのアプリ + 本物の API + 本物の DB + Chromium |
| API | 立てない。`fetch` を差し替える（`vi.stubGlobal`・`registerEndpoint`・`HttpTestingController`） | 立てる。実行ごとにシードだけの DB を作り直す |
| 確かめること | 分岐の網羅: 401・403・404・422・503 の振り分け、送った本文・Cookie・Origin、URL の読み方、二重送信、エラーの文言 | つながること: ログインの Cookie が SSR に届く、ルーティングとガード、フォームが API まで届いて画面が変わる、読み込み直しても残っている |
| 苦手なこと | フレームワークの実行環境に頼るもの（`async` な Server Component、ルーターの遷移、ハイドレーション、Cookie の行き来） | 分岐を全部流すこと（遅い・データの準備が要る）、失敗の原因の切り分け |
| 速さ | 1 アプリ 1〜4 秒（30〜60 件） | 8 アプリで約 10 秒（ビルド済み、4 並列。サーバーの起動を含む） |
| いつ流すか | PR ごと（CI の `check`） | main への push（CI の `e2e`）とローカル |

E2E は「1 本の太いシナリオで、つなぎ目が全部つながっていること」だけを見る。422 の表示やエラーの文言のような分岐は、各アプリのテストに任せる（08 章の「テスト」）。

## E2E の作り

```
e2e/
  package.json          @playwright/test だけ。スクリプトは test:e2e（pnpm -r test では流れない）
  playwright.config.ts  webServer（API と 8 つのアプリ）と、アプリごとのプロジェクト
  apps.ts               アプリごとの差（ポート・起動コマンド・ラベル・ない画面）
  scripts/reset-db.mjs  E2E 用の DB を作り直す
  tests/fixtures.ts     `app`（apps.ts の 1 つ）をテストに渡す
  tests/scenario.spec.ts  シナリオ（1 つ）
  rendering/            10 章の観察のスクリプト（依存なし。E2E のテストではない）
```

### API とアプリの起動: `webServer`

Playwright の `webServer` に 9 つのサーバーを並べた（[playwright.config.ts](../e2e/playwright.config.ts)）。

- **API**: `packages/api` で、`DATABASE_URL=file:e2e.db` にして [reset-db.mjs](../e2e/scripts/reset-db.mjs)（ファイルを消して `db:migrate` → `db:seed`）を流してから `node dist/index.js`。開発の `local.db` には触らない（URL に `e2e` が入っていなければ止まる）
- **8 つのアプリ**: 本番のビルドを、各アプリの本番のサーバーで立てる（`vite preview`・`next start`・`react-router-serve`・Nitro の `.output/server/index.mjs`・Angular の Express）。`PORT` は env で渡す。Angular の SSR のサーバーには `NG_ALLOWED_HOSTS=localhost` が要る（[09 章](09-reactivity.md#動かして確かめる)）
- 開発のサーバーではなく本番のビルドにした。開発のサーバーは最初のアクセスでページをコンパイルして遅く、React の StrictMode などで挙動も少し違う。Next.js の同梱の docs（`node_modules/next/dist/docs/app/guides/testing/playwright.md`）も「本番のコードに対して流す」ことを勧めている。そのため、先に `pnpm build` が要る
- `reuseExistingServer: false`。開発の API が 8787 で動いていると、DB を作り直せないので、そのまま失敗させる（「ポートが使われている」と出る）。開発のサーバーを止めてから流す

### アプリごとの差: `apps.ts`

[apps.ts](../e2e/apps.ts) の設定は 4 つだけ。テストはこれを見て分岐する。

| 設定 | 何の差 | 値 |
| --- | --- | --- |
| `port`・`start`・`env` | 立て方 | 上の通り |
| `mutations` | 作成・ステータス・コメントの画面の形 | 7 つは `'pages'`（「タスクを作る」のリンク → 作成の画面 → 詳細）。vanilla は `'inline'`（一覧の下のフォームで作るだけ） |
| `filterLabels` | 絞り込みの入力欄のラベル | 7 つは「キーワード」「ステータス」。vanilla は「検索」「状態」 |
| `filterButton` | 「絞り込む」ボタン | 7 つはある（フォームを送ると URL が変わる、07 章）。vanilla はない（入力のたびに URL を書き換える） |

URL は 8 つで同じ（`/login`、`/projects/1`、`/projects/1/tasks/new`。07 章で検索パラメータの名前も揃えた）。プロジェクトの一覧は 7 つが `/`、vanilla が `/projects` だが、シナリオはリンクを押して進むので設定は要らない。

7 つのフレームワークは、08 章で画面の文言と aria（`aria-pressed`・`aria-label="送信中のコメント"` など）を揃えてあったので、マークアップを直す必要はなかった。ロールとラベルの木（Playwright の `ariaSnapshot`）を並べると、7 つの差は Next.js のルートのアナウンサー（`role="alert"`）と Nuxt のアナウンサー（`role="status"`）だけだった。

### vanilla の範囲

vanilla（#3）には、タスクの詳細・ステータスの変更・コメントの画面がない（01 章の範囲）。画面を足すのはこの章の「マークアップを直す」の範囲を超えるので、vanilla は **ログイン → プロジェクトを開く → 絞り込む → 一覧の下のフォームで作る（作ったものを検索して一覧に出ることを確かめる） → ログアウト** までにした。飛ばしたステップは、テストの結果に `skipped-steps` の注記で残る。

### 要素の探し方

ロールとアクセシブルな名前で探す（`getByRole('textbox', { name: 'タイトル', exact: true })`、`getByRole('button', { name: '完了にする' })`）。CSS のクラスや `data-testid` は使わない。8 つでクラスも DOM の形も違うが、ロールと名前は同じだから、1 つのテストで流せる。ステータスは `aria-pressed` で、送信中のコメントは `aria-label` で見る。

1 つだけはまった: 最初は `getByLabel('タイトル')` で探していて、Next.js だけ「2 つに当たる」で落ちた。`getByLabel` は既定で**部分一致**で、ラベルの中の `<select>` の選択肢の文字も名前に入る。「並べ替え」の `<select>` の名前が「並べ替え作成日更新日期限優先度タイトル」になり、「タイトル」に当たった。Next.js だけで起きたのは、作成の画面に移る途中で、一覧（並べ替えのある画面）と作成のフォームが一瞬並んで出ていたため。入力欄はロールで、名前は `exact: true` で探すようにした。

### アプリ間でデータがぶつからないように

8 つのアプリが同じ API・同じ DB・同じユーザー（葵）を使い、4 並列で書き込む。

- **作るものの名前にアプリ名と乱数を入れる**: `E2E next のタスク 1a2b3c4d`。リトライしても名前がぶつからない
- **シードのデータだけに当たる条件で絞り込む**: キーワード「ワイヤーフレーム」+ 完了 → シードの 1 件だけ。他のアプリが作るタスクの名前には入らないので、何件作られていても 1 件
- **一覧の件数を数えない**: 他のアプリが同じプロジェクトにタスクを足していくので、絞り込む前の件数は実行の順番で変わる
- **書き込むのは自分が作ったタスクだけ**: ステータスとコメントは作ったタスクにだけ。シードのタスクは変えない
- **テストごとに新しい browser context**: localhost の Cookie はポートを区別しない（[02 章](02-auth-and-cookies.md#origin-と-site-は違う)）。同じ context で 2 つのアプリを開くと、片方のログアウトがもう片方のセッションを消す。Playwright の `page` はテストごとに新しい context を作るので、そのまま使っている。8 つのテストはそれぞれ自分のセッションでログインし、ログアウトでは自分のセッションの行だけが消える
- **DB は実行ごとに作り直す**: 何回流しても同じ状態から始まる

ワーカーはローカル 4・CI 2（`fullyParallel`）。`--workers=8 --repeat-each=2`（同じシナリオを 16 本同時に近い形で）と `--workers=1` でも通ることを確かめた。

### 確かめた時間

`--workers=1` で流したときの各ステップの時間（ms、ビルド済みの本番のサーバー、ローカルの Mac）。速さを比べるための計測ではない（1 回きり、API の遅延なし）。

| アプリ | ログイン | プロジェクトを開く | 絞り込む | 作る | ステータス | コメント | 読み込み直し | ログアウト | 合計 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| vanilla | 198 | 54 | 809 | 868 | — | — | — | 77 | 2071 |
| Next.js | 1423 | 849 | 65 | 958 | 18 | 400 | 352 | 83 | 4197 |
| TanStack Start | 229 | 46 | 44 | 171 | 49 | 70 | 39 | 82 | 774 |
| React Router | 493 | 38 | 43 | 173 | 64 | 71 | 80 | 90 | 1097 |
| Nuxt | 235 | 114 | 44 | 225 | 39 | 61 | 59 | 133 | 957 |
| SolidStart | 227 | 45 | 43 | 122 | 27 | 58 | 29 | 76 | 672 |
| SvelteKit | 207 | 60 | 43 | 176 | 23 | 59 | 35 | 92 | 740 |
| Angular | 248 | 44 | 44 | 123 | 64 | 54 | 58 | 85 | 766 |

- vanilla の絞り込みと作るが長いのは、検索欄の 300ms のデバウンス（01 章）を 2 回待つため
- Next.js のステータスが 18ms なのは `useOptimistic` で押した瞬間に変わるから（08 章）。確定したかは「読み込み直し」で見ている。Next.js のログイン・プロジェクトを開く・作るが長い理由は確かめていない（ログインの後の `/` と作成の後の詳細は、どちらも動的に描くページへの移動）

### CI

`.github/workflows/ci.yml` の `e2e` ジョブ。全部をビルドして 9 つのサーバーを立てるので、**main への push のときだけ**（PR では今まで通り `check` だけ）。`pnpm build` → `playwright install --with-deps chromium` → `pnpm e2e`。CI ではリトライ 1 回、失敗したら HTML のレポート（trace 付き）を artifact に上げる。

## 各フレームワークではこう: テストのしやすさ

05〜08 章の「テスト」から、テストのしやすさの差だけを抜き出す。

### Next.js

- `async` な Server Component は Vitest で描けない（同梱の `docs/app/guides/testing/vitest.md` が E2E を勧めている）。だからデータを取る `async` の部品と、描くだけの同期の部品（`ProjectListView`）に分けて、後者だけをテストした（03 章）
- Server Action と `proxy.ts` は関数として呼べるが、`headers()`・`cookies()`・`redirect()`・`revalidatePath()` がリクエストの文脈に頼るので `vi.mock` で差し替える（05・08 章）。`redirect()` は例外を投げるので、テストでも投げた例外を見る
- 同じ docs が、ルーターの遷移と pending の状態は jsdom で動かないので Playwright で確かめるよう書いている
- E2E が一番効くフレームワーク。Server Component から Client Component への受け渡し、`useOptimistic` が確定するところは、E2E でしか通らない

### TanStack Start

- `createServerFn` は Vite のプラグインが「サーバーでは関数、ブラウザでは RPC」に書き換える前提なので、プラグインを通さないテストでは `vi.mock` で「validator → handler を呼ぶだけ」にする（05・08 章）
- `<Link>` はルーターの中でしか描けないので、`createRouter` + `createMemoryHistory` で包む（06 章）
- `src/routes/` の中のテストは、名前を `-` で始めてルートの生成から外す

### React Router

- loader・action・middleware は `Request` → `Response` の関数なので、何も差し替えずにそのまま呼べる。一番テストしやすい（05 章）
- ルートモジュールの部品は `createRoutesStub` で描くが、公式の docs（同梱の `docs/start/framework/testing.md`）はルート全体は E2E で確かめるよう書いている

### Nuxt

- `useFetch` や自動 import は Nuxt の中でしか動かないので、`@nuxt/test-utils` で Nuxt の環境を立て、ページを `renderSuspended` で丸ごと描く。サーバールートは `registerEndpoint` で差し替える（04 章）
- ページ・ミドルウェアを本物のまま動かせる代わりに、サーバールート（Nitro）は単体でテストしていない。E2E で初めて、サーバールート → API がつながっていることを確かめた

### SolidStart

- `query`・`action` はルーターの中でしか呼べないので、中身を `"use server"` の外の関数に分けてテストし、`getRequestEvent` を `vi.mock` で差し替える（05・08 章）
- `<A>` を描くには `MemoryRouter` で包む関数が要る（06 章）

### SvelteKit

- `load`・form actions・`+server.ts` は「イベントを受けて値を返すか `redirect` を投げる」関数なので、何も差し替えずにそのまま呼べる。React Router と並んでテストしやすい
- `+page.svelte` には `data` を props で渡して描く。create コマンドの既定は Vitest のブラウザモード（本物の Chromium）だが、jsdom + `@testing-library/svelte` に替えた（04 章）

### Angular

- DI で `HttpClient` の下を `HttpTestingController` に差し替え、アプリと同じルートと設定で `RouterTestingHarness` を動かせる。ガード・遷移・フォームの操作・楽観的更新まで、ブラウザなしで一番広く確かめられる（06・08 章）
- `ng test` は Vitest（`@angular/build:unit-test`）。手元では他のアプリ（1〜2 秒）より少し遅く、1 回 4 秒だった

## 違いと理由

| | vanilla | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| テストの道具 | Vitest + happy-dom | Vitest + jsdom + Testing Library | 同左 | 同左 | Vitest + `@nuxt/test-utils`（happy-dom） | Vitest + jsdom + `@solidjs/testing-library` | Vitest + jsdom + `@testing-library/svelte` | `ng test`（Vitest）+ jsdom + `@testing-library/angular` |
| サーバー側のコードをそのまま呼べるか | —（サーバーがない） | 呼べるが `next/*` を `vi.mock` | `createServerFn` を `vi.mock` | そのまま（`Request` → `Response`） | サーバールートは単体でテストしない | 中身を分けて `getRequestEvent` を `vi.mock` | そのまま（イベント → 値） | —（書き込みはブラウザから API を直接） |
| API の差し替え | `fetch` を偽物に | `vi.stubGlobal('fetch')` | 同左 | 同左 | `registerEndpoint` | `vi.stubGlobal('fetch')` | 同左 | `HttpTestingController`（DI） |
| ページ全体を描けるか | 描ける（ただの関数） | 描けない（`async` の部品） | ルーターで包めば | `createRoutesStub` で | 描ける（Nuxt の環境） | ルーターで包めば | `data` を渡せば | 描ける（`RouterTestingHarness`） |
| E2E で初めて通るもの | Cookie と CORS、本物の `history` | Server/Client の境目、Server Action の往復、`useOptimistic` の確定 | サーバー関数の RPC、`router.invalidate` | action の後の再検証 | サーバールート → API | `"use server"` の RPC、single flight | `use:enhance` と再検証 | SSR からハイドレーションへの受け渡し |

- **差の出どころは「サーバーとクライアントの境目をフレームワークがどう作っているか」**。React Router と SvelteKit は境目を Web 標準の `Request`・`Response`（とフォーム）にしたので、境目の片側をただの関数として呼べる。Next.js・TanStack Start・SolidStart は境目をコンパイラ（`"use server"`・`createServerFn` の書き換え）で作るので、テストではその書き換えを `vi.mock` でまねることになる
- **Nuxt と Angular は「フレームワークの環境ごとテストに持ち込む」**。Nuxt は `@nuxt/test-utils` の Nuxt 環境、Angular は DI。環境を作る手間はあるが、ページを本物のまま動かせる
- **E2E はどれにも同じ形で効く**。テストはロールと名前しか見ないので、フレームワークの違いがテストに出ない。違いが出たのは「どの画面があるか」（vanilla）と「ラベルの文言」（vanilla）だけで、それは 08 章で文言と aria を揃えた結果。揃えていなければ、設定の差はもっと大きくなっていた
- **Go で言うと**: 単体のテストは `httptest.NewRecorder()` でハンドラを直接呼ぶテスト、E2E は `docker compose up` した上で外から叩く結合テスト。React Router・SvelteKit のサーバー側は `http.HandlerFunc` と同じ形なので前者が素直に書ける。Next.js の Server Action は「ハンドラの中で `context` からリクエストを取り出す」作りなので、その `context` を偽物にする必要がある

## lint が見ているもの

`pnpm lint`（CI の `check` ジョブでも流す）は 10 のパッケージ全部で ESLint を流す。型の誤りは `typecheck` が見るので、lint が見るのは「型は合っているが書き方が危ない・古い」もの。設定は共通にせず、各パッケージに置いた。

| パッケージ | `lint` | 設定の出どころ | 主に見ているもの |
| --- | --- | --- | --- |
| `packages/api`・vanilla・`e2e` | `eslint .` | 公式の勧めがないので、typescript-eslint の Getting Started のまま（`@eslint/js` と `tseslint.configs.recommended`）。`e2e` の `.mjs` だけ Node のグローバル（`globals`） | 使っていない変数、`any`、空のパターンなど JS と TS の基本 |
| Next.js | `eslint` | create コマンド（`eslint-config-next` の `core-web-vitals`・`typescript`） | React の hooks の規則、`<img>` や `<a>` の代わりに `next/image`・`next/link`、a11y |
| TanStack Start | `eslint` | create コマンド（`@tanstack/eslint-config`。create コマンドが切ったルールのまま） | TS の基本と import の書き方 |
| React Router | `eslint .` | 公式の勧めがないので、typescript-eslint のまま + `eslint-plugin-react-hooks` の `recommended` | hooks の規則（呼ぶ順、依存の配列）、React Compiler の前提（effect の中で同期に `setState` しない など） |
| Nuxt | `eslint .` | `@nuxt/eslint`（create コマンドで選んだモジュール。`.nuxt/eslint.config.mjs` を生成する） | Vue の SFC の書き方（`eslint-plugin-vue`）と TS |
| SolidStart | `eslint .` | 公式の勧めがないので、typescript-eslint のまま | TS の基本 |
| SvelteKit | `prettier --check . && eslint .` | create コマンドの `sv add eslint`（型情報を使う `recommendedTypeChecked`） | `.svelte` の書き方（`eslint-plugin-svelte`）と、型を使う TS の規則（`await` し忘れた Promise など） |
| Angular | `ng lint && prettier --check .` | `ng add angular-eslint --skip-confirmation --skip-install`（`angular.json` に `lint` を足し、`eslint.config.js` を置く） | Angular の書き方（セレクターの接頭辞、`output` に DOM のイベント名を使わない など）とテンプレートの a11y |

- **React Router**: hooks の規則のうち `set-state-in-effect` が、コメントのフォーム（送り始めたら数を 1 増やす）に掛かった。前の描画の `fetcher.state` を state に持って、描画の中で比べて数える形（React のドキュメント「You Might Not Need an Effect」の「props が変わったときに state を調整する」）に直した。DOM を空にする `reset()` は effect に残した
  - 雛形の `meta({}: Route.MetaArgs)` は `no-empty-pattern`（空の分割代入）に掛かるので、引数を取らない `meta()` にした
- **`packages/api`**: [src/client.ts](../packages/api/src/client.ts) の `const client = hc<...>('')` は、Hono のドキュメントの「型を取るためだけの値」の書き方で、`no-unused-vars` に掛かる（型の位置でしか使わない）。書き方は Hono のドキュメントのまま残し、その行だけ `eslint-disable-next-line` にした
- **SolidStart**: `no-unassigned-vars` を `.tsx` で切った。`let form; <form ref={form}>` は Solid のコンパイラが代入に書き換えるが、ESLint はコンパイル前のコードを見るので「代入されない変数」に見える。Solid に固有の書き方を lint が知らない例
- **Angular**: 行の部品は `<li app-lab-task-row>`（`<ul>` の直下に `<li>` を置くための属性のセレクター）なので、`component-selector` に属性も許した。`output` の名前 `toggle` は DOM の `toggle` イベントと同じなので `toggled` にした。`ng add` の設定は typescript-eslint の `stylistic` も入れるので、オブジェクトの形の `type` を `interface` にした（`--fix` のまま）
- **TypeScript 7 と typescript-eslint**: typescript-eslint は TypeScript のコンパイラの API で TS を読む。TypeScript 7（Go で書き直した版、`packages/api`・vanilla が使う）はまだ JS の API を持たないので、TypeScript のブログ（Announcing TypeScript 7.0）の勧めどおり、`typescript` を `@typescript/typescript6` の別名にし、TypeScript 7 は `@typescript/native` の別名で入れた。`tsc` は TypeScript 7、`typescript` を import する道具（typescript-eslint）は 6.0 の API を読む。`e2e` も同じにした
- `e2e` は `typecheck`（`tsc`）も足した。ルートの `tsconfig.base.json` を継ぐ

## 動かして確かめる

```sh
pnpm install
pnpm --filter e2e exec playwright install chromium   # 初回だけ。Chromium（headless shell）を入れる
pnpm build                                           # E2E は本番のビルドを立てる
pnpm e2e                                             # API（8787）と 8 つのアプリ（3000〜3007）を立てて流し、止める
pnpm e2e --project=next --project=svelte             # アプリを選ぶ
pnpm e2e --ui                                        # Playwright の UI で 1 ステップずつ見る
```

- 開発のサーバー（`pnpm dev`、`pnpm --filter api dev`）が同じポートで動いていると失敗する。止めてから流す
- アプリのコードを変えたら `pnpm build` し直す（E2E は `dist`・`.output`・`.next` などのビルドの結果を立てる）
- 失敗すると `e2e/test-results/` に trace が残る。`pnpm --filter e2e exec playwright show-trace <trace.zip>` で、各ステップの DOM とネットワークが見える

## 読むファイル

- [e2e/tests/scenario.spec.ts](../e2e/tests/scenario.spec.ts) — シナリオ
- [e2e/apps.ts](../e2e/apps.ts) — アプリごとの差
- [e2e/playwright.config.ts](../e2e/playwright.config.ts) — `webServer` とプロジェクト
- [e2e/scripts/reset-db.mjs](../e2e/scripts/reset-db.mjs) — E2E 用の DB を作り直す
- [.github/workflows/ci.yml](../.github/workflows/ci.yml) — `e2e` ジョブ
- lint の設定: [packages/api](../packages/api/eslint.config.mjs)・[vanilla](../apps/vanilla/eslint.config.mjs)・[React Router](../apps/react-router/eslint.config.mjs)・[SolidStart](../apps/solid/eslint.config.mjs)・[Angular](../apps/angular/eslint.config.js)・[e2e](../e2e/eslint.config.mjs)
- 各アプリのテスト: [01 章](01-what-frameworks-solve.md#テスト)（vanilla）、[03 章](03-react-meta-frameworks.md#テスト)・[04 章](04-other-meta-frameworks.md#テスト)（道具）、[05 章](05-login.md#テスト)〜[08 章](08-forms-and-mutations.md#テスト)（機能ごと）
