# 00. リポジトリの読み方と API

## このリポジトリの読み方

同じ「チームのタスク管理」の画面を、素の TS（`apps/vanilla`）と 7 つのフレームワークで作る。読む順番のおすすめは次のとおり。

1. この章で API の形をつかむ。すべてのアプリは同じ API を呼ぶので、画面側のコードを読むときに「何のデータを取っているか」で迷わなくなる
2. `apps/vanilla` と、その章のノートを読む。フレームワークが肩代わりしているもの（状態と DOM の同期、ルーティング、データ取得のキャッシュなど）を自分で書くとどうなるかを先に見る
3. `docs/` の各章を、気になる機能から読む。各章は「やりたいこと → 素の TS ならこう → 各フレームワークではこう → 違いと理由 → 読むファイル」の順に並んでいる

章の一覧と、目的ごとの読む順番は [docs/README.md](README.md)。書き方の対応は[早見表](cheatsheet.md)、作ってみての選び方は[フレームワークの選び方](choosing.md)。

### ディレクトリ

```
apps/           フロントエンド（アプリごとに 1 つ）
packages/api    API サーバー（Hono + Drizzle + SQLite）と型付きクライアント
e2e/            すべてのアプリに同じシナリオを流す Playwright のテスト
docs/           機能ごとの見比べノート
```

### モノレポの仕組み

- **pnpm workspace**（[pnpm-workspace.yaml](../pnpm-workspace.yaml)）: `apps/*`・`packages/*`・`e2e` を 1 つのリポジトリで管理する。アプリは `"api": "workspace:*"` と書くと、npm に公開せずに `packages/api` をそのまま依存にできる。Go のモジュールで言えば、`replace` でローカルのディレクトリを指すのに近い
- **Turborepo**（[turbo.json](../turbo.json)）: `pnpm dev` / `build` / `typecheck` / `test` / `lint` は `turbo run <タスク>` になり、各パッケージの `package.json` にある同じ名前のスクリプトを依存の順に流す。変わっていないパッケージは結果をキャッシュから返す
  - `typecheck`・`lint`・`test`・`dev` は `^build`（依存しているパッケージの `build`）の後に走る。アプリは `packages/api` が `build` で出力した型定義（`dist/*.d.ts`）を読むため（理由は後述）
  - 新しいアプリは、`package.json` に `dev`・`build`・`typecheck`・`test`・`lint` のスクリプトを揃えればそのまま乗る。`build` の出力先が `dist`・`build`・`.output`・`.next` 以外なら、そのアプリに `turbo.json`（`"extends": ["//"]`）を置いて `outputs` を足す
  - Turborepo は既定で環境変数を絞る（strict モード）。`dev` で使う変数は `passThroughEnv` に書いてある
- **TypeScript**: ルートの [tsconfig.base.json](../tsconfig.base.json) に strict などの基本設定を置く。各アプリは create コマンドが作った tsconfig を使ってよい

## API（`packages/api`）

### 技術の選び方

| 役割 | 使うもの | ひとこと |
| --- | --- | --- |
| HTTP | [Hono](https://hono.dev) | Web 標準の `Request` → `Response` の関数としてアプリを書く。Node.js では `@hono/node-server` が `node:http` とつなぐ |
| DB | SQLite（libSQL のファイル） | `packages/api/local.db` に置く。サーバーを立てずに済む |
| ORM | Drizzle | スキーマを TS で書き、SQL に近い形でクエリを書く。マイグレーションは `drizzle-kit` が SQL ファイルとして出す |
| 入力の検証 | Zod + `@hono/zod-validator` | 検証の結果がそのまま型になり、クライアントの型にも流れる |
| テスト | Vitest | サーバーを立てずに `app.request()` で `Request` を渡して `Response` を確かめる |

### ファイル

| ファイル | 中身 |
| --- | --- |
| [src/app.ts](../packages/api/src/app.ts) | `createApp()`。CORS・Better Auth・ミドルウェアとルートを組み立てる。DB を引数で受け取るので、テストでは一時ファイルの DB を渡せる |
| [src/auth/auth.ts](../packages/api/src/auth/auth.ts) | Better Auth の設定（ログイン・セッション）。詳しくは [02-auth-and-cookies.md](02-auth-and-cookies.md) |
| [src/middleware/auth.ts](../packages/api/src/middleware/auth.ts) | セッションの確認（401）と Origin の確認（403） |
| [src/index.ts](../packages/api/src/index.ts) | 環境変数を読み、`serve()` で 8787 番ポートに立てる |
| [src/routes/](../packages/api/src/routes) | エンドポイント。`projects.ts` と `tasks.ts` |
| [src/queries/](../packages/api/src/queries) | Drizzle のクエリ |
| [src/lib/schemas.ts](../packages/api/src/lib/schemas.ts) | 入力の Zod スキーマ |
| [src/db/schema.ts](../packages/api/src/db/schema.ts) | テーブルの定義 |
| [src/db/seed.ts](../packages/api/src/db/seed.ts) | シード（ユーザー 3 人とそのパスワード、プロジェクト 2 つ、タスク 30 件） |
| [src/client.ts](../packages/api/src/client.ts) | 型付きクライアント（`api/client` として export） |
| [drizzle/](../packages/api/drizzle) | `drizzle-kit generate` が出したマイグレーションの SQL |
| [test/](../packages/api/test) | Vitest のテスト |

### データモデル

```
users ─┬─< project_members >─ projects ─┬─< tasks ─┬─< comments >─ users
       │                                └─< tags   └─< task_tags >─ tags
       ├─< tasks.assignee_id
       ├─< sessions   (Better Auth: ログイン中のセッション)
       └─< accounts   (Better Auth: パスワードのハッシュ)
```

- `tasks`: `title`・`body`・`status`（`todo` / `doing` / `done`）・`priority`（`low` / `medium` / `high`）・`due_at`（`YYYY-MM-DD`、なしは `null`）・`assignee_id`
- `tags` はプロジェクトごと。`task_tags` でタスクと多対多
- `users`・`sessions`・`accounts`・`verifications` は Better Auth が読み書きする表。`users.id` は文字列（シードでは `user-aoi` など）
- シードのユーザー: `user-aoi`（佐藤 葵）、`user-ren`（鈴木 蓮）、`user-yui`（高橋 結衣）。プロジェクト 1 は 3 人とも、プロジェクト 2 は葵と結衣だけがメンバー。メールアドレスとパスワードは [02-auth-and-cookies.md](02-auth-and-cookies.md#シードのユーザー)

### エンドポイント

ベース URL は `http://localhost:8787`。`/health` と `/api/auth/*` 以外は**ログインが要る**（Cookie のセッション。未ログインは 401）。プロジェクトとタスクは、そのプロジェクトのメンバーでなければ 403。ログインの呼び方は [02-auth-and-cookies.md](02-auth-and-cookies.md)。

| メソッド | パス | 中身 | 成功 | 失敗 |
| --- | --- | --- | --- | --- |
| GET | `/health` | 生きているか | 200 | |
| POST | `/api/auth/sign-in/email` | ログイン（Better Auth） | 200 | 401 |
| GET | `/api/auth/get-session` | ログイン中のユーザーとセッション。未ログインは `null` | 200 | |
| POST | `/api/auth/sign-out` | ログアウト（Better Auth） | 200 | 403 |
| GET | `/api/projects` | 自分がメンバーのプロジェクトの一覧 `{ items }` | 200 | |
| GET | `/api/projects/:projectId` | プロジェクトの詳細（`members`・`tags` 付き） | 200 | 400, 403, 404 |
| GET | `/api/projects/:projectId/tasks` | タスクの一覧 `{ items, page, perPage, total, totalPages }` | 200 | 400, 403, 404 |
| POST | `/api/projects/:projectId/tasks` | タスクの作成 | 201 | 400, 403, 404, 422 |
| GET | `/api/tasks/:taskId` | タスクの詳細 | 200 | 400, 403, 404 |
| PATCH | `/api/tasks/:taskId` | タスクの更新（送った項目だけ変える） | 200 | 400, 403, 404, 422 |
| DELETE | `/api/tasks/:taskId` | タスクの削除（コメントとタグの付与も消える） | 204 | 400, 403, 404 |
| GET | `/api/tasks/:taskId/comments` | コメントの一覧（古い順） `{ items }` | 200 | 400, 403, 404 |
| POST | `/api/tasks/:taskId/comments` | コメントの作成（投稿者はログイン中のユーザー） | 201 | 400, 403, 404, 422 |

`/api/projects/*` と `/api/tasks/*` は、上の表に加えて未ログインなら 401。

タスクの一覧のクエリパラメータ:

| 名前 | 値 | 既定 |
| --- | --- | --- |
| `status` | `todo` / `doing` / `done` | なし（全部） |
| `assigneeId` | ユーザー ID | なし（全部） |
| `q` | タイトルと本文の部分一致（英字の大文字・小文字は区別しない） | なし |
| `sort` | `createdAt` / `updatedAt` / `dueAt` / `priority` / `title` | `createdAt` |
| `order` | `asc` / `desc` | `desc` |
| `page` | 1 以上 | 1 |
| `perPage` | 1〜100 | 20 |

`sort=dueAt` では、期限なしのタスクは昇順でも降順でも最後に並ぶ。

タスクの作成・更新の本文（JSON）:

```json
{
  "title": "お知らせ一覧の画面を作る",
  "body": "",
  "status": "todo",
  "priority": "medium",
  "dueAt": "2026-12-20",
  "assigneeId": "user-aoi",
  "tagIds": [4]
}
```

作成で必須なのは `title` だけ。更新はどれか 1 つ以上を送る。`tagIds` を送るとタグを丸ごと置き換える。コメントの作成は `{ "body": "..." }`。投稿者はログイン中のユーザーになる（本文に `authorId` を入れても無視する）。

### エラー

エラーの本文はどれも同じ形にしている（`/api/auth/*` だけは Better Auth の形 `{ message, code }`）。

```json
{
  "error": {
    "code": "validation_failed",
    "message": "リクエストの本文が不正です",
    "issues": [{ "path": "title", "message": "Too small: expected string to have >=1 characters" }]
  }
}
```

| ステータス | `code` | いつ |
| --- | --- | --- |
| 400 | `bad_request` | パスやクエリの値が不正（`/api/tasks/abc`、`perPage=1000` など）、本文が JSON として壊れている |
| 401 | `unauthorized` | ログインしていない（Cookie がない・セッションが切れた・ログアウト済み） |
| 403 | `forbidden` | プロジェクトのメンバーではない。または `WEB_ORIGINS` にない Origin からの変更 |
| 404 | `not_found` | プロジェクト・タスク・ルートがない（メンバーかどうかより先に確かめる） |
| 422 | `validation_failed` | 本文は JSON として読めたが、スキーマに合わない（`title` が空、`status` が知らない値など） |
| 422 | `invalid_reference` | スキーマには合うが、参照先が不正（担当者がプロジェクトのメンバーでない、別プロジェクトのタグなど） |
| 503 | `simulated_failure` | 下の「遅延と失敗のスイッチ」で意図的に失敗させた |
| 500 | `internal_error` | それ以外のサーバーのエラー |

400 と 422 の線引きは、HTTP の仕様（RFC 9110）に合わせている。400 は「リクエストとして読めない・URL が成り立たない」、422 は「読めたが中身を処理できない」。フォームの章では 422 の `issues` を入力欄の横に出す。

### 遅延と失敗のスイッチ

ローディングとエラー表示を確かめるために、環境変数で API を遅く・不安定にできる。`/api/*` にだけ効き、`/health` には効かない。

| 環境変数 | 意味 | 既定 |
| --- | --- | --- |
| `API_DELAY_MS` | すべてのレスポンスをこのミリ秒だけ遅らせる | 0 |
| `API_FAILURE_RATE` | 0〜1。この割合のリクエストを 503 で失敗させる | 0 |
| `PORT` | ポート | 8787 |
| `DATABASE_URL` | libSQL の URL | `file:local.db` |
| `BETTER_AUTH_URL`・`BETTER_AUTH_SECRET`・`WEB_ORIGINS` | ログインと CORS の設定。[02-auth-and-cookies.md](02-auth-and-cookies.md#api-の側の設定) | |

```sh
API_DELAY_MS=1500 API_FAILURE_RATE=0.3 pnpm --filter api dev
```

## 型付きクライアント（Hono RPC）

### やりたいこと

画面のコードから API を呼ぶとき、URL・クエリ・本文・レスポンスの形を間違えたら、実行する前に型エラーで気づきたい。

### 素の TS ならこう

`fetch` を自分で呼び、レスポンスの型は自分で書く。

```ts
type Task = { id: number; title: string; status: 'todo' | 'doing' | 'done' /* ... */ }

const res = await fetch(`http://localhost:8787/api/projects/${projectId}/tasks?status=todo`)
const body = (await res.json()) as { items: Task[]; total: number }
```

`as` は「そうであってほしい」という宣言にすぎず、サーバーの形が変わっても型エラーにならない。Go で言えば、サーバー側の構造体とクライアント側の構造体を別々に手で書いている状態。OpenAPI からコードを生成するやり方もあるが、生成のステップが 1 つ増える。

### Hono ではこう

サーバーのルートを `.get().post()...` と鎖でつないで書くと、ルートごとの入力（Zod のスキーマ）と出力（`c.json()` に渡した値とステータス）が、`Hono` の型パラメータに積み上がる。その型（`AppType`）をクライアントの `hc<AppType>()` に渡すと、パスがプロパティになり、入力と出力に型が付く。

```ts
import { createClient } from 'api/client'

const client = createClient('http://localhost:8787')
const res = await client.api.projects[':projectId'].tasks.$get({
  param: { projectId: '1' },
  query: { status: 'todo', sort: 'dueAt', order: 'asc' },
})
if (res.status === 200) {
  const body = await res.json() // { items: { id: number; status: 'todo' | 'doing' | 'done'; ... }[]; total: number; ... }
} else if (res.status === 404) {
  const body = await res.json() // { error: { code: ErrorCode; message: string; ... } }
}
```

- コード生成はない。サーバーのコードの**型**だけをクライアントが読む。実行時にクライアントに入るのは `hono/client`（`fetch` を組み立てる小さな Proxy）だけで、サーバーのコードや DB のライブラリはバンドルに入らない
- パスとクエリの値は、URL に載るのでクライアントからは文字列で渡す（`projectId: '1'`）。数への変換はサーバーの Zod（`z.coerce.number()`）がする
- `c.json(body, 404)` のようにステータスを書いておくと、`res.status` で分岐したときにレスポンスの型が絞られる
- `onError` やミドルウェアが返す 401 / 500 / 503 はルートの型に現れないので、[src/client.ts](../packages/api/src/client.ts) で `ApplyGlobalResponse` を使って全ルートに足している
- ブラウザから別 Origin の API を呼ぶので、Cookie を送るには `createClient('http://localhost:8787', { init: { credentials: 'include' } })` とする。上の例では省いている。SSR では `headers` で `Cookie` を渡す（[02-auth-and-cookies.md](02-auth-and-cookies.md)）

### なぜ `build` してから使うのか

`packages/api` の `package.json` は、`api/client` の型として `dist/client.d.ts` を指している。`pnpm build`（`tsc`）で、ルート全部の型を計算し終えた結果を `.d.ts` に書き出しておくためだ。

ソースの `.ts` を直接読ませると、各アプリのエディタと `tsc` が、開くたびにサーバー全体の型（ルートの数だけ積み上がる型パラメータ）を計算し直して重くなる。各アプリの tsconfig（create コマンドが作るもの）でサーバーのコードを型チェックし直すことにもなり、設定の違いで壊れやすい。Hono のドキュメントも、モノレポでは先にコンパイルしておくのを勧めている。

Turborepo の `typecheck`・`test`・`lint`・`dev` が `^build` に依存しているのはこのため。`pnpm install` の直後にアプリの型チェックだけを手で走らせるときは、先に `pnpm --filter api build` を流す。

## 読むファイル

- [packages/api/src/app.ts](../packages/api/src/app.ts)
- [packages/api/src/routes/projects.ts](../packages/api/src/routes/projects.ts)
- [packages/api/src/routes/tasks.ts](../packages/api/src/routes/tasks.ts)
- [packages/api/src/lib/validate.ts](../packages/api/src/lib/validate.ts)
- [packages/api/src/client.ts](../packages/api/src/client.ts)
- [packages/api/test/client.test.ts](../packages/api/test/client.test.ts)
- [turbo.json](../turbo.json)
