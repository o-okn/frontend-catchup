# 13. ビルドとパフォーマンス: ビルドツールとバンドルサイズ

8 つのアプリの**ビルドの時間**と、**最初のページでブラウザに送られる JS の量**を測り、Lighthouse で同じページを測る。数字の差を、ビルドツールの違い（Vite と Rolldown、Next.js の Turbopack、Angular の esbuild）と、[09 章](09-reactivity.md)（リアクティビティ）・[10 章](10-rendering.md)（レンダリング）の内容に結び付けて説明する。

## やりたいこと

1. 8 つのアプリのビルドの時間を、同じ条件で測る（turbo のキャッシュを外す）
2. 同じ 2 つのページ（ログインの画面と、ログインした後のタスク一覧）を最初に開いたとき、ブラウザが読む JS の量を測る
3. Lighthouse で同じページを測る
4. それぞれのビルドツールが何をしているか（何の言語で書かれ、何を肩代わりしているか）を書く
5. 数字の差が何から来ているかを説明する

### 測り方

どれもスクリプトにして `e2e/perf/` に置いた（`@playwright/test` と `lighthouse` が e2e のパッケージの依存なので、同じ場所にした）。結果は表で出し、`e2e/perf-results/` に JSON でも書く（`.gitignore` 済み）。

| 測るもの | スクリプト | 中身 |
| --- | --- | --- |
| ビルドの時間 | [e2e/perf/measure-build.mjs](../e2e/perf/measure-build.mjs)（`pnpm perf:build`） | アプリごとに `turbo run build --filter=<アプリ> --force --only`（turbo のキャッシュを使わず、`packages/api` のビルドは含めない）。「冷えた状態」はビルドの出力とフレームワークのキャッシュ（`.next`・`.angular/cache`・`node_modules/.vite` など。スクリプトの `COLD_PATHS`）を消してから、「温まった状態」はそのまま続けてもう一度。3 回の中央値。最後に 8 つ全部を turbo で並べてビルドした時間と、turbo のキャッシュに当たったときの時間も測る |
| JS の量 | [e2e/perf/js-size.spec.ts](../e2e/perf/js-size.spec.ts)（`pnpm perf js-size`） | Playwright で各ページを開き、`resourceType() === 'script'` の応答を全部数える。展開後の大きさ・同じ条件で gzip した大きさ（Node の `zlib`）・実際に受け取った大きさ。`load` のイベントまでと `networkidle` まで |
| Lighthouse | [e2e/perf/lighthouse.spec.ts](../e2e/perf/lighthouse.spec.ts)（`pnpm perf lighthouse`） | Lighthouse 13.8.0 の Node の API。Playwright の Chromium（#16 で入れたもの）をリモートデバッグのポートを開けて立て、その `port` を Lighthouse に渡す。ログインは、ブラウザに localhost の Cookie を入れておく。3 回のうちスコアが中央値の回 |

- **API とアプリの立て方は E2E と同じ**（[11 章](11-testing.md)）。[e2e/perf.config.ts](../e2e/perf.config.ts) は `playwright.config.ts` の `webServer` をそのまま使い、本番のビルドを立てる。測定どうしが CPU を取り合わないよう、テストは 1 つずつ順に流す
- **測ったマシン**: Apple M3（8 コア）、Node 24.17.0。**数字はこのマシンで測ったもの**で、別のマシンでは変わる。見るのは 8 つの間の差と比
- **版**: Vite 8.4.2（Rolldown 1.4.0）、Next.js 16.5.1、TanStack Start 1.170.1、React Router 8.5.4、Nuxt 4.7.1（Nitro 2 = nitropack 2.14.0）、SolidStart 2.2.5（Nitro 3 = `nitro` 3.0.260610-beta）、SvelteKit 3.5.2、Angular 22.3（`@angular/build` 22.3.1）。2026-12-14 に測った
- Lighthouse の Node での使い方は、Lighthouse のドキュメント（[docs/readme.md の Using programmatically](https://github.com/GoogleChrome/lighthouse/blob/main/docs/readme.md#using-programmatically)・[authenticated-pages.md](https://github.com/GoogleChrome/lighthouse/blob/main/docs/authenticated-pages.md)）で確かめた。Node の API は Chrome を立てず、渡した `port` の Chrome につなぐ。ドキュメントの例は `chrome-launcher` で立てているが、ここでは依存を足さず Playwright で立てた（Playwright のことはドキュメントに書かれていない）。ログインした画面は、Playwright の `launchPersistentContext` で立てたブラウザの既定のコンテキスト（Lighthouse がタブを開く場所）に、API にログインして得た Cookie を `addCookies` で入れておく。Lighthouse が測る前に消すのはブラウザのキャッシュと `clearStorageTypes`（既定は `file_systems`・`shader_cache`・`service_workers`・`cache_storage`。インストール済みの `core/config/constants.js`）で、Cookie は消さない。ドキュメントの「Option 3」の `extraHeaders` で Cookie を渡す方法は、ページが出す**すべてのリクエスト**に付く（外部のオリジンにも）ので使わなかった

## 素の TS ならこう

`apps/vanilla` のビルドは `tsc && vite build`。`tsc` は型を確かめるだけ（`noEmit`）で、JS を作るのは Vite。出力は JS 1 つ（展開後 20.8 KB、gzip 7.9 KB）と CSS 1 つ。

- ビルドは **0.4 秒前後**で、8 つの中で一番速い。モジュールが 27 個しかない
- `tsc` は TypeScript 7（`typescript@7.0.2`）。TypeScript 7 はコンパイラを Go で書き直した版で、`node_modules/@typescript/typescript-darwin-arm64` に Go のバイナリが入っている（バイナリの中に `go1.26.4` の文字列がある）。ほかの 7 つは TypeScript 5.9・6.0
- JS が少ないのは、ルーター・状態の管理・ハイドレーションを持たないから。その代わり [01 章](01-what-frameworks-solve.md)で書いたことを全部自分で書いている。そして、HTML が空なので一覧は API を待ってから描く。Lighthouse で実際に回線と CPU を遅くすると、タスク一覧は **LCP が一番遅く、CLS（レイアウトのずれ）が 0.446**になった（下の「Lighthouse」）。JS が少ないことと、画面が早く安定することは別

## ビルドツール

8 つのアプリのビルドで、実際に何が動いているか。ビルドのログ（`pnpm build`）と、各パッケージの依存（`node_modules/.pnpm`）で確かめた。

| アプリ | ビルドのコマンド | JS をまとめるもの（バンドラ） | 書かれた言語 | ほかに動くもの |
| --- | --- | --- | --- | --- |
| vanilla | `tsc && vite build` | Vite 8 → Rolldown | Rust | `tsc`（TypeScript 7、Go）で型の確認 |
| Next.js | `next build` | **Turbopack** | Rust（`@next/swc-darwin-arm64` の `next-swc.darwin-arm64.node`、94 MB） | TypeScript の型の確認、静的なページの書き出し（7 つのワーカー） |
| TanStack Start | `vite build` | Vite 8 → Rolldown | Rust | クライアントとサーバー（ssr）の 2 回 |
| React Router | `react-router build` | Vite 8 → Rolldown | Rust | クライアントとサーバーの 2 回 |
| Nuxt | `nuxt build` | Vite 8 → Rolldown（クライアント・サーバー）、**Rollup**（Nitro 2 のサーバーのまとめ） | Rust / JS | Nitro 2 が `node_modules` から使うものを `.output` に集める |
| SolidStart | `vite build` | Vite 8 → Rolldown（クライアント・サーバー・Nitro の 3 つの environment） | Rust | Nitro 3 は Vite のプラグインとして動く |
| SvelteKit | `vite build` | Vite 8 → Rolldown | Rust | サーバー → クライアントの 2 回。`adapter-auto` は何もしない（12 章） |
| Angular | `ng build` | **esbuild**、その後に **Rolldown** でチャンクを組み直す | Go（esbuild）/ Rust（Rolldown） | Angular のコンパイラ（テンプレートの型の確認を含む）、重要な CSS の埋め込み（Beasties） |

### Vite 8 と Rolldown

[Vite 8 の発表](https://vite.dev/blog/announcing-vite8)（2026 年 3 月）によると、Vite 7 までは 2 つのバンドラを使い分けていた。開発のときの依存の事前バンドルと TS・JSX の変換は esbuild（Go）、本番のビルドは Rollup（JS）。Vite 8 はこれを **Rolldown**（Rust で書かれ、Rollup と同じ API を持つバンドラ）1 つにまとめた。変換と JS の圧縮（minify）は Oxc（Rust）、CSS の圧縮は Lightning CSS（Rust）が既定になった（[ビルドの設定](https://vite.dev/config/build-options)の `build.minify` の既定は `'oxc'`、`build.cssMinify` は `'lightningcss'`）。

- 設定は `build.rolldownOptions`。`build.rollupOptions` は別名として残っていて、非推奨
- 開発のサーバーは今もネイティブの ES モジュール（まとめずにファイルごとに配る）。開発でもまとめる「Full Bundle Mode」は実験的
- 発表は「ビルドが最大 10〜30 倍速い」としている。このリポジトリで Rollup と比べてはいない（Vite 7 を入れていない）

このリポジトリの Vite のアプリ（vanilla・TanStack・React Router・SolidStart・SvelteKit・Nuxt）は、create コマンドが入れた版がどれも Vite 8.4.2 で、何も設定せずに Rolldown でビルドしている。Vite の上にあるメタフレームワークは、バンドラを自分で持たない。**ビルドの速さの大部分は Vite（Rolldown）が決め、メタフレームワークの差は「何回ビルドするか」と「ビルドの前後に何をするか」**になる（下の「ビルドの時間」）。

### Next.js の Turbopack

Next.js 16 から、`next build` の既定のバンドラは **Turbopack**（同梱の docs の `app/api-reference/turbopack.md`。「v16.0.0: Turbopack support for `build` is stable, and Turbopack becomes the default bundler」）。webpack に戻すには `next build --webpack`。

- Rust で書かれた**インクリメンタルな**バンドラ。クライアントとサーバー（RSC・SSR）を **1 つのグラフ**で扱う（docs の「Unified Graph」）。10 章の RSC のように、1 つのコンポーネントの木がサーバーとクライアントにまたがる Next.js では、境目（`'use client'`）を越える参照を 1 か所で解決できる
- 結果を**関数の単位でキャッシュ**し、ディスクに残す。ビルドのキャッシュ（`turbopackFileSystemCacheForBuild`）は既定で有効で、`.next/cache/turbopack` に入る（`config/next-config-js/turbopackFileSystemCache.md`）。docs は「`.next/cache` が次のビルドまで残っているときだけ速くなる」と書いている
- このリポジトリの [turbo.json](../turbo.json) は、`build` の `outputs` から `!.next/cache/**` を外している（#1 から）。turbo のキャッシュに当たると出力は戻るが `.next/cache` は戻らない。turbo が外れたとき（`--force` や入力が変わったとき）に `.next/cache` が残っていれば Turbopack のキャッシュが効く
- `next build` は**型の確認も**する（ログの「Running TypeScript ... Finished TypeScript in 1648ms」）。バンドル（「Compiled successfully in 958ms」）より長い

### Angular の esbuild（と Rolldown）

Angular の `ng build` は `@angular/build:application` のビルダーで、[ドキュメント](https://angular.dev/tools/cli/build)は「esbuild でクライアントのバンドル・Node のサーバー・ビルドのときに描くルートを作る」と書いている。開発のサーバーは Vite だが、[移行のガイド](https://angular.dev/tools/cli/build-system-migration)によると「Vite は開発のサーバーとしてだけ使う」。

- **esbuild は Go で書かれている**（`@esbuild/darwin-arm64` のバイナリに `go1.26.5` の文字列がある）。Go の並行性で、ファイルの解析と変換をコアの数だけ並べる
- インストール済みの `@angular/build` 22.3.1 のソース（`src/builders/application/execute-build.js`・`chunk-optimizer.js`）を読むと、esbuild の後に **Rolldown でチャンクを組み直す**段階がある。遅延読み込みのチャンクが 3 つ以上あると動き（`NG_BUILD_OPTIMIZE_CHUNKS` で変えられる）、「最初に要るモジュールを `main` にまとめ、最初の読み込みがチャンクの連鎖（ウォーターフォール）にならないようにする」とコメントにある。このアプリは遅延のチャンクが 15 あるので動いている。ログの最初のチャンクが `main-JUJ334ZN.js` と 1 つにまとまっているのはこのため（下の JS の表で、Angular の `/login` は JS が 1 ファイル）。この段階は angular.dev の読んだページには書かれていない
- **テンプレートの型の確認**をビルドの中でする（同じソースの `NG_BUILD_TYPE_CHECK`。`0` で外せる）。Next.js と同じく、ビルドの時間に型の確認が入る
- **ディスクのキャッシュ**が `.angular/cache` にある。`@angular/cli` の設定のスキーマ（`cli.cache.environment`: `local`・`ci`・`all`）と `@angular/build` の `normalize-cache.js` によると、既定は `environment: 'local'`（CI ではない環境だけ有効）
- ビルドのログに「Initial total 385.65 kB / Estimated transfer size 103.21 kB」が出る。これは `angular.json` の `budgets`（`type: 'initial'`）が見る数字で、ドキュメントによると既定で 500 kB で警告、1 MB でエラー

## ビルドの時間

`pnpm perf:build` の結果（3 回の中央値）。

| アプリ | 冷えた状態 | 温まった状態 | ログに出るバンドルの時間（冷えた状態） |
| --- | --- | --- | --- |
| vanilla | 0.4 秒 | 0.4 秒 | 24 ms（+ `tsc`） |
| Next.js | **3.3 秒** | **2.1 秒** | Turbopack 958 ms、TypeScript 1648 ms、静的なページ 172 ms |
| TanStack Start | 0.9 秒 | 0.9 秒 | クライアント 208 ms・サーバー 145 ms |
| React Router | 0.6 秒 | 0.6 秒 | クライアント 126 ms・サーバー 47 ms |
| Nuxt | 2.4 秒 | 2.4 秒 | クライアント 414 ms・サーバー 160 ms・Nitro（Rollup）1.05 秒 |
| SolidStart | 2.6 秒 | 2.6 秒 | クライアント 512 ms・サーバー 1.32 秒・Nitro 315 ms |
| SvelteKit | 1.4 秒 | 1.5 秒 | サーバー 140 ms・クライアント 98 ms |
| Angular | 2.9 秒 | 2.6 秒 | 全体 2.98 秒（esbuild・Rolldown・型の確認・Beasties） |
| 8 つ全部（turbo で並べて、冷えた状態） | 6.1 秒 | | |
| 8 つ全部（turbo のキャッシュに当たる） | 0.1 秒 | | |

Apple M3（8 コア）、Node 24.17.0 で測った。1 つずつのビルドの時間は、`pnpm exec turbo` のプロセスを立てる時間（0.3 秒ほど）を含む。「8 つ全部」も `packages/api` を含めない（`--filter=./apps/* --only`）。右の列は、`turbo run build --force --concurrency=1` で 1 度流したときのログ（Vite の「built in」、Next.js の「Compiled successfully in」など）で、3 回の中央値ではない。

- **8 つとも 4 秒以内。** 一番遅い Next.js でも 3.3 秒で、8 つを turbo で並べても 6.1 秒（1 つずつの合計は約 15 秒。turbo がコアの数だけ並べる）。turbo のキャッシュに当たれば 0.1 秒
- **温まって速くなるのは Next.js だけ。** `.next/cache` に Turbopack のキャッシュ（`turbopack/`、31 MB）と TypeScript の `incremental` の情報（`.tsbuildinfo`）が残るため。温まった状態で `next build` を 2 回流すと、ログの「Compiled successfully」は 958 ms → 79〜177 ms、TypeScript は 1648 ms → 約 1030 ms になった。Angular の `.angular/cache`（1.9 MB）は 0.3 秒しか縮めなかった。Vite のアプリはビルドのキャッシュを持たないので、冷えても温まっても同じ
- SolidStart のサーバーのビルド（1.32 秒）がクライアントより長い理由は追っていない

## ブラウザに送られる JS の量

`pnpm perf js-size` の結果。どちらのページも、そのページを最初に開いた（前のページからの遷移ではない）ときの数字。`/projects/1` はログインした佐藤 葵で開いた（[10 章](10-rendering.md)の観察 2 と同じページ）。

| アプリ | ページ | `load` まで（ファイル数・展開後・gzip） | `networkidle` まで（ファイル数・展開後・gzip） | 実際の転送 | サーバーの圧縮 |
| --- | --- | --- | --- | --- | --- |
| vanilla | `/login` | 1・20.8 KB・7.9 KB | 1・20.8 KB・7.9 KB | 7.9 KB | gzip |
| vanilla | `/projects/1` | 1・20.8 KB・7.9 KB | 1・20.8 KB・7.9 KB | 7.9 KB | gzip |
| Next.js | `/login` | 10・459.9 KB・139.0 KB | 10・459.9 KB・139.0 KB | 139.5 KB | gzip |
| Next.js | `/projects/1` | 12・467.9 KB・142.5 KB | 12・467.9 KB・142.5 KB | 143.3 KB | gzip |
| TanStack Start | `/login` | 3・380.1 KB・121.5 KB | 3・380.1 KB・121.5 KB | 121.7 KB | gzip |
| TanStack Start | `/projects/1` | 10・385.5 KB・124.0 KB | 10・385.5 KB・124.0 KB | 124.7 KB | gzip |
| React Router | `/login` | 5・353.4 KB・112.8 KB | 5・353.4 KB・112.8 KB | 114.1 KB | br |
| React Router | `/projects/1` | 9・365.1 KB・118.1 KB | 9・365.1 KB・118.1 KB | 120.0 KB | br |
| Nuxt | `/login` | 4・209.3 KB・77.7 KB | 4・209.3 KB・77.7 KB | 209.3 KB | **なし** |
| Nuxt | `/projects/1` | 10・233.4 KB・88.0 KB | 16・245.9 KB・93.9 KB | 245.9 KB | **なし** |
| SolidStart | `/login` | 12・119.3 KB・42.5 KB | 12・119.3 KB・42.5 KB | 119.3 KB | **なし** |
| SolidStart | `/projects/1` | 18・130.3 KB・47.6 KB | 18・130.3 KB・47.6 KB | 130.3 KB | **なし** |
| SvelteKit | `/login` | 5・3.3 KB・1.6 KB | 16・112.6 KB・44.3 KB | 45.3 KB | gzip |
| SvelteKit | `/projects/1` | 16・119.5 KB・47.1 KB | 18・121.7 KB・48.5 KB | 49.8 KB | gzip |
| Angular | `/login` | 1・367.7 KB・113.3 KB | 1・367.7 KB・113.3 KB | 367.7 KB | **なし** |
| Angular | `/projects/1` | 5・370.9 KB・115.3 KB | 7・385.0 KB・121.4 KB | 385.0 KB | **なし** |

- `/projects/1` の展開後の数字は、10 章の観察 2（別のスクリプトで測った）と同じになった
- **gzip の列で比べる**。「実際の転送」はサーバーが圧縮するかどうかで変わる。`vite preview`（vanilla・TanStack・SvelteKit）と `next start` は gzip、`react-router-serve` は Express の `compression` で brotli。Nitro の `node-server`（Nuxt・SolidStart）と Angular の `server.ts`（Express に圧縮のミドルウェアがない）は**圧縮しない**。本番では手前の CDN・リバースプロキシが圧縮することが多いので、この差はアプリの差ではなく「本番の確認に使ったサーバー」の差（Nitro は `compressPublicAssets` で `.gz`・`.br` を先に作っておける。このリポジトリでは有効にしていない）。小さいファイル（1 KB 前後）はどのサーバーも圧縮しない
- **SvelteKit の `load` までの数字は、測るたびに変わる**（`/login` は 3.3 KB、`/projects/1` は 1 回目 3.3 KB・2 回目 119.5 KB）。SvelteKit の HTML のインラインの `<script>` は `Promise.all([import(start), import(app)])` でアプリを読み込み（`.svelte-kit/output/server` の中の `import(${…client.start…})`）、使うファイルは `<link rel="modulepreload">` で先に読み始める（`@sveltejs/kit` の `runtime/server/page/render.js`）。動的な `import()` も `modulepreload` も `load` のイベントを待たせないので、`load` の前に届くかは競争になる。比べるのは `networkidle` までの列
- **最初のページに入るのは、そのページのルートの分だけ**。どのアプリも `/login` より `/projects/1` の方が少し多い（一覧・絞り込みのルートのチャンク）。ルートごとにコードを分ける（code splitting）のは 8 つとも既定。分け方は違い、Angular は最初のチャンクを `main` 1 つに組み直し（上の Rolldown）、SolidStart・SvelteKit は細かい 12〜18 ファイルに分ける

### 大きいファイルの中身

`/projects/1` の大きい順（展開後・gzip）。中身は、ファイルの中の目印の文字列（`__reactFiber`・`__vue_app__` など）で見分けた。

| アプリ | 一番大きいファイル | 2 番目 | フレームワークのランタイム |
| --- | --- | --- | --- |
| Next.js | 224.2 KB・70.6 KB（react-dom と RSC のクライアント） | 136.1 KB・37.1 KB（Next.js のルーター） | React・react-dom・Next.js のルーター・RSC のクライアント |
| TanStack Start | 378.3 KB・120.5 KB（全部が 1 つ。react-dom・TanStack Router・Query・seroval） | 4.8 KB（ルート） | React・react-dom・TanStack Router・TanStack Query |
| React Router | 217.3 KB・67.3 KB（`entry.client`、react-dom） | 122.7 KB・39.8 KB（React と React Router） | React・react-dom・React Router |
| Nuxt | 201.4 KB・74.2 KB（Vue・Vue Router（`RouterView`）・Nuxt のランタイム（`useNuxtApp`）） | 8.9 KB | Vue（仮想 DOM）・Vue Router |
| SolidStart | 56.9 KB・17.2 KB（`client-*.js`。中身は見分けていない） | 26.8 KB・10.1 KB（`web-*.js`。`solid-js/web` と思われる） | Solid（仮想 DOM なし）・Solid Router |
| SvelteKit | 50.9 KB・19.5 KB | 42.1 KB・15.4 KB | Svelte のランタイム（仮想 DOM なし）・SvelteKit のルーター |
| Angular | 367.7 KB・113.3 KB（`main`。Angular の core・router・forms・platform-browser とアプリ） | 8.8 KB（一覧のルート） | Angular |

TanStack Start の `__root.tsx` は開発用の devtools（`@tanstack/react-devtools`）を描いているが、本番のファイルに `devtools` の文字列はない（本番のビルドで落ちている）。

## Lighthouse

`pnpm perf lighthouse`（`LH_PRESET`・`LH_THROTTLING` で変える）。3 つの条件で測った。

- **mobile・simulate**（Lighthouse の既定）: モバイルの画面で、遅い 4G・CPU 4 倍の遅さを**計算で見積もる**（測るときは遅くしない）
- **mobile・devtools**（`LH_THROTTLING=devtools`）: 同じ条件を、ブラウザを**実際に遅くして**測る
- **desktop・simulate**（`LH_PRESET=desktop`。`lighthouse/core/config/desktop-config.js` を 3 つ目の引数に渡す）

### mobile・simulate（既定）

| アプリ | ページ | スコア | FCP | LCP | TBT | CLS | JS の実行（bootup-time） | 転送の合計 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| vanilla | `/login` | 100 | 752 ms | 1209 ms | 0 ms | 0.000 | 23 ms | 12.3 KB |
| vanilla | `/projects/1` | 100 | 752 ms | 1223 ms | 0 ms | 0.000 | 29 ms | 18.8 KB |
| Next.js | `/login` | 100 | 755 ms | 755 ms | 0 ms | 0.000 | 76 ms | 207.7 KB |
| Next.js | `/projects/1` | 98 | 756 ms | 2453 ms | 0 ms | 0.000 | 111 ms | 225.4 KB |
| TanStack Start | `/login` | 100 | 753 ms | 753 ms | 0 ms | 0.000 | 13 ms | 130.3 KB |
| TanStack Start | `/projects/1` | 100 | 754 ms | 754 ms | 0 ms | 0.000 | 62 ms | 144.8 KB |
| React Router | `/login` | 100 | 1411 ms | 1411 ms | 0 ms | 0.000 | 19 ms | 196.3 KB |
| React Router | `/projects/1` | 100 | 1401 ms | 1401 ms | 0 ms | 0.000 | 67 ms | 206.4 KB |
| Nuxt | `/login` | 100 | 753 ms | 753 ms | 0 ms | 0.000 | 26 ms | 227.9 KB |
| Nuxt | `/projects/1` | 100 | 753 ms | 753 ms | 0 ms | 0.000 | 37 ms | 275.1 KB |
| SolidStart | `/login` | 100 | 755 ms | 755 ms | 0 ms | 0.000 | 29 ms | 136.8 KB |
| SolidStart | `/projects/1` | 100 | 903 ms | 903 ms | 0 ms | 0.000 | 27 ms | 162.3 KB |
| SvelteKit | `/login` | 100 | 754 ms | 754 ms | 0 ms | 0.000 | 12 ms | 55.6 KB |
| SvelteKit | `/projects/1` | 100 | 754 ms | 754 ms | 0 ms | 0.000 | 33 ms | 62.7 KB |
| Angular | `/login` | 100 | 637 ms | 637 ms | 0 ms | 0.000 | 69 ms | 398.4 KB |
| Angular | `/projects/1` | 100 | 760 ms | 760 ms | 0 ms | 0.001 | 101 ms | 429.0 KB |

### mobile・devtools（実際に遅くする）

| アプリ | ページ | スコア | FCP | LCP | TBT | CLS | JS の実行 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| vanilla | `/login` | 99 | 1252 ms | 1817 ms | 0 ms | 0.000 | 8 ms |
| vanilla | `/projects/1` | 77 | 1256 ms | 2406 ms | 0 ms | 0.446 | 19 ms |
| Next.js | `/login` | 100 | 1391 ms | 1391 ms | 0 ms | 0.000 | 7 ms |
| Next.js | `/projects/1` | 100 | 1393 ms | 1393 ms | 0 ms | 0.000 | 74 ms |
| TanStack Start | `/login` | 100 | 1243 ms | 1243 ms | 0 ms | 0.000 | 8 ms |
| TanStack Start | `/projects/1` | 100 | 1279 ms | 1279 ms | 0 ms | 0.000 | 53 ms |
| React Router | `/login` | 100 | 1300 ms | 1300 ms | 0 ms | 0.000 | 7 ms |
| React Router | `/projects/1` | 100 | 1338 ms | 1338 ms | 0 ms | 0.000 | 57 ms |
| Nuxt | `/login` | 100 | 1370 ms | 1370 ms | 0 ms | 0.000 | 18 ms |
| Nuxt | `/projects/1` | 100 | 1417 ms | 1417 ms | 0 ms | 0.000 | 36 ms |
| SolidStart | `/login` | 100 | 1434 ms | 1434 ms | 0 ms | 0.000 | 5 ms |
| SolidStart | `/projects/1` | 100 | 1478 ms | 1478 ms | 0 ms | 0.000 | 6 ms |
| SvelteKit | `/login` | 98 | 1882 ms | 1882 ms | 0 ms | 0.000 | 5 ms |
| SvelteKit | `/projects/1` | 98 | 1892 ms | 1892 ms | 0 ms | 0.000 | 7 ms |
| Angular | `/login` | 100 | 666 ms | 666 ms | 0 ms | 0.002 | 58 ms |
| Angular | `/projects/1` | 100 | 732 ms | 732 ms | 0 ms | 0.001 | 92 ms |

desktop・simulate は、どのアプリもスコア 100・FCP 0.17〜0.42 秒で、差は mobile・simulate と同じ形（React Router の FCP が倍、Next.js の `/projects/1` の LCP が遅い）だったので表は省く（`e2e/perf-results/lighthouse-desktop-simulate.json` に出る）。

### 読み方

- **スコアはほぼ全部 100 で、Lighthouse のスコアでは 8 つの差がほとんど出ない。** ページが小さく（JS は gzip で 145 KB 以下）、API もサーバーも同じマシンにあるため。TBT（メインスレッドが 50 ms を超えて塞がった時間）はどの条件でもほぼ 0 で、JS の実行（`bootup-time`）も CPU 4 倍の遅さで多くて 111 ms。JS の量の差（gzip で 8〜143 KB）は、この大きさでは Lighthouse の数字にほとんど出なかった
- **差が出たのは、JS の量ではなく「何が描画を止めているか」。** Lighthouse の結果の JSON（`e2e/perf-results/lighthouse-*/<アプリ>_<ページ>.json`。Lighthouse Viewer で開ける）の `render-blocking-insight`・`network-requests`・`lcp-breakdown-insight` で原因を見た
  - **React Router の FCP が倍**: `create-react-router` の雛形の [root.tsx](../apps/react-router/app/root.tsx) の `links` が Google Fonts の CSS を読み込んでいて、それが描画を止める（render-blocking。外部のオリジンへの接続が 1 つ増える）。React Router の仕組みの差ではない。devtools（実際に遅くする）では差が小さくなった
  - **Next.js の `/projects/1` の LCP が遅い（simulate）**: LCP の要素はプロジェクトの見出しの `<h1>`。10 章の観察 2 の通り、Next.js の一覧とヘッダーは `<Suspense>` の中身として `<div hidden>` で届き、**JS が「読み込み中…」と入れ替えるまで見えない**。だから LCP が JS の読み込みと実行を待つ。simulate は JS を待つ時間を見積もりで大きく出し、devtools（実測）では 1.4 秒で他と並んだ
  - **Angular の FCP が一番早い**: Angular は重要な CSS（Critical CSS）を HTML の `<style>` に埋め込み、CSS のファイルは `<link rel="stylesheet" media="print" data-beasties-media="all">` で、描画を止めずに読む（Beasties。[ドキュメント](https://angular.dev/tools/cli/build)によると既定で有効）。ほかの 7 つは CSS のファイルが描画を止める。JS は 8 つで一番多いが、FCP は一番早い
  - **SvelteKit の FCP が遅い（devtools）**: 描画を止める CSS（3 KB）のリクエストが終わるのが 1809 ms で、Nuxt（1327 ms）・Next.js（1281 ms）より遅い。同時に 16 の JS を `modulepreload`（上）で読み始めていて、細くした回線を CSS と取り合っている。CSS は小さいが、並んだ JS の後ろになる。simulate では差が出なかった（見積もりはリクエストの帯域の取り合いを実測と同じには再現しない）
  - **vanilla の `/projects/1` の CLS が 0.446**: CSR なので、最初は空のページで、API の応答の後に一覧が差し込まれ、下にあったもの（作成のフォーム）がずれる。LCP も API を待つので一番遅い。SSR の 7 つは一覧が HTML に入っているので、ずれも待ちもない（10 章）
- **simulate と devtools で順番が変わる。** simulate は実測のトレースから「遅い回線・CPU ならこうなる」を計算する。速く、ぶれが少ない（3 回とも同じスコア）が、小さなページでは差を見誤る（Next.js の LCP）。devtools は実際に遅くするので帯域の取り合いが出るが、時間がかかる（16 ページ × 3 回で 8 分、simulate は 3 分）。どちらも 1 つのマシンの 1 つの条件の数字で、実際の利用者の数字（フィールドデータ）ではない

## 違いと理由

### JS の量: ランタイムの大きさは、リアクティビティの方式で決まる

gzip の `networkidle` まで（`/projects/1`）を並べると、

| | gzip | 仮想 DOM | リアクティビティ（09 章） | ハイドレーション（10 章） |
| --- | --- | --- | --- | --- |
| vanilla | 7.9 KB | なし | 手で `!==` | なし（CSR） |
| SvelteKit | 48.5 KB | なし | コンパイラ + シグナル | DOM に結び付ける |
| SolidStart | 47.6 KB | なし | シグナル | DOM に結び付ける |
| Nuxt | 93.9 KB | あり（Vue） | Proxy | 仮想 DOM を作り直して比べる |
| React Router | 118.1 KB | あり（React） | 再レンダリング | 仮想 DOM を作り直して比べる |
| Angular | 121.4 KB | なし（テンプレートをコンポーネントごとに確かめ直す） | signal | DOM に結び付ける（event replay） |
| TanStack Start | 124.0 KB | あり（React） | 再レンダリング | 仮想 DOM を作り直して比べる |
| Next.js | 142.5 KB | あり（React） | 再レンダリング | Client Component だけ（RSC） |

- **Solid・Svelte が小さい理由は 09 章の「4 つの方式」そのもの。** コンパイラが、コンポーネントを「どの DOM のどこを、どのシグナルが変えるか」の命令に変えてしまうので、ブラウザに要るのは小さなシグナルの仕組みと DOM の操作だけ。仮想 DOM の木を作って前回と比べる仕組み（React の reconciler、Vue の patch）を送らない。09 章で「`page` が 0」だった 2 つが、ここでも小さい
- **React の 3 つは、react-dom を含むファイルだけで gzip 約 70 KB**（Next.js の 70.6 KB は RSC のクライアントも含む。React Router の `entry.client` は 67.3 KB）。09 章の「毎回全部を計算し直して比べる」ための reconciler と、ハイドレーション・Suspense・トランジション・RSC のクライアントがここに入っている。同じ React でも、メタフレームワークのルーター・データ取得の分（TanStack Router と Query、Next.js のルーター）で 20〜30 KB の差がある
- **Next.js は RSC なのに一番大きい。** RSC で減るのは「Server Component のコード」で、このアプリの Server Component（一覧・レイアウト）はもともと小さい。一方で RSC を受け取って描くクライアント（RSC Payload の読み手、ルーター、先読み）は固定で送る。10 章の「ハイドレーションの何が重いのか」の 2（全部の部品の JS を読む）を減らす仕組みだが、効くのはアプリのコードが大きくなってから。小さなアプリでは固定の分が勝つ
- **Angular は仮想 DOM がないのに大きい。** Angular はテンプレートをコンパイルし、signal を読んでいるコンポーネントだけを確かめ直す（09 章）ので、仮想 DOM の木は作らない。それでも、DI、ルーター、フォーム、`HttpClient`、ハイドレーション（event replay・転送キャッシュ）がフレームワークの側にあり、使う分は全部 `main` に入る。代わりにアプリ側の部品は小さい（遅延のチャンクが 0.4〜9 KB）。「全部入り」のフレームワークの固定費
- **Nuxt は Vue の仮想 DOM の分**（09 章の Proxy + 仮想 DOM）。同じ仮想 DOM でも React の 3 つより gzip で 25〜50 KB 小さい。ランタイムのどこが違うのかまでは調べていない

### ビルドの時間: 何回、何をビルドするか

- **バンドルそのものは、どれも 1 秒未満。** ログの「built in」は Rolldown で 24 ms（vanilla）〜 0.5 秒（SolidStart のクライアント）、Turbopack は「Compiled successfully in 958ms」、Angular の esbuild + Rolldown は全体で 3 秒弱（型の確認込み）。Rust・Go のバンドラになって、このくらいのアプリではバンドルは律速ではない
- **時間の差は、バンドルの外で決まる。**
  - **型の確認**: Next.js（TypeScript 1.6 秒）と Angular（テンプレートの型まで）は、ビルドの中で型を確かめる。Vite のアプリは型を確かめない（Vite は型を消すだけ。型は `pnpm typecheck` で別に確かめる）。vanilla は `tsc` をビルドの前に流すが、TypeScript 7（Go）で速い
  - **何回ビルドするか**: SSR のアプリはクライアントとサーバーの 2 回（React Router・TanStack・SvelteKit）、SolidStart はさらに Nitro の 3 回目。Nuxt は Vite の 2 回に加えて Nitro 2 が **Rollup**（JS）でサーバーをまとめ直し、1 秒かかる（ログの「Nitro (rollup) built in 1.05s」）。Nitro 3（SolidStart）は Vite の environment として Rolldown でまとめる
  - **ビルドの後の仕事**: Next.js は静的なページの書き出し（PPR の殻、7 つのワーカー）、Nuxt・SolidStart は `node_modules` から使うものを `.output` に集める（12 章の「出力だけで動く」）
  - **プロセスを立てる時間**: Node でフレームワークの CLI・設定ファイルを読み込むだけで数百 ms かかる（Next.js のログの「Running next.config.ts took 864ms」）
- **キャッシュは 3 段ある。** ① turbo のキャッシュ（入力が変わらなければビルドしない。出力を戻すだけ）、② フレームワークのディスクのキャッシュ（`.next/cache` の Turbopack、`.angular/cache`）、③ なし（Vite のビルドは毎回最初から）。CI では ① と ② が残らないことが多く、毎回「冷えた状態」になる

## 動かして確かめる

```sh
pnpm --filter e2e exec playwright install chromium   # 初回だけ（E2E と同じ）
pnpm build

pnpm perf:build                     # ビルドの時間（アプリを指定するなら pnpm perf:build next angular、回数は RUNS=5）
pnpm perf js-size                # JS の量（API と 8 つのアプリを立てて測る。開発のサーバーは止めておく）
pnpm perf lighthouse             # Lighthouse（mobile・simulate、3 回）
LH_THROTTLING=devtools pnpm perf lighthouse   # 実際に遅くする（8 分ほど）
LH_PRESET=desktop pnpm perf lighthouse        # デスクトップ
LH_RUNS=1 pnpm perf lighthouse -g "next /projects"   # 1 つだけ、1 回
```

- `pnpm perf:build` は各アプリの `dist`・`.next`・`.output`・`.angular/cache` などを消してビルドし直す。終わった後はふつうの `pnpm build` の後と同じ状態
- `pnpm perf` は E2E と同じく `packages/api/e2e.db` を作り直し、8787・3000〜3007 を使う（`reuseExistingServer: false`）。Lighthouse はさらに 9333 を使う（`LH_PORT` で変えられる）
- Lighthouse（と js-size）は React Router の Google Fonts を読みに行く（外部への通信はこれだけ。Cookie は localhost のものだけなので付かない）

## 読むファイル

- [e2e/perf/measure-build.mjs](../e2e/perf/measure-build.mjs) — ビルドの時間。`COLD_PATHS` に「冷えた状態」にするために消すもの
- [e2e/perf/js-size.spec.ts](../e2e/perf/js-size.spec.ts) — JS の量
- [e2e/perf/lighthouse.spec.ts](../e2e/perf/lighthouse.spec.ts) — Lighthouse を Playwright の Chromium につなぐ
- [e2e/perf.config.ts](../e2e/perf.config.ts) — E2E の `webServer` を使い回す
- [turbo.json](../turbo.json) — `build` の `outputs`（`.next/cache` を外している）
- [apps/vanilla/package.json](../apps/vanilla/package.json) — `tsc && vite build`（TypeScript 7）
- [apps/next/next.config.ts](../apps/next/next.config.ts) — バンドラの設定はない（Turbopack が既定）
- [apps/angular/angular.json](../apps/angular/angular.json) — `@angular/build:application` と `budgets`
- [apps/nuxt/nuxt.config.ts](../apps/nuxt/nuxt.config.ts) — Nitro 2 の設定（`compressPublicAssets` は使っていない）
- [apps/react-router/app/root.tsx](../apps/react-router/app/root.tsx) — `links` の Google Fonts（雛形のまま）
