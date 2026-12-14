# frontend-catchup

モダンなフロントエンドの構成を、本質から理解するためのリポジトリ。同じアプリ（チームのタスク管理）の画面を、フレームワークなしの素の TS と 7 つのフレームワークで作り、機能ごとに見比べる。

- 読む人は Go でバックエンドを書いてきたエンジニア。フロントの改修はしてきたが、「なぜそう書くのか」を本質から理解している実感はない
- 各フレームワークの使い方を並べるだけでなく、それぞれが**何の問題をどう解いているか**（レンダリング、ハイドレーション、リアクティビティ、データの流れ）を書く
- それぞれのフレームワークの標準の書き方（公式の create コマンドと公式ドキュメントのやり方）に従う。どれかに寄せて書かない

見比べノートは `docs/`。目次と読む順番は [docs/README.md](docs/README.md)、書き方の対応表は [docs/cheatsheet.md](docs/cheatsheet.md)、作ってみての選び方は [docs/choosing.md](docs/choosing.md)。

## アプリ

| アプリ | パッケージ名 | ポート | フレームワーク（版） | 見どころ |
| --- | --- | --- | --- | --- |
| `packages/api` | `api` | 8787 | Hono 5・Drizzle・SQLite（libSQL）・Better Auth | すべてのアプリが呼ぶ API と型付きクライアント |
| `apps/vanilla` | `vanilla` | 3000 | なし（TypeScript 7 + Vite 8） | 比較の基準。フレームワークが肩代わりしているものを自分で書く |
| `apps/next` | `next-app` | 3001 | Next.js 16.5（React 19） | サーバー中心。Server Components と Server Actions |
| `apps/tanstack` | `tanstack-app` | 3002 | TanStack Start 1.170 / Router 1.171（React 19） | クライアント中心。型安全なルーティングとデータ取得 |
| `apps/react-router` | `react-router-app` | 3003 | React Router 8.5（framework mode、React 19） | loader / action と Web 標準のフォーム |
| `apps/nuxt` | `nuxt-app` | 3004 | Nuxt 4.7（Vue 3.5） | リアクティブな値と規約ベースの構成 |
| `apps/solid` | `solid-app` | 3005 | SolidStart 2.2（Solid 1.9） | シグナル。仮想 DOM なしで細かく更新する |
| `apps/svelte` | `svelte-app` | 3006 | SvelteKit 3.5（Svelte 5） | コンパイラ。runes |
| `apps/angular` | `angular-app` | 3007 | Angular 22.3 | signals、zoneless、DI。業務システムで主流 |

- **React Router は v8。** v7 の framework mode の続きで、v7 で `future.v8_*` のフラグだった変更（ミドルウェアなど）が既定になった。ルートモジュールの書き方は v7 と同じ（[docs/03](docs/03-react-meta-frameworks.md#create-コマンド)）
- フロントエンドの版はどれも、各公式の create コマンドが入れたもの。作ったときのコマンドは [docs/03](docs/03-react-meta-frameworks.md#create-コマンド)・[docs/04](docs/04-other-meta-frameworks.md#create-コマンド)（vanilla は `create-vite` の雛形。[docs/01](docs/01-what-frameworks-solve.md)）。`packages/api` は create コマンドを使わずに組んだ（[docs/00](docs/00-overview.md#技術の選び方)）。Vite を使うアプリはどれも Vite 8（Rolldown）
- `apps/vanilla` は、ログイン・プロジェクトの一覧・タスクの一覧（絞り込み）・タスクの作成まで。タスクの詳細・編集・ステータス・コメントの画面はない（[docs/01](docs/01-what-frameworks-solve.md)）。ほかに 09 章・14 章の実験のページ（`/lab/reactivity`・`/lab/styling`）がある
- `apps/` の下の各アプリの `README.md`（vanilla にはない）は create コマンドが置いたもののまま。動かし方はこの README に従う

## 構成

```
apps/           フロントエンド（アプリごとに 1 つ）
packages/api    API サーバー（Hono + Drizzle + SQLite）と型付きクライアント
e2e/            すべてのアプリに同じシナリオを流す Playwright のテスト（e2e/perf/ に計測、e2e/styling/ に観察のスクリプト）
docs/           機能ごとの見比べノート
```

pnpm workspace と Turborepo のモノレポ。仕組みは [docs/00](docs/00-overview.md#モノレポの仕組み)。

## 見比べる機能

| 機能 | 主に学ぶこと | 章 |
| --- | --- | --- |
| API と型付きクライアント | Hono RPC、エラーの形 | [00](docs/00-overview.md) |
| 素の TS で書く | フレームワークが何を肩代わりしているか | [01](docs/01-what-frameworks-solve.md) |
| create コマンドの生成物 | ルーティングの定義、サーバーとブラウザの境目 | [03](docs/03-react-meta-frameworks.md)・[04](docs/04-other-meta-frameworks.md) |
| ログイン | Cookie のセッション、SSR でのセッションの扱い | [02](docs/02-auth-and-cookies.md)・[05](docs/05-login.md) |
| 画面の構成 | ルーティング、レイアウト、ローディングとエラーの表示 | [06](docs/06-routing-and-layout.md) |
| タスク一覧の絞り込み | データ取得とキャッシュ、URL の検索パラメータ | [07](docs/07-data-fetching.md) |
| タスクの作成・編集 | フォーム、ミューテーション、楽観的更新、再検証 | [08](docs/08-forms-and-mutations.md) |
| リアクティビティ | 再レンダリング・シグナル・コンパイラの違い | [09](docs/09-reactivity.md) |
| レンダリングの方式 | SSR・CSR・RSC・ストリーミング・ハイドレーション、Astro の islands との比較 | [10](docs/10-rendering.md) |
| テスト | コンポーネントのテスト、E2E | [11](docs/11-testing.md) |
| デプロイ先 | アダプター（Nitro、SvelteKit の adapter など）と Vercel | [12](docs/12-deploy-targets.md) |
| ビルドとパフォーマンス | Vite・Turbopack・Rolldown、バンドルサイズ、Lighthouse | [13](docs/13-build-and-performance.md) |
| スタイリング | スコープ（CSS Modules・scoped・Shadow DOM）、SSR での CSS の届け方 | [14](docs/14-styling.md) |

進め方は GitHub の issue を参照。

## 動かし方

Node.js 24 以上と pnpm 12（`package.json` の `packageManager`。Corepack などで合わせる）が要る。

```sh
pnpm install
pnpm db:migrate          # packages/api/local.db にテーブルを作る
pnpm db:seed             # ユーザー 3 人・プロジェクト 2 つ・タスク 30 件を入れ直す
pnpm --filter api build  # アプリが読む型付きクライアント（packages/api/dist）を作る
pnpm --filter api dev    # API を http://localhost:8787 で立てる
pnpm --filter next-app dev   # 別のターミナルでアプリを 1 つ立てる（パッケージ名とポートは上の表）
```

アプリは API の型付きクライアントを `packages/api/dist` から読む（`dist` は `.gitignore` 済みで、`pnpm --filter api dev` は作らない）ので、アプリを `pnpm --filter` で立てる前に `pnpm --filter api build` が要る。API のコードを変えたらもう一度流す（[docs/00](docs/00-overview.md#なぜ-build-してから使うのか)）。`pnpm dev`（Turborepo の `turbo run dev`）は先に `packages/api` をビルドしてから、API と 8 つのアプリを全部まとめて立てる。

API はログインが要る。シードのユーザーは次の 3 人で、パスワードは全員 `password1234`（開発用）。ログインの呼び方（エンドポイント、Cookie、SSR での転送）は [docs/02-auth-and-cookies.md](docs/02-auth-and-cookies.md)。localhost の Cookie はポートを区別しないので、どれか 1 つのアプリでログインすると、ほかのアプリでもログイン中になる。

| メールアドレス | 名前 | メンバーのプロジェクト |
| --- | --- | --- |
| `aoi@example.com` | 佐藤 葵 | 1, 2 |
| `ren@example.com` | 鈴木 蓮 | 1 |
| `yui@example.com` | 高橋 結衣 | 1, 2 |

API を遅く・不安定にして、ローディングとエラーの表示を確かめられる（[docs/00](docs/00-overview.md#遅延と失敗のスイッチ)）。

```sh
API_DELAY_MS=1500 API_FAILURE_RATE=0.3 pnpm --filter api dev
```

### API の URL を変える

アプリは API の URL を環境変数で変えられる（既定は `http://localhost:8787`）。`pnpm dev` でも渡るよう、[turbo.json](turbo.json) の `dev` の `passThroughEnv` に入れてある。

| アプリ | 環境変数 | いつ読むか |
| --- | --- | --- |
| Next.js・TanStack Start・React Router・SolidStart・SvelteKit・Angular | `API_URL` | サーバーで、リクエストのとき（Angular はサーバーで読んだ値をブラウザへ渡す） |
| Nuxt | `NUXT_API_URL`（`runtimeConfig.apiUrl`） | サーバーで、リクエストのとき |
| vanilla | `VITE_API_URL` | ビルドのとき（Vite がクライアントのコードに埋め込む。`turbo.json` の `build` の `env` にも入れている） |

API を別のポートで立てるときは、`PORT`・`BETTER_AUTH_URL` を合わせる。新しいポートでアプリを動かすときは、API の `WEB_ORIGINS` に足す（[docs/02](docs/02-auth-and-cookies.md#api-の側の設定)）。

```sh
PORT=8790 BETTER_AUTH_URL=http://localhost:8790 pnpm --filter api dev
API_URL=http://localhost:8790 pnpm --filter svelte-app dev
```

### チェック

ルートから流す（中身は Turborepo の `turbo run`。`packages/api` の `build` を先に流す）。CI（[.github/workflows/ci.yml](.github/workflows/ci.yml)）は PR と main への push で `typecheck`・`lint`・`test` を流す。

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

`pnpm -r typecheck` のように turbo を通さずに流すときは、先に `pnpm --filter api build` を流す（アプリは API の型を `packages/api/dist` から読む。[docs/00](docs/00-overview.md#なぜ-build-してから使うのか)）。

### E2E

同じシナリオ（ログイン → プロジェクトを開く → 絞り込む → タスクを作る → ステータスを変える → コメントを書く → 読み込み直す → ログアウト）を 8 つのアプリに流す Playwright のテスト（vanilla は画面がないので、ステータス・コメント・読み込み直しを飛ばす。[docs/11](docs/11-testing.md#vanilla-の範囲)）。本番のビルドを立てるので、先に `pnpm build` が要る。API（8787）とアプリ（3000〜3007）は Playwright が立てて止めるので、開発のサーバーは止めておく。仕組みは [docs/11-testing.md](docs/11-testing.md)。

```sh
pnpm --filter e2e exec playwright install chromium   # 初回だけ
pnpm build
pnpm e2e                                    # packages/api/e2e.db を作り直し、API と 8 つのアプリを立てて流す
pnpm e2e --project=next --project=svelte    # テストを流すアプリを選ぶ（サーバーは 8 つとも立つ）
```

CI では main への push のときだけ `e2e` ジョブで流す（PR では流さない）。

### 計測（ビルドの時間・JS の量・Lighthouse）

E2E と同じく本番のビルドと API を立てて測る（Lighthouse はさらに 9333 を使う）。結果は表で出し、`e2e/perf-results/` に JSON でも書く（`.gitignore` 済み）。結果と読み方は [docs/13-build-and-performance.md](docs/13-build-and-performance.md)。

```sh
pnpm perf:build          # ビルドの時間（turbo のキャッシュを外し、アプリごとに 3 回）
pnpm perf                # JS の量と Lighthouse（pnpm perf js-size・pnpm perf lighthouse で片方だけ）
```

React Router のページは雛形のまま Google Fonts を読むので、`pnpm perf` は Google Fonts（fonts.googleapis.com・fonts.gstatic.com）に通信する（外部への通信はこれだけ）。

### 観察（スタイル）

`/lab/styling` の生成されたセレクタと、SSR での CSS の届き方を表で出す（[docs/14-styling.md](docs/14-styling.md)）。E2E と同じく本番のビルドと API を立てる。

```sh
pnpm build
pnpm --filter e2e styling
```

### スキーマを変えたら

スキーマ（`packages/api/src/db/schema.ts`）を変えたら `pnpm --filter api db:generate` でマイグレーションの SQL を作り、`pnpm db:migrate` で当てる。API の一覧は [docs/00-overview.md](docs/00-overview.md)。
