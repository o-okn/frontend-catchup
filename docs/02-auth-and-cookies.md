# 02. ログイン: Cookie・セッション・CORS・SameSite

この章は 2 つの役割を持つ。

1. Cookie のセッションの本質と、SPA（ブラウザから直接 API を呼ぶ）と SSR（アプリのサーバーが API を呼ぶ）で何が変わるかを説明する
2. 各アプリの担当が迷わないよう、API へのログインの呼び方を具体的に書く（「[各アプリの担当向けの早見表](#各アプリの担当向けの早見表)」）

## やりたいこと

- シードのユーザーでログインし、ログアウトできる
- ログインしている間は、API がどのユーザーからのリクエストかを知っている（コメントの投稿者はそのユーザーになる）
- プロジェクトのメンバーでないユーザーには、そのプロジェクトのタスクを見せない・触らせない
- 8 つのアプリ（`localhost:3000`〜`3007`）のどれからでも、同じ API（`localhost:8787`）に対して同じようにログインできる

### シードのユーザー

`pnpm db:seed` で入る。パスワードは全員同じ（開発用）。

| ユーザー ID | 名前 | メールアドレス | パスワード | メンバーのプロジェクト |
| --- | --- | --- | --- | --- |
| `user-aoi` | 佐藤 葵 | `aoi@example.com` | `password1234` | 1（owner）, 2 |
| `user-ren` | 鈴木 蓮 | `ren@example.com` | `password1234` | 1 |
| `user-yui` | 高橋 結衣 | `yui@example.com` | `password1234` | 1, 2（owner） |

蓮でログインすると、プロジェクト 2 は一覧に出ず、`/api/projects/2` などは 403 になる。権限の表示を確かめるのに使う。新規登録（sign-up）は無効にしてある。

## 本質: Cookie のセッションとは何か

### Cookie はブラウザが自動で付けるヘッダー

サーバーがレスポンスに `Set-Cookie` を付けると、ブラウザはそれを覚え、以後**条件に合うリクエストに自動で** `Cookie` ヘッダーを付ける。JS のコードは何もしなくてよい。この「自動で付く」が便利さの源であり、同時に CSRF（別のサイトから勝手にリクエストを送らせる攻撃）の原因でもある。

ログインに成功すると、API は次の `Set-Cookie` を返す（実際の値）。

```
Set-Cookie: better-auth.session_token=JxqrBlRO2otvtagF3yqdVWqTlK5Y23Sl.vSZiKroAdIKD1V0T%2BvHTgGuw4yDw%2FLwR3KsDyfJv7z0%3D; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
```

| 属性 | 意味 | この API では |
| --- | --- | --- |
| 名前 | Cookie の名前 | `better-auth.session_token`（本番の HTTPS では `__Secure-better-auth.session_token`） |
| 値 | `<セッションのトークン>.<署名>` | トークンは `sessions` テーブルの行を指す乱数。署名は `BETTER_AUTH_SECRET` による HMAC で、改ざんすると弾かれる |
| `Max-Age` | ブラウザが覚えておく秒数 | 604800（7 日） |
| `Path=/` | どのパスへのリクエストに付けるか | すべて |
| `HttpOnly` | JS の `document.cookie` から読めない | 付けている。XSS でトークンを盗まれにくくする |
| `SameSite` | 別サイトからのリクエストに付けるか | `Lax`（後述） |
| `Secure` | HTTPS のときだけ送る | 開発（`http://localhost`）では付かない。`BETTER_AUTH_URL` が `https://` なら付く |
| `Domain` | どのホストに送るか | 付けていない = Cookie を受け取ったホスト（`localhost`）にだけ送る |

### セッションはサーバー側の行

Cookie に入っているのはただの「鍵」で、ユーザーの情報は入っていない。API は Cookie のトークンで `sessions` テーブルを引き、期限が切れていなければ、その行の `user_id` のユーザーとして扱う。Go で `gorilla/sessions` のサーバー側ストアや、自前のセッションテーブルを書いたことがあれば、それと同じ。

- ログアウトは `sessions` の行を消し、`Max-Age=0` の `Set-Cookie` で Cookie も消す。行が消えるので、古い Cookie を持っていても通らない（JWT のように「期限まで有効」にはならない）
- 期限は 7 日。使われていて、作ってから（前回延ばしてから）1 日たっていれば、そのリクエストで期限を 7 日後に延ばし、`Set-Cookie` で Cookie の `Max-Age` も更新する（Better Auth の `expiresIn` / `updateAge` の既定値）。この `Set-Cookie` は `/api/auth/get-session` だけでなく、`/api/projects` などの普通のエンドポイントの応答にも載る
- 実装は [Better Auth](https://better-auth.com) に任せている。パスワードは scrypt でハッシュし、`accounts` テーブル（`provider_id = 'credential'`）に入っている

### Origin と Site は違う

Cookie と CORS を理解する鍵は、**Origin** と **Site** の違い。

- **Origin** = スキーム + ホスト + ポート。`http://localhost:3001` と `http://localhost:8787` は**別の Origin**
- **Site** = スキーム + 登録可能なドメイン（eTLD+1）。**ポートは含まない**。`http://localhost:3001` と `http://localhost:8787` は**同じ Site**

CORS は Origin を、Cookie の `SameSite` は Site を見る。

| 仕組み | 見るもの | `localhost:3001` → `localhost:8787` |
| --- | --- | --- |
| CORS（JS がレスポンスを読めるか） | Origin | 別 Origin なので、API が `Access-Control-Allow-Origin` で許す必要がある |
| `SameSite=Lax`（Cookie を付けるか） | Site | 同じ Site なので、`fetch` でも Cookie が付く |
| Cookie の保存先 | ホスト（ポートは見ない） | `localhost` の Cookie は 3000〜3007 と 8787 のどれへのリクエストにも付く |

### SameSite=Lax

`SameSite` は「別の Site から始まったリクエストに Cookie を付けるか」を決める。

| 値 | 別 Site からの `fetch` / フォームの POST | 別 Site からのリンクでの遷移（GET） |
| --- | --- | --- |
| `Strict` | 付けない | 付けない |
| `Lax`（Better Auth の既定・いまのブラウザの既定） | 付けない | 付ける |
| `None`（`Secure` 必須） | 付ける | 付ける |

開発では全員が `localhost` で同じ Site なので、`Lax` のままで困らない。`None` にする必要があるのは、本番でアプリと API が**別の Site**（例: `app.example.com` と `api.another.com`）にあるときだけで、その場合もサードパーティ Cookie として Safari などに弾かれやすい。本番での選択肢は後述。

### CORS

ブラウザは、別 Origin へのリクエストのレスポンスを、サーバーが許可したときだけ JS に渡す。Cookie を付けるリクエスト（`credentials: 'include'`）では条件が厳しくなる。

- `Access-Control-Allow-Origin` は `*` ではだめで、**具体的な Origin** を返す必要がある
- `Access-Control-Allow-Credentials: true` が要る
- `Content-Type: application/json` の POST や、`PATCH`・`DELETE` は、本番のリクエストの前に `OPTIONS` の**プリフライト**が飛ぶ

API は `hono/cors` で、`WEB_ORIGINS`（既定は `http://localhost:3000`〜`3007`）に入っている Origin にだけ、これらのヘッダーを返す（[src/app.ts](../packages/api/src/app.ts)）。CORS のミドルウェアは `/api/*` の先頭に置いているので、401・403・503 のエラーにもヘッダーが付き、ブラウザで「CORS エラー」ではなく本当のステータスが見える。

注意: CORS は「**レスポンスを JS に読ませるか**」の仕組みで、リクエストが**サーバーに届くのを止めるものではない**。CSRF の対策にはならない。

### CSRF の対策

同じ Site の中では `SameSite=Lax` が効かない。開発では `localhost` のどのポートも同じ Site なので、`localhost:9999` で動いている何かからでも、Cookie 付きの POST が API に届きうる。そこで Origin を確かめる。

- `/api/auth/*`（Better Auth）: Cookie が付いた POST、またはブラウザからの（`Sec-Fetch-*` ヘッダーが付いた）ログインは、`Origin` が `trustedOrigins`（= `WEB_ORIGINS`）に入っていなければ 403。**Cookie 付きの POST に `Origin` がないと 403**（`MISSING_OR_NULL_ORIGIN`）になる点に注意（SSR からのログアウトで効いてくる）
- それ以外の `/api/*`: `GET`・`HEAD`・`OPTIONS` 以外で、`Origin` が付いていてそれが `WEB_ORIGINS` にないと 403（[src/middleware/auth.ts](../packages/api/src/middleware/auth.ts) の `rejectUntrustedOrigin`）。`Origin` がないリクエスト（SSR のサーバーや curl）は通す。ブラウザは別 Origin への `POST`・`PATCH`・`DELETE` に必ず `Origin` を付けるので、ブラウザ経由の攻撃はここで止まる

## エンドポイント

ベース URL は `http://localhost:8787`。ログイン関係は Better Auth の形（エラーは `{ message, code }`）、それ以外はこの API の形（エラーは `{ error: { code, message } }`）。

| メソッド | パス | 本文 | 成功 | 失敗 |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/sign-in/email` | `{ "email": "...", "password": "...", "rememberMe"?: true }` | 200 `{ redirect, token, user }` + `Set-Cookie` | 401 `{ "code": "INVALID_EMAIL_OR_PASSWORD", "message": "Invalid email or password" }` |
| GET | `/api/auth/get-session` | | 200 `{ session, user }`、未ログインなら 200 で `null` | |
| POST | `/api/auth/sign-out` | `{}` | 200 `{ "success": true }` + Cookie を消す `Set-Cookie` | 403（Cookie があるのに `Origin` がない・知らない Origin） |
| * | `/api/projects/...`・`/api/tasks/...` | | [00-overview.md](00-overview.md) | 401（未ログイン）・403（メンバーでない・知らない Origin） |

- `rememberMe: false` でログインすると、`Max-Age` のない Cookie（ブラウザを閉じると消える）になり、`better-auth.dont_remember` という Cookie も増える。`Set-Cookie` は 1 つとは限らない（ログアウトでは 3 つ返る）
- `get-session` の `user` は `{ id, name, email, emailVerified, image, createdAt, updatedAt }`。画面の「ログイン中: 佐藤 葵」はこれで出す
- ログイン後のユーザー ID は、プロジェクトのメンバーや担当者の `id`（`user-aoi` など）と同じ

401 と 403 の線引き:

| ステータス | `code` | いつ |
| --- | --- | --- |
| 401 | `unauthorized` | Cookie がない・壊れている・セッションが切れた・ログアウト済み。ログイン画面へ送る |
| 403 | `forbidden` | ログインしているが、そのプロジェクトのメンバーではない。または知らない Origin からの変更 |
| 404 | `not_found` | プロジェクト・タスクがない（メンバーかどうかより先に確かめる） |

`GET /api/projects` は 403 にせず、自分がメンバーのプロジェクトだけを返す。

## 素の TS（SPA）ならこう

ブラウザから直接 API を呼ぶ。Cookie はブラウザが持っていて、JS は触れない（`HttpOnly`）。JS がやるのは「Cookie を付けて送って」と頼むことだけ。

```ts
const API = 'http://localhost:8787'

// ログイン。成功すると Set-Cookie をブラウザが覚える
const res = await fetch(`${API}/api/auth/sign-in/email`, {
  method: 'POST',
  credentials: 'include', // 別 Origin なので、これがないと Set-Cookie を無視し、Cookie も送らない
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
})
if (res.status === 401) showError('メールアドレスかパスワードが違います')

// ログイン中か（画面を開いたとき）
const session = await (await fetch(`${API}/api/auth/get-session`, { credentials: 'include' })).json()
if (session === null) location.assign('/login')

// ログアウト
await fetch(`${API}/api/auth/sign-out`, {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: '{}',
})
```

型付きクライアントでは、`init` で `credentials` を指定する（Hono と Better Auth のドキュメントのやり方）。

```ts
import { createClient } from 'api/client'

const client = createClient('http://localhost:8787', {
  init: { credentials: 'include' },
})
const res = await client.api.projects.$get()
if (res.status === 401) location.assign('/login')
```

- `credentials` の既定は `'same-origin'`。ポートが違うと別 Origin なので、**全部の `fetch` に `credentials: 'include'` が要る**。付け忘れると、ログインは 200 なのに次のリクエストが 401 になる（`Set-Cookie` が捨てられているため）
- ログインの状態はサーバーにしかない。画面は「いまログインしているか」を `get-session` か、401 が返ってきたことで知る
- ログイン・ログアウトは API の型付きクライアント（`api/client`）には入っていない（Better Auth のルートは Hono の型の外にある）。素の `fetch` で呼ぶ。Better Auth のクライアント（`better-auth/client` の `createAuthClient`）を使う手もあるが、アプリに `better-auth` の依存を足すことになるので、そのアプリの issue で判断する

## SSR では何が変わるか

SSR のアプリ（Next.js・TanStack Start・React Router・Nuxt・SolidStart・SvelteKit、Angular の SSR）では、ページの HTML を作るために**アプリのサーバー**が API を呼ぶ。登場人物が 1 つ増える。

```
SPA:  ブラウザ ──(Cookie 自動)──> API :8787

SSR:  ブラウザ ──(Cookie 自動)──> アプリのサーバー :3001 ──(Cookie を手で付ける)──> API :8787
```

1. **ブラウザは、アプリのサーバーにもセッションの Cookie を送ってくる。** Cookie はホスト（`localhost`）単位でポートを見ないので、API が発行した `better-auth.session_token` は `localhost:3001` へのリクエストにも付く。アプリのサーバーは、受け取ったリクエストの `Cookie` ヘッダーをそのまま API に渡せばよい
2. **サーバーの `fetch` には Cookie の入れ物がない。** `credentials: 'include'` はブラウザの話で、Node.js では意味がない。`Cookie` ヘッダーを自分で付ける
3. **API の `Set-Cookie` は、サーバーが受け取っても誰も覚えない。** ブラウザに届けたいなら、アプリのサーバーが自分のレスポンスに書き写す

### Cookie の転送（ページの読み込み）

```ts
// 例: アプリのサーバーで動くコード（loader・Server Component・load 関数など）。request は受け取ったリクエスト
const cookie = request.headers.get('cookie') ?? ''

const res = await fetch('http://localhost:8787/api/projects', {
  headers: { cookie },
})
if (res.status === 401) /* ログイン画面へリダイレクト */
```

型付きクライアントなら `headers` で渡す（関数にもできる）。

```ts
const client = createClient('http://localhost:8787', {
  headers: { cookie: request.headers.get('cookie') ?? '' },
})
```

### SSR で Cookie を転送するときの注意

- **転送するのは `Cookie` ヘッダーだけ。** 受け取ったヘッダーを丸ごと渡さない。`Host`・`Content-Length`・`Connection` などはブラウザとアプリのサーバーの間の接続のためのもので、API へのリクエストに混ざると、別のホスト宛てになったり、本文の長さが合わなかったり、Node.js の `fetch` がエラーにしたりする
- **ユーザーごとのキャッシュに注意。** Cookie によって中身が変わるレスポンスを、フレームワークのデータキャッシュやビルド時の静的生成に乗せない（他のユーザーに見えてしまう）。各フレームワークで「動的なページ」として扱う方法を、その章に書く
- **`Set-Cookie` を書き写す。** サーバーからログインする（フォームの action などで `/api/auth/sign-in/email` を呼ぶ）なら、API の応答の `Set-Cookie` を、ブラウザへのレスポンスにそのまま付け直す。`res.headers.get('set-cookie')` は複数の Cookie をカンマでつないで壊すので、`res.headers.getSetCookie()`（配列）を使う。Cookie に `Domain` がないので、`localhost:3001` が付け直した Cookie も `localhost` のものになり、ブラウザから API への直接のリクエストにも付く。セッションの期限を延ばしたときの `Set-Cookie`（普通のエンドポイントの応答にも載る）も、書き写せばブラウザの Cookie の期限が揃う（書き写さなくても、ブラウザの Cookie は最初のログインから 7 日で切れるだけで、壊れはしない）
- **サーバーから `/api/auth/*` に Cookie 付きで POST するときは `Origin` を付ける。** Better Auth は Cookie 付きの POST に `Origin` がないと 403（`MISSING_OR_NULL_ORIGIN`）を返す。サーバーからログアウトするなら、`Origin: http://localhost:3001` のように自分のアプリの Origin を付ける。**ログインにも付ける**: Node.js の `fetch`（undici）はブラウザと同じく `Sec-Fetch-Mode: cors` を自動で付けるので、Better Auth は Cookie がなくても「ブラウザからのログイン」とみなし、`Origin` がないと 403 にする（curl は `Sec-Fetch-*` を付けないので通る）。`/api/projects` などは `Origin` なしで通る
- **ブラウザの `Origin` を転送するなら `WEB_ORIGINS` に入っているものだけ。** 入っていない `Origin` の変更は 403 になる
- **API の URL はサーバーとブラウザで同じでよい。** どちらも `http://localhost:8787`。本番で API が内部ネットワークにあるなら、サーバー用の URL を分けることになる
- **127.0.0.1 と localhost を混ぜない。** 別のホスト（別の Site）なので、`localhost` の Cookie は `127.0.0.1:8787` に送られない。ブラウザで開く URL も API の URL も `localhost` に揃える

### SPA と SSR の違いのまとめ

| | SPA（ブラウザ → API） | SSR（ブラウザ → アプリのサーバー → API） |
| --- | --- | --- |
| Cookie を付けるのは | ブラウザ（`credentials: 'include'`） | アプリのサーバー（`Cookie` ヘッダーを手で） |
| CORS | 要る（別 Origin） | サーバー同士なので関係ない（ブラウザが API を直接呼ぶ部分だけ要る） |
| `Set-Cookie` | ブラウザが覚える | アプリのサーバーが書き写さないと消える |
| 未ログインの判定 | 画面を出してから `get-session` / 401 で知る（一瞬画面がちらつく） | HTML を返す前に知り、サーバーでリダイレクトできる |
| CSRF | `Origin` が付くので API が確かめる | `Origin` は付かない。`/api/auth/*` への Cookie 付き POST だけ手で付ける |

## 各アプリの担当向けの早見表

- **API**: `http://localhost:8787`。ログインは `POST /api/auth/sign-in/email`、ログアウトは `POST /api/auth/sign-out`、ログイン中かは `GET /api/auth/get-session`
- **Cookie**: 名前は `better-auth.session_token`。`HttpOnly` なので JS からは読めない・読まなくてよい。ドメインなしで `localhost` 全体に効くので、**8 つのアプリでログインの状態を共有する**（どれかでログアウトすると全部ログアウトになる）
- **アプリ自身の Cookie** を作るなら、`better-auth.` で始まる名前は避ける（`localhost` の Cookie はポートに関係なく混ざる）
- **ブラウザから呼ぶ**: すべての `fetch` に `credentials: 'include'`。型付きクライアントは `createClient(API, { init: { credentials: 'include' } })`
- **サーバーから呼ぶ**: 受け取ったリクエストの `Cookie` ヘッダーだけを付ける。型付きクライアントは `createClient(API, { headers: { cookie } })`。サーバーでログインしたら `getSetCookie()` で書き写す。サーバーからログイン・ログアウトするなら `Origin` に自分のアプリの URL を付ける
- **401** はログイン画面へ、**403** は「権限がありません」を出す
- **ログインの確認に使うユーザー**: `aoi@example.com` / `password1234`（全部見える）、`ren@example.com` / `password1234`（プロジェクト 2 が見えない）
- **新しいポートでアプリを動かす**: API を `WEB_ORIGINS=http://localhost:5173,... pnpm --filter api dev` のように立てる（カンマ区切り。既定は 3000〜3007）

## 本番での選択肢（開発では関係ない）

開発は全部 `localhost` なので同じ Site で済むが、本番でアプリと API のドメインが分かれると話が変わる。

| 構成 | Cookie | 備考 |
| --- | --- | --- |
| アプリのドメインの `/api/*` を API に転送（リバースプロキシ、Vercel の rewrites など） | ブラウザから見て同じ Origin。`SameSite=Lax` のまま、CORS も要らない | Better Auth のドキュメントが勧める形の 1 つ |
| `app.example.com` と `api.example.com`（同じ親ドメイン） | 同じ Site なので `Lax` で届く。アプリのサーバーでも Cookie を読みたいなら Better Auth の `crossSubDomainCookies` で `Domain=example.com` にする | CORS は要る |
| まったく別のドメイン | `SameSite=None; Secure` のサードパーティ Cookie になり、Safari などが弾く | 避ける |

`BETTER_AUTH_URL` を `https://` にすると、Cookie に `Secure` が付き、名前が `__Secure-better-auth.session_token` になる。`BETTER_AUTH_SECRET`（32 文字以上、`openssl rand -base64 32` などで作る）を必ず設定する。未設定だと、開発では Better Auth の既定値を使い、本番（`NODE_ENV=production`）では起動時にエラーになる。

## API の側の設定

| 環境変数 | 意味 | 既定 |
| --- | --- | --- |
| `BETTER_AUTH_URL` | API 自身の URL。Cookie の `Secure` の判断にも使う | `http://localhost:8787` |
| `BETTER_AUTH_SECRET` | Cookie の署名の鍵。32 文字以上 | なし（開発では Better Auth の既定値） |
| `WEB_ORIGINS` | ブラウザから API を呼んでよい Origin。カンマ区切り。CORS と CSRF の確認の両方に使う | `http://localhost:3000`〜`http://localhost:3007` |

- Better Auth は Drizzle のアダプター（`better-auth/adapters/drizzle`）で、他のテーブルと同じ `local.db` を使う。テーブルは `users`・`sessions`・`accounts`・`verifications`（Better Auth の既定は単数形の `user` などだが、既存の `users` に合わせて `usePlural: true` にしている）
- ルートは `app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))`。Better Auth は Web 標準の `Request` を受けて `Response` を返す関数なので、Hono にそのまま渡せる
- 認証が要るエンドポイントは、ミドルウェア `requireSession` が `auth.api.getSession()` でセッションを引き、`c.var.user` に入れる。各ルートは `c.var.user.id` がプロジェクトのメンバーかを確かめて 403 を返す。コメントの投稿者は本文ではなく `c.var.user` になった

## 読むファイル

- [packages/api/src/auth/auth.ts](../packages/api/src/auth/auth.ts) — Better Auth の設定
- [packages/api/src/app.ts](../packages/api/src/app.ts) — CORS、Better Auth のルート、ミドルウェアの順番
- [packages/api/src/middleware/auth.ts](../packages/api/src/middleware/auth.ts) — セッションの確認（401）と Origin の確認（403）
- [packages/api/src/routes/projects.ts](../packages/api/src/routes/projects.ts)・[tasks.ts](../packages/api/src/routes/tasks.ts) — メンバーでなければ 403
- [packages/api/src/db/seed.ts](../packages/api/src/db/seed.ts) — シードのユーザーとパスワード
- [packages/api/test/auth.test.ts](../packages/api/test/auth.test.ts) — 401・403・Cookie の属性・CORS・Origin の確認のテスト
- Better Auth: [Hono Integration](https://better-auth.com/docs/integrations/hono)・[Cookies](https://better-auth.com/docs/concepts/cookies)・[Security](https://better-auth.com/docs/reference/security)
