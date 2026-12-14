# 12. デプロイ先とアダプター: フレームワークとホスティングの関係

## やりたいこと

- 実際にはデプロイしない。8 つのアプリの本番のビルドを作り、**何ができあがるか**（Node のサーバー、静的ファイル、エッジ向けの出力）を調べて比べる
- Nitro（Nuxt・SolidStart・TanStack Start）のプリセット、SvelteKit の adapter、React Router の adapter、Angular の SSR、Next.js の出力（`standalone`）と Vercel・OpenNext が、それぞれ何をしているのかを書く
- 8 つのアプリを本番のモードで Node で立てられることを確かめる（[11 章](11-testing.md)の E2E が本番のビルドを立てて流している）
- Vercel と Next.js の関係、Cloudflare（Workers）や Node のサーバーで動かすときに何が変わるかを書く

### 調べ方

- 版: Next.js 16.5.1、TanStack Start 1.170.1、React Router 8.5.4（`@react-router/serve` 8.5.4）、Nuxt 4.7.1（Nitro 2 = nitropack 2.14.0）、SolidStart 2.2.5（Nitro 3 = `nitro` 3.0.260610-beta）、SvelteKit 3.5.2（`@sveltejs/adapter-auto` 8.0.1）、Angular 22.3（`@angular/ssr` 22.3.1）、Vite 8.4.2
- 公式ドキュメント: Next.js は同梱の docs（`node_modules/next/dist/docs/`）、ほかは各公式サイト（下の各節にリンク）。2026-12-14 に読んだ
- **ビルドの出力を調べるために、設定を一時的に変えてビルドした**（Next.js の `output: 'standalone'`、Nitro のプリセット、TanStack Start に Nitro）。全部元に戻し、コミットしていない。**新しいアダプターのパッケージは入れていない**（`@sveltejs/adapter-node`・`@opennextjs/cloudflare`・`@vercel/react-router` など）。それが要るものは公式ドキュメントで確かめたことだけを書く
- 「ビルドの出力だけで動くか」は、出力のディレクトリだけをリポジトリの外（`node_modules` がない場所）にコピーして立て、API（8787）にログインした Cookie で `/projects/1` を取り、一覧の 10 件が HTML に入っているかを [inspect-html.mjs](../e2e/rendering/inspect-html.mjs)（10 章）で見た

## 本質: ビルドの出力は「静的ファイル」と「`Request` を受けて `Response` を返す関数」

8 つのビルドの出力を開くと、どれも同じ 2 つに分かれている。

1. **静的ファイル**（ブラウザに配る JS・CSS・画像、先に描いておいた HTML）。どこに置いても同じで、CDN に載せられる
2. **サーバーで動くコード**。中身は、ほぼ全部が「Web 標準の `Request` を受けて `Response` を返す関数」になっている

2 を確かめるため、サーバーを立てずに、ビルドの出力の関数を Node から直接呼んだ（API なしで `/login`）。

| アプリ | ビルドの出力の中の関数 | 呼び方 | 結果 |
| --- | --- | --- | --- |
| TanStack Start | `dist/server/server.js` の `default` | `server.default.fetch(new Request(url))` | 200 `text/html` |
| React Router | `build/server/index.js`（ルート・アセットの一覧などの「ビルドの説明」） | `createRequestHandler(build)(new Request(url))`（`react-router` の関数） | 200 `text/html` |
| SvelteKit | `.svelte-kit/output/server/index.js` の `Server` と `manifest.js` | `new Server(manifest)` → `init({ env })` → `respond(new Request(url), …)` | 200 `text/html` |
| Nuxt・SolidStart | Nitro がこの関数を作り、プリセットで包んだもの（下） | — | — |
| Angular | `AngularAppEngine#handle(request)`（`@angular/ssr`。Node 向けの `AngularNodeAppEngine` はその Node 版） | [server.ts](../apps/angular/src/server.ts) が Express から呼ぶ | — |

この関数があれば、あとは「どこで、どう呼ぶか」だけが残る。

- **Node のサーバー**: `http.createServer` で受けた Node の `req`・`res` を `Request`・`Response` に変えて関数を呼ぶ（`@react-router/node` の `createRequestListener`、Nitro の `node-server` プリセット、Angular の `writeResponseToNodeResponse`）
- **Cloudflare Workers**: Workers は最初から `export default { fetch(request, env, ctx) }` の形なので、関数をほぼそのまま渡せる。環境変数は `env`（バインディング）で、リクエストごとに渡される
- **Vercel**: 関数を「Vercel の関数（Vercel Functions）」の形に詰め、静的ファイルと経路の表を [Build Output API](https://vercel.com/docs/build-output-api)（`.vercel/output/`）の形に並べる

この「包む」部分が**アダプター**（Nitro では**プリセット**）。フレームワークがアダプターの仕組みを持っているのは、サーバーで動くコードを 1 つの形（`Request` → `Response`）にまとめておけば、ホスティングごとの差を薄い層に閉じ込められるから。

Go で言うと、フレームワークのビルドの出力は `http.Handler`（`ServeHTTP(w, r)`）で、アダプターは `http.ListenAndServe(":3000", h)` で立てるか、AWS Lambda のハンドラに包むか、を選ぶ部分。ハンドラは同じで、外側だけが違う。

## 素の TS ならこう

`apps/vanilla` の `vite build` の出力は `dist/` の **静的ファイルだけ**（44 KB。`index.html`・JS 1 つ・CSS 1 つ・favicon）。サーバーで動くコードがないので、アダプターも要らない。S3・Cloudflare の静的アセット・GitHub Pages・nginx、どこに置いても同じに動く。本番の確認は `vite preview`（E2E もこれで立てる）。

その代わりに困ること:

- **API の URL がビルドのときに決まる。** `import.meta.env.VITE_API_URL` は Vite がビルドのときに JS に埋め込む（[main.ts](../apps/vanilla/src/main.ts)、`turbo.json` の `build` の `env`）。本番・ステージングで API が違えば、ビルドを 2 つ作ることになる。ほかの 7 つは API の URL をサーバーで、**起動のとき・リクエストのとき**に環境変数から読む（`process.env.API_URL`・Nuxt の `runtimeConfig`・SvelteKit の `src/env.ts`）ので、1 つのビルドを環境変数だけ変えて使い回せる
- **どの URL でも `index.html` を返す設定が要る**（SPA のフォールバック）。`/projects/1` を直接開くと、静的ファイルのサーバーは `projects/1` というファイルを探して 404 を返す。ホスティングごとに書き方が違う（nginx の `try_files`、Cloudflare の `not_found_handling`、Vercel の rewrites など）
- サーバーで HTML を作らないので、SSR・ストリーミング・サーバーでの認可（10 章）はできない

## 8 つのビルドの出力

`pnpm build` の後の出力。大きさは `du -sh`（Next.js は `.next/cache` を除く）。「出力だけで動くか」は上の「調べ方」のコピーの実験。

| アプリ | 出力 | 大きさ | 本番の起動（E2E の [apps.ts](../e2e/apps.ts)） | 出力だけで動くか | 何で包まれているか |
| --- | --- | --- | --- | --- | --- |
| vanilla | `dist/` | 44 KB | `vite preview` | 静的ファイルなので、どこでも | なし（静的） |
| Next.js | `.next/`（`server/` 11 MB・`static/` 0.9 MB） | 12 MB | `next start` | **動かない**（`next` と `react` の `node_modules` が要る）。`output: 'standalone'` にすると動く（下） | Next.js 自身のサーバー |
| TanStack Start | `dist/client/`・`dist/server/server.js` | 0.9 MB | `vite preview` | **動かない**（`react` などを `import` する）。サーバーは `{ fetch }` を `export` するだけで、ポートを開くコードがない | なし（ホスティングのプラグインで包む。下） |
| React Router | `build/client/`・`build/server/index.js` | 0.5 MB | `react-router-serve ./build/server/index.js` | **動かない**（`react-router`・`@react-router/node` などを `import` する） | `@react-router/serve`（Express） |
| Nuxt | `.output/`（`server/`・`public/`） | 2.7 MB | `node .output/server/index.mjs` | **動く**（使うパッケージを `.output/server/node_modules` に入れてある） | Nitro 2 の `node-server` プリセット |
| SolidStart | `.output/`（`server/`・`public/`） | 0.9 MB | `node .output/server/index.mjs` | **動く**（全部を 1 つにまとめてある） | Nitro 3 の `node-server` プリセット |
| SvelteKit | `.svelte-kit/output/`（`client/`・`server/`） | 1.9 MB | `vite preview` | **動かない**（`@sveltejs/kit` を `import` する）。そもそもこれはアダプターに渡す前の中間の出力 | なし（`adapter-auto` が環境を見つけられなかった。下） |
| Angular | `dist/angular/`（`browser/`・`server/`） | 2.4 MB | `node dist/angular/server/server.mjs` | **動く**（Express まで含めて esbuild が 1 つにまとめる。`import` するのは Node の組み込みだけ） | 自分の [server.ts](../apps/angular/src/server.ts)（Express） |

- 出力だけで動いた 3 つ（Nuxt・SolidStart・Angular）は、Docker のイメージに `node_modules` を入れずに出力だけをコピーすればよい。動かない 4 つのうち、Next.js と React Router は出力と一緒に `package.json` の `dependencies` を入れれば（`pnpm install --prod`）`next start`・`react-router-serve` で立つ（Next.js は `standalone` でもよい）。TanStack Start と SvelteKit は、本番で立てる入口がそもそもない（`vite preview` の `vite` は `devDependencies`）ので、TanStack Start は Nitro などのプラグインを足し、SvelteKit は `adapter-node` などに替える（下の各節）
- **「本番のモードで Node で立てる」の中身が 3 種類ある。** ① 出力自身が Node のサーバー（Nuxt・SolidStart・Angular、Next.js の `standalone`）、② フレームワークの CLI が出力を読んで立てる（`next start`・`react-router-serve`）、③ Vite の確認用のサーバーが出力を読んで立てる（`vite preview`。TanStack Start・SvelteKit・vanilla）。③ は**本番の運用のためのものではない**（下の TanStack Start・SvelteKit の節）。E2E では「アプリの挙動を本番のビルドで確かめる」のが目的なので、③ のままでよいとした（[11 章](11-testing.md#api-とアプリの起動-webserver)）
- **SvelteKit の出力がターボのキャッシュから戻らなかった。** `turbo.json` の `build` の `outputs` に `.svelte-kit/output/**` がなく、ビルドのたびに `WARNING no output files found for task svelte-app#build` が出ていた。キャッシュに当たると（入力が変わっていないと）SvelteKit のビルドは流れず、出力も戻らないので、`.svelte-kit/output` を消した後の `pnpm build` → `pnpm e2e` で SvelteKit だけが立たなくなる。この PR で `outputs` に足した（消してから `pnpm build` して、キャッシュから戻ることを確かめた）

## 各フレームワークではこう

### Next.js: `next start`・`standalone`・Adapter API。Vercel と OpenNext

**Next.js を動かすのに要るのは Node のサーバー 1 つ。** 同梱の docs（`app/guides/deploying-to-platforms.md`）の言い方では、`next start` のプロセス 1 つで Server Components・ISR・PPR・Cache Components・Server Actions・Proxy・`after()` の全部が正しく動く。CDN・エッジ・共有のキャッシュは**速さと、複数のインスタンスの間の一貫性**のためのもので、正しく動くことには要らない（docs は「機能の忠実さ」と「性能の忠実さ」を分けて書いている）。

`next start` は `.next/` と `node_modules` を読む。Docker に入れるときに `node_modules` を全部入れないで済むのが `output: 'standalone'`（`api-reference/config/next-config-js/output.md`）。ビルドのときに各ページが読むファイルを `@vercel/nft` で追いかけ、要るものだけを `.next/standalone/` にコピーする。

一時的に `output: 'standalone'` にしてビルドした結果:

```
.next/standalone/              38 MB（うち node_modules 36 MB）
  apps/next/server.js          ← node apps/next/server.js で立つ最小のサーバー
  apps/next/.next/             ← サーバーのコード
  node_modules/.pnpm/          ← next・react・react-dom・styled-jsx・sharp など、追いかけて見つかったものだけ
```

- **モノレポのルートからの形になった。** ワークスペースのルートを見つけて、そこを起点に追いかけた（docs の `outputFileTracingRoot` は設定しなくてよかった）。そのため `server.js` は `apps/next/` の下にできる
- `public/` と `.next/static/` はコピーされない（CDN に置く前提）。docs の通り `cp -r .next/static .next/standalone/apps/next/.next/` してから、`standalone` をリポジトリの外にコピーして `node apps/next/server.js` で立てると、一覧が HTML に入った 200 が返った
- `sharp`（画像の最適化）の **macOS 用のバイナリ**（`@img/sharp-darwin-arm64`）が入っていた。`standalone` は「ビルドした OS の」`node_modules` をコピーするので、Linux で動かすなら Linux（Docker の中）でビルドする

**この PR では `standalone` にしない。** `next start` のまま E2E が通っていて、`standalone` は Docker に入れるときに意味が出る設定なので、デプロイしないこのリポジトリでは使わない（`next start` は `standalone` の出力を使わない）。

#### Adapter API

Next.js 16.2 で **Deployment Adapter API**（`next.config` の `adapterPath`、または環境変数 `NEXT_ADAPTER_PATH`）が安定版になった（`api-reference/config/next-config-js/adapterPath.md`）。アダプターは `onBuildComplete` で、ビルドが終わった後の出力の一覧（ページ・経路・先に描いた HTML・静的ファイル）を受け取り、ホスティングの形に並べ直す。

中身を見るため、受け取ったものを JSON に書き出すだけのアダプターを `NEXT_ADAPTER_PATH` で渡してビルドした（設定ファイルは変えていない。アダプターはリポジトリの外）。

| 受け取ったもの | 数 | 中身 |
| --- | --- | --- |
| `appPages` | 18 | 9 つのページ（`_not-found`・`_global-error` を含む）それぞれの HTML 用と `.rsc`（RSC Payload）用。どれも `runtime: 'nodejs'`、それぞれ 200 前後の追いかけたファイル（`assets`） |
| `prerenders` | 40 | ビルドのときに先に描いたもの。`/projects/[projectId]` なども入っていて、`fallback` に `postponedState` がある（PPR の静的な殻と、リクエストのときに続きを描くための状態。10 章） |
| `staticFiles` | 36 | `_next/static/…`・`favicon.ico`・`/404`・`/500` |
| `middleware` | 1 | [proxy.ts](../apps/next/proxy.ts)（`runtime: 'nodejs'`） |
| `routing` | — | リライト・動的ルート・RSC のヘッダー（`rsc`・`next-router-state-tree` など）の規則 |

docs（`app/getting-started/deploying.md`）によると、**Vercel のアダプターもこの公開の API で書かれている**（[nextjs/adapter-vercel](https://github.com/nextjs/adapter-vercel)）。Next.js の組織の下にあり、互換性のテストを流している「verified adapters」は Vercel と Bun。Cloudflare と Netlify はこの API でアダプターを作っている途中で、それまでは各社の独自の統合を案内している。

#### Vercel と Next.js の関係

- Next.js は Vercel が作っているフレームワークで、Vercel は Next.js を設定なしで出せるホスティング。Vercel では、SSR は Vercel Functions（使われないときは 0 まで縮む）、ISR の結果は永続のストレージ、PPR の静的な殻は CDN から返り、続きは関数からストリーミングされる。画像の最適化も付く（[Vercel の Next.js のページ](https://vercel.com/docs/frameworks/full-stack/nextjs)）
- 長い間、「Vercel では全部動くが、ほかでは `next start` か、出力を解析して作り直すしかない」状態だった。Next.js のビルドの出力（`.next/`）の形は公開の仕様ではなかったので、ほかのホスティングは出力を読み解いて自分の形に変換していた。その代表が **OpenNext**（[opennext.js.org](https://opennext.js.org/)）。SST のコミュニティが AWS Lambda 向けに始め、いまは AWS（SST）・Cloudflare（Cloudflare のチーム）・Netlify（Netlify のチーム）のアダプターがある
- **OpenNext の Cloudflare 版**（`@opennextjs/cloudflare`）は、Next.js のビルドの出力を Workers で動く形（`.open-next/worker.js`）に変換し、`wrangler` で立てる・出す。Next.js の **Node.js のランタイム**を `nodejs_compat` の上で動かす（Edge Runtime は対応していない）。Next.js 16 の全部の版と 15 の最新に対応。Worker の大きさの上限（無料 3 MiB・有料 10 MiB、圧縮後）、画像の最適化には Cloudflare Images が要る、などの制約がある（[OpenNext の Cloudflare のページ](https://opennext.js.org/cloudflare)）
- Cloudflare 自身のドキュメント（[Next.js のガイド](https://developers.cloudflare.com/workers/frameworks/framework-guides/nextjs)）は、いまは **vinext**（Next.js の API を Vite の上に作り直したもの、ベータ）を既定に勧め、OpenNext を「すぐ移れないアプリのための道」としている
- Adapter API ができたことで、この関係が「Vercel だけが内側を知っている」から「Vercel も公開の API の利用者の 1 つ」に変わりつつある。ただし Next.js のレンダリングのモデル（コンポーネントの単位で静的と動的を分ける PPR）は、ホスティングに求めるもの（ストリーミング、共有のキャッシュ、エッジでのつなぎ合わせ）が多い。docs もこれを「意図したトレードオフ」と書いている

### Nitro: Nuxt・SolidStart（と TanStack Start）のプリセット

Nuxt と SolidStart のサーバーは **Nitro**。Nuxt 4 は Nitro 2（nitropack）を内蔵し、SolidStart 2 は Nitro 3 を Vite のプラグイン（[vite.config.ts](../apps/solid/vite.config.ts) の `nitro()`）として使う。Nitro は h3 で書いたサーバーを、**プリセット**を変えるだけで 20 以上のホスティングの形に出す。

- **選び方**: 環境変数 `NITRO_PRESET`（Nitro 2 は `SERVER_PRESET` も）、`nuxt.config.ts` の `nitro.preset`、Nitro 3 は Nitro の設定の `preset`（[Nuxt の Deployment](https://nuxt.com/docs/4.x/getting-started/deployment)、[Nitro 2 の Deploy](https://v2.nitro.build/deploy)、[Nitro 3 の Deploy](https://nitro.build/deploy)）
- **既定は `node-server`**。ローカルでのビルドはこれになる。Vercel・Cloudflare・Netlify などの上でビルドすると、その環境を見つけて自動で選ぶ（zero-config）。Turborepo の strict の環境変数のモードだと、見分けに使う環境変数が渡らず、見つけられないことがあると docs に書いてある
- **node-server の出力は、`.output/` だけで動く**（上のコピーの実験）。`PORT`・`HOST`（または `NITRO_PORT`・`NITRO_HOST`）で待ち受けを変える

パッケージを足さずに、`NITRO_PRESET` だけを変えて 2 つのアプリをビルドした（出力を見て消した）。

| プリセット | Nuxt（Nitro 2） | SolidStart（Nitro 3） |
| --- | --- | --- |
| `node-server`（既定） | `.output/server/index.mjs`（Node のサーバー）・`.output/public/` | 同じ形 |
| `cloudflare_module` | `.output/server/index.mjs` が `export default { fetch, scheduled, queue, … }` の Worker。`.output/public/_headers`（キャッシュのヘッダー）。**`[cloudflare] Node.js compatibility is not enabled.` の警告**（`nitro.cloudflare.nodeCompat: true` で有効にする） | 同じ形に加えて `.output/server/wrangler.json` を作る（`compatibility_flags: ["nodejs_compat"]`、`assets` は `../public`、`main: index.mjs`）。Nitro 3 は `nodejs_compat` を自分で付ける |
| `vercel` | `.vercel/output/`（Build Output API）。`config.json`（経路・キャッシュのヘッダー）、`static/`、`functions/*.func`（`runtime: nodejs24.x`、`supportsResponseStreaming: true`）。ルートごとの `.func` は全部 `__fallback.func` へのシンボリックリンク（関数は 1 つ） | `.vercel/output/functions/__server.func` が 1 つ |

- Cloudflare のプリセットでは、Nitro が Worker の `fetch(request, env, ctx)` を受けた時に `globalThis.__env__ = env` を入れ、`process.env` と `useRuntimeConfig()` をそこから読ませていた（出力の `nitro.mjs` で確かめた）。そのため **Nuxt の `NUXT_API_URL` は Workers のバインディング（環境変数）でも効く**が、読めるのはリクエストの中だけ（モジュールの一番外側では読めない、と Nitro の docs にある）。このリポジトリのアプリは API の URL をリクエストのたびに関数で読んでいる（`apiUrl()`・`useRuntimeConfig(event)`）ので、この形に合っている
- Nitro は**フレームワークではなく、サーバーの層**。Nuxt・SolidStart のほか、TanStack Start も Nitro を使える（次の節）。「Nitro に乗る」と、デプロイ先の対応を Nitro に任せられる

### TanStack Start: 出力は `fetch` のハンドラだけ。ホスティングはプラグインで足す

TanStack Start の `vite build` は、`dist/client/`（静的ファイル）と `dist/server/server.js` を出す。`server.js` は `export default { fetch }` だけで、**ポートを開くコードも、ホスティング向けの形もない**（上の「本質」の表）。

公式の [Hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) は、デプロイ先ごとに Vite のプラグインを足すやり方を並べている。

| デプロイ先 | やり方（docs） |
| --- | --- |
| Node・Docker・Vercel・Railway など | `nitro` を入れて `vite.config.ts` の `plugins` に `nitro()`（`nitro/vite`）。Node なら `node .output/server/index.mjs` で立てる |
| Cloudflare Workers | `@cloudflare/vite-plugin` と `wrangler`。`cloudflare({ viteEnvironment: { name: 'ssr' } })` |
| Netlify | `@netlify/vite-plugin-tanstack-start` |
| Bun | `nitro({ preset: 'bun' })` か、自分で書いた `server.ts` |

このアプリは create コマンドの既定のままでホスティングのプラグインがなく、E2E は `vite preview` で立てている。docs は Node で動かすなら Nitro を足して `node .output/server/index.mjs` と書いていて、本番の起動に `vite preview` を使う書き方はない。

**一時的に Nitro を足してビルドした。** `nitro` は入れず、`apps/solid` が入れている `nitro` を相対パスで `import` して `plugins` に `nitro()` を足した（コミットしていない）。出力は SolidStart と同じ `.output/`（1.8 MB、`nitro.json` の `preset: node-server`）になり、リポジトリの外にコピーして `node .output/server/index.mjs` で立てると、一覧が HTML に入った 200 が返った。**TanStack Start は、サーバーの層を自分で持たずに Nitro（など）に任せる**作りだとわかる。

### React Router: サーバーのビルドは「説明」。サーバーはアダプターが作る

React Router の `build/server/index.js` が `export` するのは、`routes`・`assets`・`entry`・`ssr`・`prerender` など、**アプリの説明**（`ServerBuild`）。これを `react-router` の `createRequestHandler(build)` に渡すと `Request` → `Response` の関数になる（上の「本質」の表）。

- **`react-router-serve`**（`@react-router/serve`、create コマンドの既定の `start`）は、この関数を Express に載せた「本番で使えるが、最小限の Node のサーバー」（[docs](https://reactrouter.com/api/other-api/serve)）。中を読むと、`compression`（圧縮）・`morgan`（ログ）・`express.static`（`assets/` は `immutable` で 1 年キャッシュ）を付けている。`HOST`・`PORT` で待ち受けを変える
- **アダプター**（[docs](https://reactrouter.com/api/other-api/adapter)）: `@react-router/express`（自分の Express に `createRequestHandler` を載せる）、`@react-router/cloudflare`（Worker の `fetch`）、`@react-router/architect`（AWS）。`@react-router/node` はアダプターではなく、Node の `req`・`res` と `Request`・`Response` をつなぐ道具（`createRequestListener` など）
- **Vercel**: `@vercel/react-router` を入れ、`react-router.config.ts` の `presets: [vercelPreset()]`（[Vercel の docs](https://vercel.com/docs/frameworks/frontend/react-router)）。プリセットはビルドの設定を変える React Router の仕組みで、Nitro のプリセットとは別のもの
- [Deploying](https://reactrouter.com/start/framework/deploying) は、Node + Docker の既定のテンプレート・自分の Express のテンプレート（`node-custom-server`）と、各社が保守するガイド（Vercel・Cloudflare・Netlify など）を並べている

このアプリは既定の `react-router-serve` のままにした。

### SvelteKit: adapter。`adapter-auto` は環境を見て、ないときは何もしない

SvelteKit の `vite build` は、まず `.svelte-kit/output/` に**中間の出力**（`client/`・`server/` の `Server` クラスと `manifest.js`）を作り、最後に**アダプター**にそれを渡して、デプロイ先の形に並べ直させる（[Adapters](https://svelte.dev/docs/kit/adapters)）。

`sv create` が入れる既定は `@sveltejs/adapter-auto`。中身（`node_modules/@sveltejs/adapter-auto/adapters.js`・`index.js`）を読むと:

- ビルドの環境変数を見て、デプロイ先を見分ける: `VERCEL` → `adapter-vercel`、`CF_PAGES` → `adapter-cloudflare`、`NETLIFY` → `adapter-netlify`、`GCP_BUILDPACKS`・`RENDER` → `adapter-node` など
- 見つけたアダプターが入っていなければ、**その場で `pnpm add -D` して入れる**（パッケージマネージャーはロックファイルから見分ける）。入れた後のログでも「`adapter-auto` のままにするより、そのアダプターに置き換えるほうがインストールが速く、設定もできる」と勧める
- どれでもなければ、`Could not detect a supported production environment` と出して**何もしない**。このリポジトリのビルドはこれ（ローカルでも CI でも）。だから SvelteKit の出力は `.svelte-kit/output/` の中間の形のままで、Node で立てるサーバーがない

今回は、アダプターを入れることになるので、`VERCEL=1` などを付けたビルドは試していない。公式ドキュメントで確かめた各アダプターの出力:

| アダプター | 出力と立て方 |
| --- | --- |
| [adapter-node](https://svelte.dev/docs/kit/adapter-node) | `build/`。`node build` で立てる。`devDependencies` はまとめて入れ、`dependencies` は外に残すので、`package.json` と本番の `node_modules`（`npm ci --omit dev`）も要る。`PORT`・`HOST`・`ORIGIN`（`Host` を信じられないとき、フォームの CSRF の確認に使う）・`PROTOCOL_HEADER`・`BODY_SIZE_LIMIT` などの環境変数。`.env` は本番では読まない |
| [adapter-cloudflare](https://svelte.dev/docs/kit/adapter-cloudflare) | Workers（静的アセット付き）。バインディングは `import { env } from 'cloudflare:workers'` か `$app/env/*` |
| [adapter-vercel](https://svelte.dev/docs/kit/adapter-vercel) | Vercel Functions。`runtime`・`regions`・`isr`・`split` などをルートごとに設定できる。デプロイの環境変数は `src/env.ts` で宣言したものだけが `$app/env/private` で読める |

- E2E が使う `vite preview` は、アダプターが自分の preview を持たないときに **Node でアプリを動かすもので、「デプロイしたアプリを完全に再現するものではない」**（[Building your app](https://svelte.dev/docs/kit/building-your-app)）。Node で本番として立てるなら `adapter-node` に替えて `node build`
- このアプリの API の URL は [src/env.ts](../apps/svelte/src/env.ts) の `defineEnvVars`（SvelteKit 3 の `$app/env/private`）。アダプターがそれぞれの環境の環境変数をここにつなぐので、アプリのコードはデプロイ先で変わらない
- **この PR ではアダプターを替えない。** `adapter-node` は新しいパッケージで、デプロイ先を決めていない（`adapter-auto` はデプロイ先が決まっていないときのための既定）。替えるなら `@sveltejs/adapter-node` を入れ、[vite.config.ts](../apps/svelte/vite.config.ts) の `adapter: adapter()` の `import` を替え、E2E の `start` を `node build` にする

### Angular: `outputMode` と `server.ts`、`allowedHosts`

Angular の `ng build`（`@angular/build:application`）は、[angular.json](../apps/angular/angular.json) の `outputMode` で出力を選ぶ（[Server-side rendering](https://angular.dev/guide/ssr)、[Deployment](https://angular.dev/tools/cli/deployment)）。

- `"outputMode": "server"`（このアプリ、`ng new --ssr` の既定）: `dist/angular/browser/`（静的ファイル）と `dist/angular/server/`（`server.mjs` がサーバー）。`node dist/angular/server/server.mjs` で立てる
- `"outputMode": "static"`: ビルドのときに全ルートを描いた HTML だけ（サーバーなし）。SPA のフォールバックは `index.html` ではなく `index.csr.html`
- ルートごとの描き方は [app.routes.server.ts](../apps/angular/src/app/app.routes.server.ts) の `RenderMode`（`Server`・`Prerender`・`Client`）。このアプリは全部 `RenderMode.Server` なので、`prerendered-routes.json` は空だった

ほかの 6 つと違い、**HTTP のサーバーのコード（[server.ts](../apps/angular/src/server.ts)）がアプリの中にある**（04 章）。`ng new` が作った Express のサーバーで、`AngularNodeAppEngine` で描く。Node 以外で動かすときは、Web 標準の `Request`・`Response` で動く `AngularAppEngine` と `createRequestHandler`（`@angular/ssr`）を使い、`server.ts` をそのデプロイ先の形に書き換える。`ng deploy` のビルダーで Firebase・Vercel・Netlify などに出す道もある。出力は Express まで esbuild が 1 つにまとめているので、`dist/angular/` だけで動いた（上の表）。

#### `allowedHosts`（#5 からの申し送り）

`@angular/ssr` は、SSRF（サーバーに内部の URL を取りに行かせる攻撃）を防ぐため、`Host` と `X-Forwarded-Host` などのヘッダーを**許したホストの一覧**と照らし、合わなければ `400 Bad Request` を返す（[Security の SSRF の節](https://angular.dev/best-practices/security)）。

- `ng new` が作った [angular.json](../apps/angular/angular.json) は `"security": { "allowedHosts": [] }`（空）。そのため #5 では、`serve:ssr`（`node dist/angular/server/server.mjs`）が `localhost` も拒んでいた
- 確かめた（リポジトリの外にコピーした出力で）: 何も付けずに立てると、`localhost:3007`・`127.0.0.1:3007`・ほかのホストのどれも 400。ログに `Header "host" with value "localhost:3007" is not allowed.`
- 許し方は 3 つ: `angular.json` の `security.allowedHosts`（ビルドに入る）、`new AngularNodeAppEngine({ allowedHosts })`、Node なら環境変数 `NG_ALLOWED_HOSTS`（カンマ区切り。`*.example.com`・`localhost:*` のようにも書ける）。`*` は勧められていない。前にプロキシがあって `X-Forwarded-*` を信じるときは、別に `trustProxyHeaders`（`NG_TRUST_PROXY_HEADERS`）
- **#16 の扱い**: `angular.json` は変えず、E2E の [apps.ts](../e2e/apps.ts) で Angular を立てるときだけ `NG_ALLOWED_HOSTS=localhost` を渡した。この PR もそのままにした。許すホストは**デプロイ先が決まってから、その環境の変数で**渡すものなので、ビルドに `localhost` を焼き込まない

## Cloudflare や Node のサーバーで動かすときに何が変わるか

| | Node のサーバー（VM・コンテナ・`next start` など） | Cloudflare Workers | Vercel |
| --- | --- | --- | --- |
| 動く場所 | 1 つの長生きのプロセス | 世界中の拠点の V8 の isolate。リクエストごとに起きる | リクエストごとの関数（Node のランタイム）+ CDN |
| サーバーの入口 | `http.createServer`（各フレームワークの Node のサーバー） | `export default { fetch(request, env, ctx) }` | Build Output API の `functions/*.func` |
| Node の API | 全部 | `nodejs_compat` の互換の範囲。ファイルシステムはない | 全部（関数の中で） |
| 環境変数 | `process.env`（起動のときに決まる） | `env`（バインディング）がリクエストごとに渡る。`process.env` は `nodejs_compat` の上で使える | `process.env` |
| 静的ファイル | 同じプロセスが返す（`express.static`・Nitro）か、前に CDN | Workers の静的アセット（`assets` のバインディング） | CDN（`.vercel/output/static/`） |
| 大きさの上限 | ない | Worker の大きさに上限（OpenNext の docs: 無料 3 MiB・有料 10 MiB） | 関数ごとの上限がある（数字は確かめていない） |
| メモリのキャッシュ | プロセスが生きている間は効く | リクエストをまたいで当てにできない（KV などに置く） | 同左 |
| このリポジトリで要るもの | なし（E2E の形） | Nitro のプリセット（Nuxt・SolidStart、TanStack は Nitro か Cloudflare のプラグイン）、`adapter-cloudflare`、`@react-router/cloudflare`、OpenNext（Next.js）、Angular は `AngularAppEngine` で `server.ts` を書き換え | Nitro のプリセット、`adapter-vercel`、`vercelPreset()`、Next.js はそのまま |

- **API の URL の読み方は、すでにエッジ向けの形**。7 つのアプリは API の URL をモジュールの一番外側の定数ではなく、リクエストのたびに関数（`apiUrl()`・`useRuntimeConfig(event)`・`src/env.ts`）で読む。Workers の `env` はリクエストと一緒に渡されるので、この形でないと読めない
- **`packages/api` はそのままでは Workers に載らない。** Hono 自体は Workers で動くが、DB が `@libsql/client` で**ローカルの SQLite のファイル**（`file:local.db`）を開くので、ファイルシステムのない Workers では動かない。Turso（libSQL のサーバー）や Cloudflare D1 に替えることになる
- **ログインの Cookie**: 開発はアプリと API が同じ `localhost`（同じ Site）なので `SameSite=Lax` で済んでいる。デプロイしてドメインが分かれたときの選択肢は [02 章の「本番での選択肢」](02-auth-and-cookies.md#本番での選択肢開発では関係ない)。アプリのドメインの `/api/*` を API に転送する（Vercel の rewrites、Workers の中での転送など）と、同じ Origin のままで済む

## 違いと理由

| | vanilla | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| サーバーの層 | なし | Next.js 自身 | 持たない（Nitro などに任せる） | 持たない（アダプター） | Nitro 2 | Nitro 3 | 持たない（アダプター） | 自分の `server.ts`（Express） |
| デプロイ先を変える仕組み | 不要（静的） | Adapter API（`adapterPath`）、`output: 'standalone'`・`'export'` | Vite のプラグイン（`nitro()`・Cloudflare・Netlify） | アダプターのパッケージ・`presets` | `NITRO_PRESET` | `NITRO_PRESET` | `adapter` | `outputMode`・`server.ts` を書き換え |
| 既定のビルドで Node のサーバーになるか | — | `next start` で | ならない（`vite preview`） | `react-router-serve` で | なる（`.output`） | なる（`.output`） | ならない（`adapter-auto`） | なる（`server.mjs`） |
| 出力だけで動くか | ○ | ×（`standalone` なら ○） | × | × | ○ | ○ | × | ○ |
| Vercel | 静的 | そのまま（Vercel が作っている） | Nitro | `vercelPreset()` | 自動（Nitro） | 自動（Nitro） | `adapter-vercel`（`adapter-auto` が自動で入れる） | `ng deploy` など |
| Cloudflare Workers | 静的アセット | OpenNext（変換）・vinext | Cloudflare のプラグイン・Nitro | `@react-router/cloudflare` | `cloudflare_module` | `cloudflare_module` | `adapter-cloudflare` | `AngularAppEngine` |

- **「サーバーで動くものを `Request` → `Response` の関数にする」ところまでがフレームワーク、そこから先がアダプター**、という分け方はほぼ共通。違うのは、その「先」をフレームワークがどこまで抱えるか。Nuxt・SolidStart は Nitro に丸ごと任せ、プリセットの名前を変えるだけにした。SvelteKit・React Router はアダプターを別のパッケージにして、本体を小さく保った。TanStack Start は Vite のプラグインの組み合わせに任せた。Angular は HTTP のサーバーのコードをアプリに渡し、利用者が書き換える前提にした
- **Next.js だけが、長くその「先」を公開していなかった。** `next start` で全部動くが、ほかの形にするには `.next/` を読み解くしかなく、OpenNext のような変換の層が生まれた。Next.js の機能（PPR・ISR・`use cache`）がホスティングに多くを求める（ストリーミング、共有のキャッシュ）ことも、変換を難しくしていた。16.2 の Adapter API で、ほかのフレームワークのアダプターに近い形になった
- **ビルドのときに決まるものと、起動のとき・リクエストのときに決まるもの**の線引きがデプロイの形を決める。vanilla は API の URL がビルドに入るので、環境ごとにビルドが要る。Angular の `allowedHosts` も `angular.json` に書くとビルドに入るので、このリポジトリは環境変数で渡している。Next.js の `standalone` も、追いかけた `node_modules` がビルドした OS のものになる
- **Go で言うと**: Go は 1 つのバイナリにまとめるのが普通で、「出力だけで動く」が当たり前。JS のフレームワークでこれに近いのは、`node_modules` まで 1 つにまとめる Nitro（Nuxt・SolidStart）と Angular、それに Next.js の `standalone`。ほかは「出力 + `node_modules`」を一緒に運ぶ。また Go の `http.Handler` を Lambda に載せるのに `aws-lambda-go` の包む層が要るのと同じで、JS でも「`fetch` の関数」を各ホスティングの入口に合わせる層（アダプター）が要る

## 動かして確かめる

```sh
pnpm build
pnpm e2e        # 8 つのアプリを本番のビルドで立てて、同じシナリオを流す（11 章）

# 出力だけで動くか（例: Nuxt）。node_modules のない場所にコピーして立てる
mkdir -p /tmp/nuxt-only && cp -R apps/nuxt/.output /tmp/nuxt-only/
PORT=3004 node /tmp/nuxt-only/.output/server/index.mjs

# Angular は許すホストを渡す（渡さないと 400）
NG_ALLOWED_HOSTS=localhost PORT=3007 node apps/angular/dist/angular/server/server.mjs

# Nitro のプリセットを変えてビルドする（出力を見たら pnpm build し直す）
NITRO_PRESET=cloudflare_module pnpm --filter nuxt-app build   # .output/server/index.mjs が Worker になる
NITRO_PRESET=vercel pnpm --filter solid-app build             # .vercel/output/ ができる
```

- `NITRO_PRESET=vercel` のビルドは `apps/nuxt/.vercel/`・`apps/solid/.vercel/` を作る。SolidStart の `.vercel` は `.gitignore` に入っているが、Nuxt の `.vercel` は Nuxt の `.gitignore` にもルートの `.gitignore` にもないので、`git status` に出る。見終わったら消す
- `VERCEL=1` や `CF_PAGES=1` を付けて SvelteKit をビルドすると、`adapter-auto` がアダプターを `pnpm add` で入れる。試すときは別のブランチで

## 読むファイル

- [turbo.json](../turbo.json) — `build` の `outputs`（`.svelte-kit/output/**` をこの章で足した）
- [e2e/apps.ts](../e2e/apps.ts) — 8 つのアプリの本番の起動のコマンドと `NG_ALLOWED_HOSTS`
- [apps/next/next.config.ts](../apps/next/next.config.ts) — `output` は既定のまま（`standalone` にしていない）
- [apps/solid/vite.config.ts](../apps/solid/vite.config.ts) — `nitro()`
- [apps/nuxt/nuxt.config.ts](../apps/nuxt/nuxt.config.ts) — `runtimeConfig.apiUrl`（`NUXT_API_URL`）
- [apps/tanstack/vite.config.ts](../apps/tanstack/vite.config.ts) — ホスティングのプラグインはない
- [apps/react-router/react-router.config.ts](../apps/react-router/react-router.config.ts) — `presets` はない
- [apps/svelte/vite.config.ts](../apps/svelte/vite.config.ts) — `adapter-auto`
- [apps/angular/angular.json](../apps/angular/angular.json) — `outputMode`・`security.allowedHosts`
- [apps/angular/src/server.ts](../apps/angular/src/server.ts) — Express と `AngularNodeAppEngine`
- [apps/vanilla/src/main.ts](../apps/vanilla/src/main.ts) — `import.meta.env.VITE_API_URL`（ビルドのときに決まる）
