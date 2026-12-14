# 04. Nuxt・SolidStart・SvelteKit・Angular: create コマンドが作るもの

`apps/nuxt`・`apps/solid`・`apps/svelte`・`apps/angular` は、React 以外の 4 つのフレームワークで同じ画面を作る。前の章（[03-react-meta-frameworks.md](03-react-meta-frameworks.md)）の React の 3 つは「画面は React、外側（ルーティング・データ・サーバー）が違う」だったが、この 4 つは**画面を書く道具そのもの**（Vue・Solid・Svelte・Angular）から違う。この章では、4 つの公式の create コマンドが生成したものを並べ、React の 3 つとの違い、特に Angular の構成の違いを見る。

## やりたいこと

- `/` を開くと、API からプロジェクトの一覧を取って表示する
- HTML はサーバーで作る（SSR）。API を呼ぶのはアプリのサーバー
- `pnpm dev`・`build`・`typecheck`・`test`・`lint` をルートの Turborepo から流せる

ログインの画面はまだない（[#7](https://github.com/o-okn/frontend-catchup/issues/7) で作る）。API はログインが要るので、いまは**アプリのサーバーがシードの 1 人目（`aoi@example.com`）としてログインし、その Cookie で API を呼ぶ**仮の仕組みで動かしている（後述の「[仮のログイン](#仮のログイン-7-で消す)」）。

## 素の TS ならこう

`apps/vanilla` は Vite の SPA で、ブラウザだけで動く。ルーティングは `location.pathname` を見て自分で振り分け、データは画面を出してから `fetch` し、届いたら DOM を作り直す。サーバーとブラウザの境目はない。

ここから SSR をしたくなると、次の 3 つを自分で作ることになる。

1. 同じ画面のコードをサーバーでも動かして HTML を作る
2. サーバーで取ったデータを HTML に埋めてブラウザに渡し、ブラウザでもう一度取らずに済ませる（ハイドレーション）
3. ブラウザに配ってはいけないコード（秘密の値・API の URL の内側・仮のログインのパスワード）を分ける

4 つのフレームワークは、この 3 つをそれぞれのやり方で肩代わりする。違いが一番出るのは 2 と 3 で、「サーバーで動くコードをどう見分けるか」が 4 つで全部違う。

## create コマンド

| アプリ | ポート | コマンド（この PR で実行したもの） | 版 |
| --- | --- | --- | --- |
| `apps/nuxt` | 3004 | `npx create-nuxt@4.1.1 nuxt --template minimal --no-install --no-gitInit --packageManager pnpm -M @nuxt/eslint,@nuxt/test-utils` | Nuxt 4.7.1 / Vue 3.5.47 |
| `apps/solid` | 3005 | `npx create-solid@0.13.0 solid with-vitest --solidstart --v2 --ts` | SolidStart 2.2.5 / solid-js 1.9.21 / Solid Router 1.0.3 |
| `apps/svelte` | 3006 | `npx sv@1.10.0 create svelte --template minimal --types ts --add prettier eslint vitest="usages:unit,component" tailwindcss="plugins:none" --no-install --package-manager pnpm` | SvelteKit 3.5.2 / Svelte 5.61.0 |
| `apps/angular` | 3007 | `npx @angular/cli@22.3.1 new angular --directory angular --ssr --zoneless --style tailwind --routing --skip-git --skip-install --package-manager pnpm --ai-config none --interactive=false` | Angular 22.3.3 |

- **Nuxt**: `create-nuxt`（`npm create nuxt@latest`）は `nuxi init` の新しい入口。`-M` で公式モジュールを選べる。`--no-install` のときはモジュールを `nuxt.config.ts` に書くだけで `package.json` に足さないので、`@nuxt/eslint`・`@nuxt/test-utils` と、それぞれが使う `eslint`・`vitest` などは自分で入れた（[テスト](#テスト)）
- **SolidStart**: `create-solid` は「Solid 2.0」「SolidStart（2 が Stable、1 が Legacy）」「SolidJS + Vite」から選ぶ。issue の指定どおり SolidStart（`--solidstart --v2`）にした。SolidStart 2 は **Solid 1.x の上で動く**（Solid 2.0 は別系統で、公式サイト docs.solidjs.com はいま Solid 2.0 の内容になっている。SolidStart 2 + Solid Router 1 の書き方は `@solidjs/router` の README と公式テンプレート `solidjs/templates` の `solid-start-v2/` で確かめた）。テンプレートは Vitest 入りの `with-vitest` を選び、Tailwind は同じ CLI の `with-tailwindcss` テンプレートと同じ形で足した
- **SvelteKit**: `sv create` は `--add` でアドオン（Prettier・ESLint・Vitest・Tailwind）をまとめて入れる
- **Angular**: `ng new` に `--ssr`（サーバーレンダリング）と `--zoneless`（zone.js なし）を付けた。Angular 21 からは zoneless が既定で、`--zoneless` は明示しただけ。テストランナーは CLI の既定の Vitest
- どれも install と git init はさせず、モノレポのルートで `pnpm install` した

### モノレポに乗せるために変えたこと

- パッケージ名を `nuxt-app`・`solid-app`・`svelte-app`・`angular-app` にした（React の 3 つと同じく `*-app`）。create コマンドはディレクトリ名をそのまま名前にするが、`nuxt`・`svelte` は依存しているパッケージと同じ名前になり、`pnpm --filter` が紛らわしい
- create コマンドが置いた入れ子の `pnpm-workspace.yaml`（SvelteKit・Angular）、`pnpm-lock.yaml`（SolidStart）、`package.json` の `packageManager`（Angular）を消した。Angular の `pnpm-workspace.yaml` にあったビルドスクリプトの許可（`@parcel/watcher`・`lmdb`・`msgpackr-extract` は `false`）は、ルートの [pnpm-workspace.yaml](../pnpm-workspace.yaml) に移した
- `dev` のポートを 3004〜3007 に固定し、`typecheck`・`test`・`lint` を揃えた（下の表）
- `api`（`workspace:*`）を依存に足し、Nuxt・SolidStart・SvelteKit は型付きクライアント `api/client` で、Angular は `HttpClient` で API を呼ぶ（Angular でも型は `api/client` から取る）

| | `typecheck` | `lint` | `test` |
| --- | --- | --- | --- |
| Nuxt | `nuxt typecheck`（中身は `vue-tsc`） | `eslint .`（`@nuxt/eslint`） | `vitest run`（`@nuxt/test-utils`） |
| SolidStart | `tsc` | なし（create コマンドが linter を入れない。表示するだけ） | `vitest run` |
| SvelteKit | `svelte-kit sync && svelte-check` | `prettier --check . && eslint .`（create コマンドのまま） | `vitest run` |
| Angular | `ngc -p tsconfig.app.json --noEmit`（`.spec` も） | `prettier --check .`（`ng new` が入れた Prettier の設定） | `ng test --watch=false` |

`.vue`・`.svelte`・Angular のテンプレートは `tsc` だけでは型を確かめられない。それぞれ専用の道具（`vue-tsc`・`svelte-check`・Angular のコンパイラ `ngc`）が要る点が、`.tsx` で済む React・Solid との違い。Angular の公式の lint は `ng add angular-eslint` で足すもので、`ng new` は入れない。

## ディレクトリ構成

```
apps/nuxt/                          apps/solid/
├── app/                            ├── src/
│   ├── app.vue        ← 全ページの枠 │   ├── app.tsx          ← 全ページの枠（Router）
│   ├── pages/                      │   ├── entry-client.tsx ← ブラウザの入口
│   │   └── index.vue  ← /          │   ├── entry-server.tsx ← サーバーの入口（<html>）
│   └── assets/css/main.css         │   ├── routes/
├── server/            ← Nitro      │   │   └── index.tsx    ← /
│   ├── api/projects.get.ts         │   ├── components/ProjectList.tsx
│   └── utils/dev-session.ts        │   └── lib/
├── test/nuxt/index.test.ts         │       ├── projects.ts  ← query + "use server"
├── nuxt.config.ts                  │       └── dev-session.ts
└── vitest.config.ts                ├── vite.config.ts
                                    └── vitest.config.ts

apps/svelte/                        apps/angular/
├── src/                            ├── src/
│   ├── app.html       ← <html>     │   ├── index.html          ← <html>
│   ├── env.ts         ← 環境変数   │   ├── main.ts             ← ブラウザの入口
│   ├── lib/server/dev-session.ts   │   ├── main.server.ts      ← サーバーの入口
│   └── routes/                     │   ├── server.ts           ← Express のサーバー
│       ├── +layout.svelte ← 枠     │   └── app/
│       ├── +page.server.ts ← データ│       ├── app.ts / app.html   ← ルートのコンポーネント
│       ├── +page.svelte   ← /      │       ├── app.config.ts       ← DI の設定（共通）
│       └── +error.svelte           │       ├── app.config.server.ts← DI の設定（サーバー）
├── vite.config.ts                  │       ├── app.routes.ts       ← ルートの表
└── eslint.config.js                │       ├── app.routes.server.ts← ルートごとの描画方式
                                    │       ├── projects/projects.ts・.html・.spec.ts
                                    │       ├── api-url.ts
                                    │       └── dev-session.interceptor.ts
                                    └── angular.json
```

| | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- |
| 画面の部品 | `.vue`（SFC、`<script setup>` + `<template>`） | `.tsx`（JSX） | `.svelte`（runes） | クラス + `@Component` + `.html` のテンプレート |
| ビルドの道具 | Vite（Nuxt が内蔵） | Vite + `solidStart()` + `nitro()` | Vite + `sveltekit()` | Angular CLI（`@angular/build`、中身は esbuild と Vite） |
| サーバー | Nitro（`server/`） | Nitro 3 | SvelteKit 自身（アダプターで変える） | Express（`src/server.ts`）+ `@angular/ssr` |
| 設定ファイル | [nuxt.config.ts](../apps/nuxt/nuxt.config.ts) | [vite.config.ts](../apps/solid/vite.config.ts) | [vite.config.ts](../apps/svelte/vite.config.ts) | [angular.json](../apps/angular/angular.json) |
| HTML の枠 | Nuxt が持つ（`app.vue` は中身だけ） | [entry-server.tsx](../apps/solid/src/entry-server.tsx) | [app.html](../apps/svelte/src/app.html) | [index.html](../apps/angular/src/index.html) |
| `build` の出力 | `.output/` | `.output/` | `.svelte-kit/output/` | `dist/angular/` |
| 生成される型 | `.nuxt/`（自動 import・ルート・サーバールートの型） | なし | `.svelte-kit/`（`./$types`） | なし |

## ルーティングの定義の仕方

- **Nuxt**: `app/pages/` の下のファイルがそのままルートになる（`pages/index.vue` が `/`）。`app.vue` の `<NuxtPage />` にページが入る。Next.js の `app/` に近い
- **SolidStart**: `src/routes/` の下のファイルがルートになり、[app.tsx](../apps/solid/src/app.tsx) の `<FileRoutes />` がそれを Solid Router の `<Router>` に流し込む。ルーターは別パッケージ（`@solidjs/router`）で、「ファイル → ルート」の部分だけを SolidStart が持つ
- **SvelteKit**: `src/routes/` の下の**ディレクトリ**がルートで、中の `+page.svelte`（画面）・`+page.server.ts`（サーバーのデータ）・`+layout.svelte`・`+error.svelte` を名前で見分ける。1 つのルートが役割ごとのファイルに分かれる
- **Angular**: [app.routes.ts](../apps/angular/src/app/app.routes.ts) に `{ path: '', component: Projects }` の表を**コードで**書く。ファイルの置き場所はルートに関係しない。React Router の `routes.ts` に近い

```ts
// apps/angular/src/app/app.routes.ts
export const routes: Routes = [{ path: '', component: Projects, title: 'プロジェクト' }];
```

Angular だけはもう 1 つ、[app.routes.server.ts](../apps/angular/src/app/app.routes.server.ts) に「そのルートをどう描画するか」（`Server`・`Client`・`Prerender`）を書く。`ng new` の既定は全ルート `Prerender`（ビルド時に HTML を作る）だが、プロジェクトの一覧はユーザーごとに違うので `Server` にした（[02-auth-and-cookies.md](02-auth-and-cookies.md) の「ユーザーごとのキャッシュに注意」）。

## サーバーで動く部分とブラウザで動く部分の境目

ここが 4 つで一番違う。同じ「API を呼んで一覧を出す」が、次のように分かれる。

### Nuxt: サーバールート（Nitro）と `useFetch`

`server/` の下は Nitro（Nuxt のサーバー）のコードで、ブラウザには配られない。[server/api/projects.get.ts](../apps/nuxt/server/api/projects.get.ts) がアプリ自身の `GET /api/projects`（3004 番）になり、そこで API（8787 番）を呼ぶ。

```ts
// apps/nuxt/server/api/projects.get.ts
export default defineEventHandler(async (event) => {
  const { apiUrl } = useRuntimeConfig(event)
  const client = createClient(apiUrl, {
    headers: { cookie: await devSessionCookie(apiUrl, getRequestURL(event).origin) },
  })
  const res = await client.api.projects.$get()
  // ...
  return await res.json()
})
```

ページは `useFetch('/api/projects')` で自分のサーバールートを呼ぶ。最初の表示ではサーバーの中で直接呼ばれ、結果は HTML に埋め込まれた payload でブラウザに渡る（ブラウザはもう一度呼ばない）。画面の中で遷移してきたときは、ブラウザが 3004 番の `/api/projects` を呼ぶ。`useFetch` の戻り値の型は、サーバールートの戻り値から自動で付く。

```vue
<!-- apps/nuxt/app/pages/index.vue -->
<script setup lang="ts">
const { data, status, error } = await useFetch('/api/projects')
</script>
```

アプリの `/api/projects`（3004）と API の `/api/projects`（8787）は別物なので注意。Nuxt では「ブラウザ → アプリのサーバー（BFF）→ API」の形が素直に書ける。

### SolidStart: `"use server"` の関数

関数の先頭に `"use server"` と書くと、その関数の中身はサーバーだけに残り、ブラウザ側のコードでは「サーバーに RPC する関数」に置き換わる。Solid Router の `query` で包むと、同じリクエストの中で重複を除き、キャッシュのキーが付く。

```ts
// apps/solid/src/lib/projects.ts
export const getProjects = query(async () => {
  "use server";
  const apiUrl = process.env.API_URL ?? "http://localhost:8787";
  const origin = new URL(getRequestEvent()!.request.url).origin;
  // ... API を呼んで items を返す
}, "projects");
```

ルートは `preload` で取り始め、コンポーネントで `createAsync` で受ける。読む前に値がまだなければ `<Suspense>` の fallback が出る。

```tsx
// apps/solid/src/routes/index.tsx
export const route = { preload: () => getProjects() } satisfies RouteDefinition;

export default function Home() {
  const projects = createAsync(() => getProjects());
  // <ErrorBoundary> と <Suspense> の中で projects() を読む
}
```

境目は「ファイル」ではなく「関数」の単位で、同じファイルにサーバーの関数とブラウザのコードが並ぶ。TanStack Start の `createServerFn` や React の Server Functions と同じ考え方。

### SvelteKit: `+page.server.ts` の `load`

ファイル名に `.server` が付く（`+page.server.ts`）か、`server` ディレクトリ（`src/lib/server/`）に置いたモジュールはサーバー専用で、ブラウザ側のコードから import するとビルドがエラーになる。

```ts
// apps/svelte/src/routes/+page.server.ts
export const load: PageServerLoad = async ({ url }) => {
	const client = createClient(API_URL, {
		headers: { cookie: await devSessionCookie(API_URL, url.origin) }
	});
	const res = await client.api.projects.$get();
	if (res.status !== 200) {
		const body = await res.json();
		error(res.status, body.error.message);
	}
	const { items } = await res.json();
	return { projects: items };
};
```

`load` の戻り値は `+page.svelte` の `data` に入る（型は生成された `./$types` の `PageProps`）。画面の中の遷移では、ブラウザが SvelteKit の `__data.json` を取りに来る。失敗は `error()` を投げ、[+error.svelte](../apps/svelte/src/routes/+error.svelte) が出る。React Router の `loader` と `ErrorBoundary` にいちばん近い。

環境変数は SvelteKit 3 から [src/env.ts](../apps/svelte/src/env.ts) で `defineEnvVars` に宣言し、`$app/env/private` から import する（`$env/dynamic/private` は SvelteKit 3 で非推奨）。private な変数はブラウザ側から import できない。

### Angular: 同じコンポーネントが両方で動き、DI でサーバーだけ差し替える

Angular は他の 3 つと考え方が違う。**サーバー専用のファイルや関数はない**。コンポーネントはサーバーでもブラウザでも同じものが動き、`HttpClient`（ここでは signal で状態を返す `httpResource`）で API を直接呼ぶ。

```ts
// apps/angular/src/app/projects/projects.ts
@Component({ selector: 'app-projects', templateUrl: './projects.html' })
export class Projects {
  private readonly apiUrl = inject(API_URL);
  protected readonly projects = httpResource<ProjectList>(() => `${this.apiUrl}/api/projects`);
}
```

```html
<!-- apps/angular/src/app/projects/projects.html -->
@if (projects.hasValue()) {
  <ul>@for (project of projects.value().items; track project.id) { <li>…</li> }</ul>
} @else if (projects.error()) {
  <p role="alert">読み込めませんでした</p>
} @else if (projects.isLoading()) {
  <p>読み込み中…</p>
}
```

サーバーとブラウザの違いは **DI（依存性注入）の設定**で出す。[app.config.ts](../apps/angular/src/app/app.config.ts) が両方で使う設定、[app.config.server.ts](../apps/angular/src/app/app.config.server.ts) がそれにサーバーだけの設定を `mergeApplicationConfig` で重ねたもの。仮のログインの Cookie を付ける HTTP インターセプターは、サーバーの設定にだけ入れている。

```ts
// apps/angular/src/app/app.config.server.ts
const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    provideHttpClient(withInterceptors([devSessionInterceptor])),
    { provide: API_URL, useFactory: () => { /* process.env.API_URL を読み、TransferState でブラウザに渡す */ } },
  ],
};
```

サーバーで取った応答は、`HttpClient` の**転送キャッシュ**（transfer cache）が HTML の `<script id="ng-state">` に埋め込み、ブラウザは最初の描画のあいだそれを使う（もう一度呼ばない）。キャッシュのキーは URL なので、サーバーとブラウザで API の URL を揃える必要があり、[api-url.ts](../apps/angular/src/app/api-url.ts) で `TransferState` を使ってサーバーの値をブラウザに渡している。

### まとめ

| | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- |
| サーバー専用の印 | `server/` ディレクトリ | 関数の `"use server"` | `.server` のファイル・`server/` ディレクトリ | なし（DI の設定を分ける） |
| ページのデータ | `useFetch`（自分のサーバールートを呼ぶ） | `query` + `createAsync`、`preload` | `+page.server.ts` の `load` → `data` | コンポーネントの `httpResource` |
| サーバーで取ったデータの受け渡し | payload | シリアライズしてストリーミング | `load` の戻り値を埋め込む | `HttpClient` の転送キャッシュ |
| 画面の中の遷移でブラウザが呼ぶもの | アプリのサーバールート | サーバー関数（RPC） | `__data.json` | API（直接） |
| ローディング | `status === 'pending'` | `<Suspense fallback>` | なし（`load` を待ってから表示） | `isLoading()` |
| エラー | `error`（サーバールートの `createError` の `message` は `error.data` に入る） | `<ErrorBoundary>` | `error()` → `+error.svelte` | `error()` |
| API の URL | `NUXT_API_URL`（`runtimeConfig.apiUrl`） | `API_URL` | `API_URL`（`src/env.ts`） | `API_URL`（サーバーで読んでブラウザへ） |

Angular だけ「画面の中の遷移で、ブラウザが API を直接呼ぶ」。他の 3 つはブラウザもアプリのサーバーを経由する。そのため #7 では、Angular だけブラウザからの Cookie（`credentials: 'include'`、[02-auth-and-cookies.md](02-auth-and-cookies.md) の SPA の形）とサーバーからの Cookie の転送の両方を扱うことになる。

## React の 3 つとの違い

React の 3 つ（[03-react-meta-frameworks.md](03-react-meta-frameworks.md)）の create コマンドの生成物は、各公式ドキュメント（[Next.js の Installation](https://nextjs.org/docs/app/getting-started/installation)、[TanStack Start の Quick Start](https://tanstack.com/start/latest/docs/framework/react/quick-start) と [Build from Scratch](https://tanstack.com/start/latest/docs/framework/react/build-from-scratch)、[React Router の Installation](https://reactrouter.com/start/framework/installation) と[既定のテンプレート](https://github.com/remix-run/react-router-templates/tree/main/default)）で確かめた。

### 画面の部品と、変わったところを描き直す仕組み

React の 3 つは画面がどれも React なので、「状態が変わったらコンポーネントの関数をもう一度呼び、仮想 DOM の差分を DOM に当てる」は共通。この 4 つは、そこからして違う。

| | 書き方 | 変わったときに何が動くか |
| --- | --- | --- |
| React（3 つ） | JSX | コンポーネントの関数をもう一度呼び、仮想 DOM の差分を当てる |
| Vue（Nuxt） | `.vue` のテンプレート | リアクティブな値に依存するコンポーネントの描画関数をもう一度呼び、仮想 DOM の差分を当てる（どのコンポーネントかは依存の追跡で決まる） |
| Solid | JSX | コンポーネントの関数は最初の 1 回だけ。シグナルを読んでいる DOM の箇所だけを直接書き換える（仮想 DOM なし） |
| Svelte 5 | `.svelte`（runes） | コンパイラが「この値が変わったらこの DOM を書き換える」コードを生成する |
| Angular | クラス + テンプレート | zoneless では signal の変化（とイベント）で、そのコンポーネントのテンプレートを確かめ直して DOM を書き換える |

Solid は React と同じ JSX なのに、仕組みは正反対（関数がもう一度呼ばれない）。この違いは後の章（リアクティビティ）で詳しく書く。

### ルーティングとサーバーの境目

| | ルートの決め方 | サーバー専用の印 |
| --- | --- | --- |
| Next.js | `app/` のディレクトリ + `page.tsx` | 既定がサーバー（Server Components）。ブラウザで動かすものに `"use client"` |
| TanStack Start | `src/routes/` のファイル + 生成されたルートの木 | `createServerFn` |
| React Router | `app/routes.ts` に表を書く | ルートモジュールの `loader`、`*.server.ts` |
| Nuxt | `app/pages/` のファイル | `server/` ディレクトリ |
| SolidStart | `src/routes/` のファイル（`<FileRoutes />`） | `"use server"` |
| SvelteKit | `src/routes/` のディレクトリ + `+page` などの名前 | `+page.server.ts`・`server/` |
| Angular | `app.routes.ts` に表を書く | なし（DI の設定を分ける） |

近いものを並べると、SvelteKit の `+page.server.ts` の `load` は React Router の `loader`、SolidStart の `"use server"` は TanStack Start の `createServerFn`、Nuxt の `pages/` は Next.js の `app/` に近い。Next.js だけが「コンポーネント自体がサーバーで動き、ブラウザに JS を送らない」（Server Components）で、他の 6 つはコンポーネントをサーバーでもブラウザでも動かす（ハイドレーションする）。

### Angular の構成の違い

Angular は、React の 3 つとも他の 3 つとも構成の考え方が違う。

1. **フレームワークの外側と内側が 1 つ。** React の 3 つは「React（画面）+ メタフレームワーク（外側）」、Nuxt・SolidStart・SvelteKit も「Vue・Solid・Svelte + その外側」の 2 層だが、Angular はルーター・HTTP クライアント・フォーム・SSR・DI・ビルド（CLI）を全部公式で持つ。`HttpClient` も `@angular/router` も Angular の一部で、選ぶものがない。業務システムで好まれる理由の 1 つ
2. **DI（依存性注入）が中心にある。** Go でインターフェースを受け取って差し替えるのと同じ考え方を、フレームワークがコンテナとして持つ。`inject(API_URL)` は「API_URL という印に対して、いまの環境で登録されているものをくれ」で、サーバーとブラウザで別の値を登録できる。他の 6 つは、環境の違いを「サーバー専用のファイル・関数」で表す。Angular は「同じコードに、環境ごとに違う部品を注入する」で表す
3. **設定が `angular.json` に集まる。** ビルド・開発サーバー・テストの設定は Vite の設定ファイルではなく `angular.json`（`architect` の `build`・`serve`・`test`）に書き、`ng build`・`ng serve`・`ng test` が読む。中では esbuild と Vite を使っているが、直接は触らない
4. **ルートごとに描画の方式を選ぶ。** `app.routes.server.ts` で、ルートごとに SSR・CSR・ビルド時の静的生成を選ぶ。既定は静的生成（`Prerender`）で、ユーザーごとのデータを出すページは `Server` にする必要がある
5. **入口が 3 つ。** [main.ts](../apps/angular/src/main.ts)（ブラウザ）、[main.server.ts](../apps/angular/src/main.server.ts)（サーバーでの描画）、[server.ts](../apps/angular/src/server.ts)（Express の HTTP サーバー。`AngularNodeAppEngine` に渡す）。他の 6 つでは、HTTP サーバーの部分はフレームワーク（Nitro・Next.js・SvelteKit のアダプターなど）が隠している
6. **コンポーネントがクラス。** `@Component` のデコレーターと `.html` のテンプレート。状態は signal（`signal`・`computed`・`httpResource`）で持つ。NgModule と zone.js は使わない（いまの既定）
7. **テストは CLI が持つ。** `ng test` が Vitest をビルドの設定ごと動かし、`TestBed` でコンポーネントを DI ごと組み立てる。他のアプリは `vitest` を直接呼ぶ

## 仮のログイン（#7 で消す）

API はログインが要るが、ログインの画面は #7 で作る。それまでは、アプリのサーバーが**リクエストのたびに** `aoi@example.com` / `password1234` で `POST /api/auth/sign-in/email` し、`Set-Cookie` の `name=value` を `Cookie` にして API を呼ぶ。API には手を入れていない。

| アプリ | 仮のログインのファイル | 呼んでいるところ |
| --- | --- | --- |
| Nuxt | [server/utils/dev-session.ts](../apps/nuxt/server/utils/dev-session.ts) | [server/api/projects.get.ts](../apps/nuxt/server/api/projects.get.ts) |
| SolidStart | [src/lib/dev-session.ts](../apps/solid/src/lib/dev-session.ts) | [src/lib/projects.ts](../apps/solid/src/lib/projects.ts)（`"use server"` の中） |
| SvelteKit | [src/lib/server/dev-session.ts](../apps/svelte/src/lib/server/dev-session.ts) | [src/routes/+page.server.ts](../apps/svelte/src/routes/+page.server.ts) |
| Angular | [src/app/dev-session.interceptor.ts](../apps/angular/src/app/dev-session.interceptor.ts) | [app.config.server.ts](../apps/angular/src/app/app.config.server.ts) の `withInterceptors`。加えて [app.config.ts](../apps/angular/src/app/app.config.ts) の `withHttpTransferCacheOptions({ includeRequestsWithAuthHeaders: true })` |

- どれもサーバー専用の場所にあり、ビルドしたブラウザ向けの出力（`.output/public`・`.svelte-kit/output/client`・`dist/angular/browser`）にパスワードが入っていないことを確かめた
- **ログインのリクエストに自分のアプリの `Origin` を付けている。** Node.js の `fetch`（undici）は `Sec-Fetch-Mode: cors` を自動で付けるので、Better Auth はブラウザからのログインとみなし、`Origin` がないと 403（`MISSING_OR_NULL_ORIGIN`）を返す（curl は付けないので通る）。`Origin` は受け取ったリクエストの URL から作る（Nuxt は `getRequestURL(event).origin`、SolidStart は `getRequestEvent()`、SvelteKit は `load` の `url`、Angular は `inject(REQUEST)`）。既定の `WEB_ORIGINS` に 3004〜3007 が入っているので通る
- **Angular の転送キャッシュ**: `HttpClient` は `Cookie` ヘッダーの付いたリクエストを既定では転送キャッシュに入れない（ユーザーごとの応答をキャッシュしないため）。インターセプターが付けた `Cookie` も対象になるので、そのままだとブラウザがもう一度 API を呼び、ブラウザには Cookie がないので 401 になる。仮に `includeRequestsWithAuthHeaders: true` にした。描画の方式を `Server` にしていて HTML は共有のキャッシュに乗らないので、他のユーザーに見えることはない。#7 で本物の Cookie にするとき、このままにするか、ブラウザで取り直す（`credentials: 'include'`）かを決める
- #7 では、各アプリのこのファイルを消し、呼んでいるところを「受け取ったリクエストの `Cookie` を転送する」に置き換える（[02-auth-and-cookies.md](02-auth-and-cookies.md) の「SSR で Cookie を転送するときの注意」）

## テスト

どれも「プロジェクトを並べる」1 件（Angular はエラーの表示も）。DOM は jsdom（Nuxt は happy-dom）。

| アプリ | 道具 | テストするもの |
| --- | --- | --- |
| Nuxt | `@nuxt/test-utils`（Nuxt 環境）+ `@testing-library/vue` | ページ全体を `renderSuspended` で描き、`registerEndpoint` でサーバールートを差し替える（[test/nuxt/index.test.ts](../apps/nuxt/test/nuxt/index.test.ts)） |
| SolidStart | `@solidjs/testing-library` | 一覧の部品 `ProjectList`（[ProjectList.test.tsx](../apps/solid/src/components/ProjectList.test.tsx)） |
| SvelteKit | `@testing-library/svelte` | `+page.svelte` に `data` を渡して描く（[page.svelte.test.ts](../apps/svelte/src/routes/page.svelte.test.ts)） |
| Angular | `ng test`（Vitest）+ `@testing-library/angular` | `Projects` を描き、`HttpTestingController` で API の応答を流し込む（[projects.spec.ts](../apps/angular/src/app/projects/projects.spec.ts)） |

- Nuxt の `useFetch` や自動 import は Nuxt の中でしか動かないので、Nuxt の公式のテストの道具 `@nuxt/test-utils` で Nuxt 環境を立てる（公式ドキュメントの Testing のページの構成。`@vue/test-utils`・`happy-dom` も同じページが挙げているもの）
- SvelteKit の create コマンドは、コンポーネントのテストを Vitest の**ブラウザモード**（Playwright で本物の Chromium を動かす、`vitest-browser-svelte`）で作る。issue の指定（Testing Library）と、CI で Chromium を入れずに済むことから、Svelte の公式ドキュメントの Testing のページにあるもう 1 つのやり方（jsdom + `@testing-library/svelte`）に替えた
- Angular はサーバーの差し替えを DI でやる（`provideHttpClientTesting()` で `HttpClient` の下を偽物にする）。他のアプリは描画する部品にデータを直接渡すか、Nuxt の `registerEndpoint` のようにフレームワークの仕組みで差し替える

## 動かし方

```sh
pnpm --filter api dev                       # API を 8787 番で
pnpm --filter nuxt-app dev                  # http://localhost:3004
pnpm --filter solid-app dev                 # http://localhost:3005
pnpm --filter svelte-app dev                # http://localhost:3006
pnpm --filter angular-app dev               # http://localhost:3007
```

API を別のポートで立てたときは、Nuxt は `NUXT_API_URL`、他の 3 つは `API_URL` で変える（例: `API_URL=http://localhost:8792 pnpm --filter svelte-app dev`）。どちらも `turbo.json` の `dev` の `passThroughEnv` に入れてある。

## 違いと理由

- **サーバー専用の印の付け方が違うのは、何を単位に「サーバーで動く」を決めるかが違うから。** Nuxt はサーバーを丸ごと別のディレクトリ（Nitro）にして「アプリのサーバーに API を作る」形にした。SvelteKit はルートの中で「データを取るファイル」を分けた。SolidStart は関数の単位まで細かくし、どこからでもサーバーを呼べるようにした。Angular はフレームワーク全体が DI の上にあるので、環境の違いも DI で吸収する
- **Angular だけブラウザが API を直接呼ぶのは、`HttpClient` がサーバーとブラウザで同じ部品だから。** 転送キャッシュで最初の 1 回は省けるが、それ以降はブラウザから呼ぶ。他の 3 つは BFF（アプリのサーバー）を挟むのが標準の形
- **型チェックの道具が違うのは、テンプレートの書き方が違うから。** JSX（React・Solid）は TypeScript がそのまま読めるが、`.vue`・`.svelte`・Angular のテンプレートは独自の文法なので、専用の道具が TypeScript に橋渡しする

## 読むファイル

- Nuxt: [nuxt.config.ts](../apps/nuxt/nuxt.config.ts)・[app/pages/index.vue](../apps/nuxt/app/pages/index.vue)・[server/api/projects.get.ts](../apps/nuxt/server/api/projects.get.ts)
- SolidStart: [src/app.tsx](../apps/solid/src/app.tsx)・[src/routes/index.tsx](../apps/solid/src/routes/index.tsx)・[src/lib/projects.ts](../apps/solid/src/lib/projects.ts)
- SvelteKit: [src/routes/+page.server.ts](../apps/svelte/src/routes/+page.server.ts)・[src/routes/+page.svelte](../apps/svelte/src/routes/+page.svelte)・[src/env.ts](../apps/svelte/src/env.ts)
- Angular: [app.config.ts](../apps/angular/src/app/app.config.ts)・[app.config.server.ts](../apps/angular/src/app/app.config.server.ts)・[app.routes.server.ts](../apps/angular/src/app/app.routes.server.ts)・[projects/projects.ts](../apps/angular/src/app/projects/projects.ts)・[server.ts](../apps/angular/src/server.ts)
- 公式ドキュメント: [Nuxt: server](https://nuxt.com/docs/4.x/directory-structure/server)・[Nuxt: Testing](https://nuxt.com/docs/4.x/getting-started/testing)・[SvelteKit: Loading data](https://svelte.dev/docs/kit/load)・[SvelteKit: Environment variables](https://svelte.dev/docs/kit/environment-variables)・[Svelte: Testing](https://svelte.dev/docs/svelte/testing)・[Angular: SSR](https://angular.dev/guide/ssr)・[Angular: httpResource](https://angular.dev/guide/http/http-resource)・[Solid Router の README](https://github.com/solidjs/solid-router)
