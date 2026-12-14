# 03. React の 3 つのメタフレームワーク: create コマンドが作るもの

`apps/next`・`apps/tanstack`・`apps/react-router` は、どれも React で画面を書く。違うのは React の**外側**、つまり「URL とコンポーネントをどう結びつけるか（ルーティング）」「データをどこで取るか」「どのコードがサーバーで動き、どれがブラウザで動くか」の決め方だ。この章では、3 つの公式の create コマンドが生成したものを並べて、その違いを見る。

## やりたいこと

- `/` を開くと、API からプロジェクトの一覧を取って表示する
- HTML はサーバーで作る（SSR）。API を呼ぶのはアプリのサーバー
- `pnpm dev`・`build`・`typecheck`・`test`・`lint` をルートの Turborepo から流せる

ログインの画面はまだない（[#6](https://github.com/o-okn/frontend-catchup/issues/6) で作る）。API はログインが要るので、いまは**アプリのサーバーがシードの 1 人目（`aoi@example.com`）としてログインし、その Cookie で API を呼ぶ**仮の仕組みで動かしている（後述の「[仮のログイン](#仮のログイン-6-で消す)」）。

## 素の TS ならこう

`apps/vanilla` は Vite の SPA で、ブラウザだけで動く。

- **ルーティング**: `location.pathname` を見て、どの画面の関数を呼ぶかを `switch` か対応表で自分で決める。`<a>` のクリックを横取りして `history.pushState` し、`popstate` で戻るボタンに対応する
- **データ取得**: 画面を出してから `fetch` する。HTML は空の `<div id="app">` で、JS が届いて動くまで何も見えない
- **サーバーとブラウザの境目**: ない。全部ブラウザで動く。API の URL も、API を呼ぶコードも、ブラウザに配られる

ここから SSR をしたくなると、「同じコンポーネントをサーバーでも動かして HTML を作る」「サーバーで取ったデータをブラウザに渡して、もう一度取らずに済ませる」「ブラウザに配ってはいけないコード（秘密の値や DB）を分ける」を自分で作ることになる。メタフレームワークはこの 3 つを肩代わりする。

## create コマンド

| アプリ | コマンド（この PR で実行したもの） | 版 |
| --- | --- | --- |
| `apps/next` | `npx create-next-app@16.5.1 next --ts --tailwind --eslint --app --import-alias "@/*" --use-pnpm --skip-install --disable-git --no-agent-feedback --yes` | Next.js 16.5.1 |
| `apps/tanstack` | `npx @tanstack/cli@0.72.16 create tanstack --framework React --build-tool vite --no-examples --toolchain eslint --no-install --no-git --no-intent --package-manager pnpm --non-interactive` | TanStack Start 1.170.1 / Router 1.171.0 |
| `apps/react-router` | `npx create-react-router@8.5.4 react-router --yes --no-install --no-git-init --no-agent-skills --package-manager pnpm` | React Router 8.5.4 |

- TanStack Start の公式の作り方は、以前の `create-tsrouter-app` / `create-start-app` から `@tanstack/cli` の `create` に変わっている
- React Router は v8 が出ている。v8 は v7 の framework mode の続きで、v7 で `future.v8_*` のフラグとして入っていた変更（ミドルウェア、Vite の Environment API など）が既定になったもの。ルートモジュールの書き方（`loader`・`Route.ComponentProps` など）は v7 と同じ
- どれも install と git init はさせず、モノレポのルートで `pnpm install` した

### モノレポに乗せるために変えたこと

- パッケージ名を `next-app`・`tanstack-app`・`react-router-app` にした。create コマンドはディレクトリ名（`next`・`react-router`）をそのまま名前にするが、npm のパッケージ `next`・`react-router` と同じ名前だと `pnpm --filter next` がどちらを指すか紛らわしい
- create コマンドが置いた `pnpm-workspace.yaml`（Next.js と TanStack）と `.npmrc`（TanStack）を消し、ビルドスクリプトの許可（`allowBuilds`）はルートの [pnpm-workspace.yaml](../pnpm-workspace.yaml) にまとめた。入れ子の `pnpm-workspace.yaml` があると、pnpm はそこを別のワークスペースとして扱う
- `dev` のポートを 3001・3002・3003 に固定し、`typecheck`・`test` を足した。React Router は linter を入れないので、`lint` は「ない」と表示するだけ（型の確認は `typecheck` の `react-router typegen && tsc`）
- `api`（`workspace:*`）を依存に足した

## ディレクトリ構成

```
apps/next/                         apps/tanstack/                     apps/react-router/
├── app/                           ├── src/                           ├── app/
│   ├── layout.tsx   ← 全ページの枠 │   ├── routes/                    │   ├── root.tsx      ← 全ページの枠
│   ├── page.tsx     ← /           │   │   ├── __root.tsx ← 全ページの枠│   ├── routes.ts     ← ルートの表
│   ├── project-list.tsx           │   │   └── index.tsx  ← /         │   ├── routes/
│   └── project-list-view.tsx      │   ├── routeTree.gen.ts ← 生成物  │   │   └── home.tsx  ← /
├── lib/                           │   ├── router.tsx                 │   ├── components/
│   ├── api.ts                     │   ├── server/projects.ts         │   └── lib/
│   └── dev-session.ts             │   ├── components/                │       ├── api.server.ts
├── next.config.ts                 │   └── lib/                       │       └── dev-session.server.ts
└── AGENTS.md                      ├── vite.config.ts                 ├── react-router.config.ts
                                   └── tsr.config.json                └── vite.config.ts
```

| | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| ビルドの道具 | Next.js 自身（開発も本番も Turbopack） | Vite + `tanstackStart()` プラグイン | Vite + `reactRouter()` プラグイン |
| 設定ファイル | [next.config.ts](../apps/next/next.config.ts) | [vite.config.ts](../apps/tanstack/vite.config.ts) | [vite.config.ts](../apps/react-router/vite.config.ts)・[react-router.config.ts](../apps/react-router/react-router.config.ts) |
| HTML の枠 | [app/layout.tsx](../apps/next/app/layout.tsx)（`<html>` を返すコンポーネント） | [src/routes/\_\_root.tsx](../apps/tanstack/src/routes/__root.tsx)（`shellComponent`） | [app/root.tsx](../apps/react-router/app/root.tsx)（`Layout` を export） |
| `build` の出力 | `.next/` | `dist/` | `build/` |
| 生成される型 | `next typegen` → `.next/types` | Vite のプラグインが `src/routeTree.gen.ts` を書く | `react-router typegen` → `.react-router/types`（`./+types/home` で読む） |
| lint | ESLint（`eslint-config-next`） | ESLint（`@tanstack/eslint-config`）+ Prettier | なし |

Next.js 16.5 の create コマンドは、[next.config.ts](../apps/next/next.config.ts) で **`cacheComponents: true`** と `partialPrefetching: true` を有効にした状態で作る。これが既定なのが、いまの Next.js を理解する鍵になる（後述）。また、コーディングエージェント向けの `AGENTS.md`（「この Next.js は学習データのものと違う。`node_modules/next/dist/docs/` を読め」）も置く。`next dev` が書き戻すので消さずにコミットしている。

## ルーティングの定義の仕方

3 つとも「URL のパス → そのページのコンポーネント」の対応を作るが、**どこに書くか**が違う。

### Next.js: ディレクトリがそのままルート

`app/` の下のディレクトリが URL のパスになり、そこに置いた `page.tsx` がページ、`layout.tsx` が枠になる。`app/page.tsx` が `/`、`app/projects/[projectId]/page.tsx` を作れば `/projects/1` になる。ルートの表はどこにもなく、ファイルの置き場所が表そのもの。

```tsx
// apps/next/app/page.tsx
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <h1 className="mb-4 text-2xl font-bold">プロジェクト</h1>
      <Suspense fallback={<p>読み込み中…</p>}>
        <ProjectList />
      </Suspense>
    </main>
  );
}
```

`page.tsx`・`layout.tsx`・`loading.tsx` などの決まった名前のファイルだけがルートになるので、同じディレクトリに部品（`project-list.tsx`）やテストを置いてよい。

### TanStack Start: ファイルから「型付きのルートの木」を生成

`src/routes/` の下のファイルがルートになる点は Next.js に似ているが、各ファイルが `createFileRoute('/')({...})` で**ルートのオブジェクト**を export し、Vite のプラグインがそれを集めて [src/routeTree.gen.ts](../apps/tanstack/src/routeTree.gen.ts) を生成する。[src/router.tsx](../apps/tanstack/src/router.tsx) がその木から router を作り、`declare module` で型に登録する。

```tsx
// apps/tanstack/src/routes/index.tsx
export const Route = createFileRoute('/')({
  loader: () => getProjects(),
  pendingComponent: () => <p>読み込み中…</p>,
  component: Home,
})

function Home() {
  const result = Route.useLoaderData()
  // ...
}
```

生成した木が型になるので、`<Link to="/projects/$projectId" params={{ projectId: '1' }}>` のパスやパラメータを間違えると型エラーになる。TanStack の売りである「型安全なルーティング」はこの生成物から来ている。`routeTree.gen.ts` は生成物だがコミットする（`dev` や `build` を流す前に `typecheck` しても通るように。create コマンドの `.vscode/settings.json` は、このファイルを読み取り専用にする）。

### React Router: ルートの表を明示的に書く

[app/routes.ts](../apps/react-router/app/routes.ts) に、URL とルートモジュールのファイルの対応を**コードで**書く。

```ts
// apps/react-router/app/routes.ts
export default [index("routes/home.tsx")] satisfies RouteConfig;
```

ルートモジュール（[app/routes/home.tsx](../apps/react-router/app/routes/home.tsx)）は、`loader`・`default`（コンポーネント）・`ErrorBoundary`・`meta` などを決まった名前で export する。`react-router typegen` が、ルートごとに `Route.LoaderArgs`・`Route.ComponentProps` などの型を `.react-router/types` に生成し、`import type { Route } from "./+types/home"` で読む。

```tsx
// apps/react-router/app/routes/home.tsx
export async function loader() {
  const client = createServerClient(await devSessionCookie());
  const res = await client.api.projects.$get();
  if (res.status !== 200) {
    throw data("プロジェクトを読み込めませんでした", { status: res.status });
  }
  const { items } = await res.json();
  return { projects: items };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  // loaderData の型は loader の戻り値から付く
}
```

ファイルベースのルーティングを使いたければ `@react-router/fs-routes` で `routes.ts` をファイルから組み立てることもできるが、create コマンドの既定は表を書くやり方。

### まとめ

| | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| ルートの決め方 | ディレクトリとファイル名の規約 | ファイル + 生成されたルートの木 | `routes.ts` に表を書く |
| ページのデータ | `async` な Server Component の中で `await` | ルートの `loader` → `Route.useLoaderData()` | ルートモジュールの `loader` → `loaderData` の props |
| ローディング | `<Suspense fallback>`（または `loading.tsx`） | `pendingComponent` | なし（SSR では loader を待ってから HTML を返す。遷移中は `useNavigation()` で出す） |
| エラー | `error.tsx`（この PR では使わず、画面に直接出した） | `errorComponent`（この PR では loader の戻り値で出し分け） | ルートモジュールの `ErrorBoundary`。`throw data(...)` で投げる |
| 型の出どころ | `next typegen`（`PageProps<'/'>` など） | `routeTree.gen.ts` | `react-router typegen`（`./+types/*`） |

## サーバーで動く部分とブラウザで動く部分の境目

3 つとも SSR をするので、同じ React のコンポーネントが「サーバーで HTML を作るとき」と「ブラウザでハイドレーションするとき」の両方で動く。違うのは、**データを取るコード**がどこで動くかと、その境目をどう宣言するか。

### Next.js: 既定はサーバー（Server Components）

App Router のコンポーネントは、何も書かなければ **Server Component** で、サーバーでしか動かない。ブラウザには、描画した結果（RSC Payload）だけが送られ、コンポーネントの JS は届かない。だから [app/project-list.tsx](../apps/next/app/project-list.tsx) は `async` 関数にして、そのまま API を呼べる。

```tsx
// apps/next/app/project-list.tsx（サーバーでしか動かない）
export async function ProjectList() {
  await connection();
  const client = createClient(apiUrl(), {
    headers: { cookie: await devSessionCookie() },
  });
  const res = await client.api.projects.$get();
  // ...
  return <ProjectListView projects={items} />;
}
```

ブラウザで動かしたいコンポーネント（`useState` やクリックのハンドラを使うもの）だけ、ファイルの先頭に `'use client'` を書く。境目は「ファイル単位の宣言」で、**既定がサーバー**側にある。この PR の画面はまだ操作がないので、`'use client'` のファイルは 1 つもない。

`cacheComponents: true` のもとでは、Next.js は `build` のときに各ページを**できるところまで先に描画**して静的な殻（static shell）を作り、リクエストごとに変わる部分だけを後からストリーミングする（Partial Prerendering。`next build` の出力の `◐ /`）。そのため、

- キャッシュしない `fetch` などの I/O は `<Suspense>` の内側に置く（外に置くと `build` がエラーで教えてくれる）。`読み込み中…` が殻に入り、一覧は後から流れてくる
- `ProjectList` はリクエストの値（`cookies()` など）を使っていない。キャッシュしない `fetch` は事前描画から外れるので、`connection()` がなくても `build` は通る（試した）。それでも先頭で `await connection()`（`next/server`）を呼び、「ここから先はリクエストが来てから」を明示した。仮のログインは副作用のある POST なので、事前描画のときに走る余地を残したくないため。#6 で `cookies()` を使うようになれば、それ自体がリクエストを待つ印になる
- 逆に、`'use cache'` を付けたものだけがキャッシュされる。ユーザーごとに変わる API の応答をキャッシュしない、という [02 章](02-auth-and-cookies.md#ssr-で-cookie-を転送するときの注意) の注意は、Next.js では「`'use cache'` を付けない」ことになる

### TanStack Start: 既定は両方（isomorphic）、サーバーは `createServerFn` で切り出す

TanStack Start では、ルートの `loader` は**サーバーとブラウザの両方で動く**。最初の表示（SSR）ではサーバーで、その後のクライアント側の遷移ではブラウザで動く。だから loader に直接 API の秘密やサーバーでしか使えないものを書くと、ブラウザに配られてしまう。

サーバーでだけ動かしたい処理は `createServerFn` で包む（[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)）。

```ts
// apps/tanstack/src/server/projects.ts
export const getProjects = createServerFn({ method: 'GET' }).handler(
  async () => {
    const client = createClient(apiUrl(), {
      headers: { cookie: await devSessionCookie() },
    })
    const res = await client.api.projects.$get()
    // ...
  },
)
```

`tanstackStart()` プラグインが、ブラウザ向けのバンドルでは `handler` の中身を消し、代わりに `/_serverFn/...` への `fetch`（RPC）に置き換える。サーバーで呼ばれたときは、ただの関数呼び出しになる。`loader: () => getProjects()` は、SSR のときはサーバーで直接、遷移のときはブラウザから RPC で呼ばれる。実際に `pnpm --filter tanstack-app build` の出力で、シードのパスワードがサーバー側（`dist/server`）にだけあり、`dist/client` にないことを確かめた。

境目は「関数単位の宣言」で、**既定は両方**。素の TS の SPA に近い考え方（コードはブラウザでも動く）に、サーバーで動かす関数を足していく形。

### React Router: `loader` はサーバー、コンポーネントは両方

framework mode のルートモジュールでは、`loader`・`action` は**サーバーでだけ**動く。`reactRouter()` プラグインがブラウザ向けのバンドルから `loader` と、そこからしか使われない import を取り除く。ブラウザで動かしたい読み込みは、別に `clientLoader` を書く。クライアント側の遷移のときは、ブラウザが `.data` で終わる URL（`/projects.data` など）に `fetch` してサーバーの `loader` の結果を受け取る。

さらに、ファイル名に `.server` を付けたモジュール（[app/lib/api.server.ts](../apps/react-router/app/lib/api.server.ts)・[app/lib/dev-session.server.ts](../apps/react-router/app/lib/dev-session.server.ts)）は、ブラウザ向けのコードから import するとビルドがエラーになる。消し忘れの保険として、サーバー専用のものはこの名前にした。

境目は「export の名前（`loader` か `clientLoader` か）+ ファイル名の規約」。

### まとめ

| | Next.js | TanStack Start | React Router |
| --- | --- | --- | --- |
| コンポーネント | 既定はサーバーだけ。`'use client'` でブラウザにも | サーバー（SSR）とブラウザの両方 | サーバー（SSR）とブラウザの両方 |
| データ取得のコード | Server Component の中（サーバーだけ） | `loader` は両方。サーバーだけにするなら `createServerFn` | `loader` はサーバーだけ。ブラウザは `clientLoader` |
| 遷移のときのデータ | RSC Payload（描画済みの結果）を受け取る | ブラウザで `loader` を動かし、`createServerFn` は RPC | `.data` の URL で `loader` の結果を受け取る |
| 境目の宣言 | ファイル単位（`'use client'`） | 関数単位（`createServerFn`） | export の名前 + `.server` のファイル |
| 素の TS と比べると | 「サーバーで描画した結果を送る」なので、素の TS からいちばん遠い | 「ブラウザで動くコードに、サーバー関数を足す」なので、SPA にいちばん近い | 「サーバーの関数（loader / action）と画面」で、Web 標準のフォームと HTTP に近い |

## 仮のログイン（#6 で消す）

API の `/api/projects` はログインが要る（[02 章](02-auth-and-cookies.md)）。ログインの画面は #6 で作るので、それまでの間、**アプリのサーバー**がリクエストのたびにシードの 1 人目（佐藤 葵）としてログインし、返ってきた Cookie をそのまま API へのリクエストに付けている。

```ts
// apps/next/lib/dev-session.ts（3 つとも同じ形）
const seedUser = { email: "aoi@example.com", password: "password1234" };
const appOrigin = "http://localhost:3001";

export async function devSessionCookie(): Promise<string> {
  const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: appOrigin },
    body: JSON.stringify(seedUser),
  });
  // ...
  return res.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0]) // 属性を落として name=value だけにする
    .join("; ");
}
```

- API には手を入れていない。仕組みはこのファイル（[next](../apps/next/lib/dev-session.ts)・[tanstack](../apps/tanstack/src/lib/dev-session.ts)・[react-router](../apps/react-router/app/lib/dev-session.server.ts)）に閉じていて、呼んでいるのは一覧を取る 1 か所だけ。#6 ではこのファイルを消し、呼び出しを「ブラウザから来たリクエストの `Cookie` を転送する」に置き換える
- どれもサーバーでだけ動く（Server Component・`createServerFn`・`loader`）ので、パスワードはブラウザに配られない
- ログインのたびに `sessions` に行が増える（開発用の DB なので気にしていない。`pnpm db:seed` で消える）
- **`Origin` を付けている理由**: Node.js の `fetch`（undici）は、ブラウザと同じく `Sec-Fetch-Mode: cors` を自動で付ける。Better Auth はこのヘッダーを見て「ブラウザからのログイン」とみなし、`Origin` がないと 403（`MISSING_OR_NULL_ORIGIN`）を返す。curl（`Sec-Fetch-*` を付けない）では通るので気づきにくい。アプリのサーバーから `/api/auth/*` を呼ぶときは、ログインでも自分のアプリの Origin を付ける

## API の URL

API の URL は環境変数 `API_URL` で変えられる（既定 `http://localhost:8787`）。3 つとも、読むのはサーバーで動くコードの中だけ（[next](../apps/next/lib/api.ts)・[tanstack](../apps/tanstack/src/lib/api.ts)・[react-router](../apps/react-router/app/lib/api.server.ts)）。ブラウザから API を呼ぶようになったら、ブラウザ向けの変数（Next.js の `NEXT_PUBLIC_*`、Vite の `VITE_*`）が別に要る。

```sh
API_URL=http://localhost:8791 pnpm --filter next-app dev
```

Turborepo 経由の `pnpm dev` でも渡るよう、[turbo.json](../turbo.json) の `passThroughEnv` に足した。

## テスト

3 つとも Vitest + Testing Library（jsdom）で、一覧を描画する部品（`ProjectListView`）に props を渡して描画を確かめる。データを取る側（Server Component・`createServerFn`・`loader`）は、テストの対象にしていない。

- Next.js のドキュメント（`node_modules/next/dist/docs/app/guides/testing/vitest.md`）は、Vitest が **`async` な Server Component を描画できない**ので、それは E2E で確かめるよう勧めている。だから `ProjectList`（`async`）と `ProjectListView`（同期）を分けた
- React Router のドキュメントも、ルートモジュールそのもの（`Route.*` の型を使うもの）の単体テストは勧めず、`createRoutesStub` は再利用する部品に使い、ルート全体は E2E で確かめるよう書いている
- TanStack Start の create コマンド（いまの `@tanstack/cli`）はテストの雛形を作らない

テストの設定は、どれもアプリの `vite.config.ts` とは別の `vitest.config.*` に書いた。`tanstackStart()` や `reactRouter()` のプラグインはアプリ全体をビルドするためのもので、部品のテストには要らない。

| アプリ | 設定 | テスト |
| --- | --- | --- |
| `apps/next` | [vitest.config.mts](../apps/next/vitest.config.mts)（`@vitejs/plugin-react`、Next.js のドキュメントの通り） | [app/project-list-view.test.tsx](../apps/next/app/project-list-view.test.tsx) |
| `apps/tanstack` | [vitest.config.ts](../apps/tanstack/vitest.config.ts) | [src/components/ProjectListView.test.tsx](../apps/tanstack/src/components/ProjectListView.test.tsx) |
| `apps/react-router` | [vitest.config.ts](../apps/react-router/vitest.config.ts) | [app/components/project-list-view.test.tsx](../apps/react-router/app/components/project-list-view.test.tsx) |

## 違いと理由

- **Next.js** は「React をサーバーで動かすこと」を中心に据えている。Server Components で、データを取るコードと描画をサーバーに置き、ブラウザには結果と、`'use client'` の部品の JS だけを送る。`cacheComponents` で、何をキャッシュし何をリクエストごとにするかも明示させる。そのぶん、ブラウザとサーバーの往復が見えにくく、覚える規約（ファイル名、`'use client'`、`'use cache'`、`connection()`）が多い
- **TanStack Start** は「型安全なクライアントのルーター（TanStack Router）に、サーバーを足したもの」。コードは既定で両方で動き、サーバーでだけ動かしたい処理を `createServerFn` で RPC にする。ルートの木を生成して型にするので、URL・パラメータ・検索パラメータ・loader のデータが一本の型でつながる
- **React Router** は Remix の流れで、「HTTP のリクエストに対して loader / action（サーバーの関数）が応える」という Web 標準に近いモデル。ルートの表を明示的に書き、データは `loader`、変更は `<Form>` と `action`（#8 以降）。サーバーとブラウザの境目は loader の名前で決まるので分かりやすい

## 読むファイル

- Next.js: [app/page.tsx](../apps/next/app/page.tsx)・[app/project-list.tsx](../apps/next/app/project-list.tsx)・[app/layout.tsx](../apps/next/app/layout.tsx)・[next.config.ts](../apps/next/next.config.ts)
- TanStack Start: [src/routes/index.tsx](../apps/tanstack/src/routes/index.tsx)・[src/server/projects.ts](../apps/tanstack/src/server/projects.ts)・[src/routes/\_\_root.tsx](../apps/tanstack/src/routes/__root.tsx)・[src/router.tsx](../apps/tanstack/src/router.tsx)
- React Router: [app/routes.ts](../apps/react-router/app/routes.ts)・[app/routes/home.tsx](../apps/react-router/app/routes/home.tsx)・[app/root.tsx](../apps/react-router/app/root.tsx)・[react-router.config.ts](../apps/react-router/react-router.config.ts)
- 公式のドキュメント: Next.js は `apps/next/node_modules/next/dist/docs/`（インストールした版に同梱）、[TanStack Start の Execution Model](https://tanstack.com/start/latest/docs/framework/react/guide/execution-model)、[React Router の Testing](https://reactrouter.com/start/framework/testing)
