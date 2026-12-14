# frontend-catchup

モダンなフロントエンドの構成を、本質から理解するためのリポジトリ。同じアプリ（チームのタスク管理）の画面を、フレームワークなしの素の TS と 7 つのフレームワークで作り、機能ごとに見比べる。

- 読む人は Go でバックエンドを書いてきたエンジニア。フロントの改修はしてきたが、「なぜそう書くのか」を本質から理解している実感はない
- 各フレームワークの使い方を並べるだけでなく、それぞれが**何の問題をどう解いているか**（レンダリング、ハイドレーション、リアクティビティ、データの流れ）を書く
- それぞれのフレームワークの標準の書き方（公式の create コマンドと公式ドキュメントのやり方）に従う。どれかに寄せて書かない

## アプリ

| アプリ | フレームワーク | 見どころ |
| --- | --- | --- |
| `apps/vanilla` | なし（TS + Vite） | 比較の基準。フレームワークが肩代わりしているものを自分で書く |
| `apps/next` | React + Next.js | サーバー中心。Server Components と Server Actions |
| `apps/tanstack` | React + TanStack Start | クライアント中心。型安全なルーティングとデータ取得 |
| `apps/react-router` | React + React Router v8（framework mode） | loader / action と Web 標準のフォーム |
| `apps/nuxt` | Vue + Nuxt | リアクティブな値と規約ベースの構成 |
| `apps/solid` | Solid + SolidStart | シグナル。仮想 DOM なしで細かく更新する |
| `apps/svelte` | Svelte 5 + SvelteKit | コンパイラ。runes |
| `apps/angular` | Angular | signals、zoneless、DI。業務システムで主流 |

すべてのアプリは同じ API（`packages/api`）を呼ぶ。

## 構成

```
apps/           フロントエンド
packages/api    API サーバー（Hono + Drizzle + SQLite）と型付きクライアント
e2e/            すべてのアプリに同じシナリオを流す Playwright のテスト
docs/           機能ごとの見比べノート
```

## 見比べる機能

| 機能 | 主に学ぶこと |
| --- | --- |
| ログイン | Cookie のセッション、SSR でのセッションの扱い |
| 画面の構成 | ルーティング、レイアウト、ローディングとエラーの表示 |
| タスク一覧の絞り込み | データ取得とキャッシュ、URL の検索パラメータ |
| タスクの作成・編集 | フォーム、ミューテーション、楽観的更新、再検証 |
| リアクティビティ | 再レンダリング・シグナル・コンパイラの違い |
| レンダリングの方式 | SSR・CSR・RSC・ストリーミング・ハイドレーション、Astro の islands との比較 |
| デプロイ先 | アダプター（Nitro、SvelteKit の adapter など）と Vercel |
| テスト | コンポーネントのテスト、E2E |
| ビルドとパフォーマンス | Vite・Turbopack・Rolldown、バンドルサイズ |

進め方は GitHub の issue を参照。

## 動かし方

Node.js 24 以上と pnpm 12（`package.json` の `packageManager`。Corepack などで合わせる）が要る。

```sh
pnpm install
pnpm db:migrate          # packages/api/local.db にテーブルを作る
pnpm db:seed             # ユーザー 3 人・プロジェクト 2 つ・タスク 30 件を入れ直す
pnpm --filter api dev    # API を http://localhost:8787 で立てる
```

API はログインが要る。シードのユーザーは次の 3 人で、パスワードは全員 `password1234`（開発用）。ログインの呼び方（エンドポイント、Cookie、SSR での転送）は [docs/02-auth-and-cookies.md](docs/02-auth-and-cookies.md)。

| メールアドレス | 名前 | メンバーのプロジェクト |
| --- | --- | --- |
| `aoi@example.com` | 佐藤 葵 | 1, 2 |
| `ren@example.com` | 鈴木 蓮 | 1 |
| `yui@example.com` | 高橋 結衣 | 1, 2 |

API を遅く・不安定にして、ローディングとエラーの表示を確かめられる。

```sh
API_DELAY_MS=1500 API_FAILURE_RATE=0.3 pnpm --filter api dev
```

チェックはルートから流す（中身は Turborepo の `turbo run`）。

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

E2E（同じシナリオを 8 つのアプリに流す Playwright のテスト）は、本番のビルドと API を自分で立てて流す。開発のサーバーは止めておく。仕組みは [docs/11-testing.md](docs/11-testing.md)。

```sh
pnpm --filter e2e exec playwright install chromium   # 初回だけ
pnpm build
pnpm e2e                 # packages/api/e2e.db を作り直し、API と 8 つのアプリを立てて流す
```

ビルドの時間・ブラウザに送られる JS の量・Lighthouse は、スクリプトで測れる（E2E と同じく本番のビルドと API を立てる）。結果と読み方は [docs/13-build-and-performance.md](docs/13-build-and-performance.md)。

```sh
pnpm perf:build          # ビルドの時間（turbo のキャッシュを外し、アプリごとに 3 回）
pnpm perf                # JS の量と Lighthouse（pnpm perf js-size・pnpm perf lighthouse で片方だけ）
```

スキーマ（`packages/api/src/db/schema.ts`）を変えたら `pnpm --filter api db:generate` でマイグレーションの SQL を作り、`pnpm db:migrate` で当てる。API の一覧とモノレポの仕組みは [docs/00-overview.md](docs/00-overview.md)。

| アプリ | ポート |
| --- | --- |
| `packages/api` | 8787 |
| `apps/vanilla` | 3000 |
| `apps/next` | 3001 |
| `apps/tanstack` | 3002 |
| `apps/react-router` | 3003 |
| `apps/nuxt` | 3004 |
| `apps/solid` | 3005 |
| `apps/svelte` | 3006 |
| `apps/angular` | 3007 |

React の 3 アプリのパッケージ名は `next-app`・`tanstack-app`・`react-router-app`（`pnpm --filter next-app dev` のように使う）。アプリは API の URL を環境変数 `API_URL` で変えられる（既定 `http://localhost:8787`）。

Nuxt・SolidStart・SvelteKit・Angular のパッケージ名は `nuxt-app`・`solid-app`・`svelte-app`・`angular-app`（`pnpm --filter nuxt-app dev` のように使う）。API の URL は、Nuxt は `NUXT_API_URL`、他の 3 つは `API_URL` で変えられる（既定 `http://localhost:8787`）。生成物の比較は [docs/04-other-meta-frameworks.md](docs/04-other-meta-frameworks.md)。

`apps/vanilla` のパッケージ名は `vanilla`。API の URL は `VITE_API_URL` で変えられる（既定 `http://localhost:8787`。Vite がビルドのときにクライアントのコードに埋め込むので、`turbo.json` の `build` の `env` にも入れている）。素の TS で書いて困ったことと、各フレームワークの章への地図は [docs/01-what-frameworks-solve.md](docs/01-what-frameworks-solve.md)。
