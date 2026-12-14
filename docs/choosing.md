# フレームワークの選び方: このリポジトリで作ってみて

同じタスク管理アプリを 7 つのフレームワークで作ってみて分かったことから、選ぶときの目安をまとめる。一般的な評判ではなく、**各章で測ったこと・観察したことだけ**を根拠にし、根拠の章へリンクする。どれが一番よい、という結論は書かない。どれにも、このアプリで引っかかったところがある。

## 前提: この章から言えること・言えないこと

- **アプリは小さい。** 画面は 7 つ（ログイン・プロジェクトの一覧・タスクの一覧・詳細・作成・編集・実験のページ）、API は 1 つ、データはシードの 30 件。大きなアプリで初めて効くもの（RSC で Server Component のコードを送らないことなど）は、ここでは差が出にくい（[13 章](13-build-and-performance.md#js-の量-ランタイムの大きさはリアクティビティの方式で決まる)の Next.js の節）
- **数字は 1 台のマシン（Apple M3）で測ったもの。** 13 章のビルドの時間と Lighthouse は 3 回の中央値、ほかの章の時間の多くは 1 回の計測。 見るのは 7 つの間の差と比で、絶対値ではない。Lighthouse のスコアはほぼ全部 100 で、スコアの差では選べなかった（[13 章](13-build-and-performance.md#読み方)）
- **待ちの回数は、このリポジトリのログインの守り方の結果でもある。** 各公式ガイドの形に沿って「遷移のたびにサーバーでログインを確かめる」ように書いたので、いくつかのフレームワークで「ログインの確かめ → データ」の直列ができた。守り方を変えれば減らせる（[07 章](07-data-fetching.md#確かめた数字)の最後の段落）。フレームワークがそう強いるわけではない
- **エコシステムの大きさ（ライブラリの数、採用のしやすさ、情報の量）は調べていない。** 下の「エコシステムから」は、このリポジトリで実際に触れた範囲（版による書き方の変化、ホスティング、組み合わせたライブラリ）だけを書く

## 観察を並べる

| | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 最初のページの JS（gzip、`/projects/1`）。[13 章](13-build-and-performance.md#ブラウザに送られる-js-の量) | 142.5 KB | 124.0 KB | 118.1 KB | 93.9 KB | 47.6 KB | 48.5 KB | 121.4 KB |
| JS なしで一覧が見えるか。[10 章](10-rendering.md#観察-2-js-を切るとjs-ありだと) | 見えない | 見える | 見える | 見える | 見える | 見える | 見える |
| JS なしで書き込めるか。[08 章](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント) | 作成・編集は送れる（画面は見えない） | できない | 全部できる | できない | 全部できる（コメントのフォームは API が遅いと出ない） | 全部送れる（コメントの一覧は見えない） | できない |
| プロジェクトのリンクを押してから中身が出るまで（API が 1.5 秒）。[06 章](06-routing-and-layout.md#api-を遅く不安定にして見たこと) | 1.6 秒 | 3.1 秒 | 3.1 秒 | 4.6 秒 | 1.7 秒 | 3.1 秒 | 1.6 秒 |
| 最初の HTML が届き始めるまで（API が 1 秒）。[10 章](10-rendering.md#すべての-api-を-1-秒遅らせるapi_delay_ms1000) | 7 ms（殻） | 2041 ms | 2042 ms | 3045 ms | 1025 ms | 2032 ms | 2055 ms |
| ステータスの送信中（ボタンが押せない間、API が 1 秒）。[08 章](08-forms-and-mutations.md#確かめた数字) | 押せる（今の値以外） | 約 3.1 秒 | 約 4.1 秒 | 約 2.1 秒 | 約 2.1 秒 | 約 4.2 秒 | 約 1.0 秒 |
| 書いた後に古い画面を出さないために書くもの。[08 章](08-forms-and-mutations.md#違いと理由) | `revalidatePath` | `clearCache` + `invalidate`（間違えると古い値が 1 秒出た） | なし | 同じ key の画面の間と今の画面で `refreshNuxtData` | なし | なし | なし（読み直さず応答で置き換える） |
| URL のパラメータに型が付くところ。[06 章](06-routing-and-layout.md#違いと理由)・[07 章](07-data-fetching.md#違いと理由) | 文字列（自分で変換） | パラメータも検索パラメータも `<Link>` も | 文字列（loader の戻り値に型） | 文字列 | 文字列 | パラメータとリンク（matcher・`resolve`） | 文字列 |
| サーバー側のコードを差し替えずに単体テストできるか。[11 章](11-testing.md#違いと理由) | `vi.mock` が要る | `vi.mock` が要る | できる | サーバールートは単体でしない | `vi.mock` が要る | できる | —（サーバー側のコードがない。ブラウザ側は DI でブラウザなしに広く確かめられる） |
| ビルドの出力だけで動くか。[12 章](12-deploy-targets.md#違いと理由) | `standalone` にすれば | 動かない（Nitro などを足す） | 動かない | 動く | 動く | 動かない（アダプターを替える） | 動く |
| 部品の CSS がグローバルの CSS に（読む順に関係なく）勝つか。[14 章](14-styling.md#同じ要素にグローバルとコンポーネントが当たったら) | 勝たない（読まれた順） | 勝たない（読まれた順） | 勝たない（読まれた順） | 勝つ | 勝たない（読まれた順） | 勝つ | 勝つ |

ビルドの時間は 8 つとも 4 秒以内（一番遅い Next.js で 3.3 秒）で、選ぶ理由にはならなかった（[13 章](13-build-and-performance.md#ビルドの時間)）。

## 要件から選ぶ

### 最初の表示を軽くしたい・JS を減らしたい

- **JS の量は SolidStart・SvelteKit が React の 3 つ・Angular の 3〜4 割**（gzip で 48 KB 前後と 118〜143 KB）。仮想 DOM の比較の仕組みを送らず、コンパイラが部品を DOM の操作に変えるため（[13 章](13-build-and-performance.md#js-の量-ランタイムの大きさはリアクティビティの方式で決まる)・[09 章](09-reactivity.md#確かめた数字)の `page` が 0 の 2 つ）
- ただし、このくらいの大きさでは **Lighthouse の数字に JS の量はほとんど出なかった**。差を作ったのは、描画を止める CSS やフォント（React Router の雛形の Google Fonts、SvelteKit の CSS と modulepreload の帯域の取り合い）、Next.js の `<Suspense>` の中身が JS を待って見えること、Angular の Critical CSS の埋め込みだった（[13 章](13-build-and-performance.md#読み方)）。JS が一番多い部類の Angular が、実際に遅くした計測では FCP が一番早かった
- 素の TS は JS が一番少ない（7.9 KB）が、実際に遅くすると LCP が一番遅く、CLS が 0.446 だった。JS が少ないことと画面が早く安定することは別（[13 章](13-build-and-performance.md#素の-ts-ならこう)）

### API が遅い・遅い部分がある

- **7 つの中で、API を待たずに HTML を返し始めるのは Next.js だけ**（ビルドのときに作った殻を 7 ms で返す）。一部だけ遅い画面では、Next.js・SolidStart・SvelteKit が遅い部分を待たずに本文を返す（[10 章](10-rendering.md#観察-3-api-が遅いときストリーミング)）
- TanStack Start・React Router・Nuxt・Angular は、最初の HTML を「全部そろえて返す」（Angular は `@defer` の部品をサーバーでは描かず、コメントを待たずに本文を返す）。全部そろえるので、404 やリダイレクトのステータスを HTML の前に決められる。ストリーミングする側でも、SvelteKit は 404 を返せ、SolidStart は待つ部分（`deferStream`）を決めれば 404 を返せる。200 になってしまったのは Next.js の `<Suspense>` の中の 404 だけ（[06 章](06-routing-and-layout.md#違いと理由)・[10 章](10-rendering.md#観察-3-api-が遅いときストリーミング)）
- 遷移の待ちは、**ログインの確かめが遷移のたびにデータの前へ直列に入るか**と、**親子のデータが並ぶか**で決まった。SolidStart（`getUser` もほかの `preload` と並ぶ）、遷移ではレイアウトを描き直さず get-session が動かない Next.js、ガードが枠に入るときに 1 回だけ動く Angular が API 1 回分。TanStack Start・React Router・SvelteKit は確かめが直列に入って 2 回分。Nuxt はミドルウェアの get-session → 親の `await useFetch` → 子の直列で 3 回分（[06 章](06-routing-and-layout.md#api-を遅く不安定にして見たこと)・[06 章の「違いと理由」](06-routing-and-layout.md#違いと理由)）

### JS がなくても動いてほしい（フォームが中心の画面）

- **React Router・SvelteKit・SolidStart** は、フォームの送り先が「URL への POST」なので、JS なしでも作成・編集・ステータス・コメントが送れた。エラーの表示と打った値の保持も、ほぼ JS ありと同じコードで動いた（React Router の fetcher のフォームは、JS なしの失敗が `actionData` に入るので、それも渡す。SolidStart のコメントのフォームは API が遅いと JS なしでは出ない）（[08 章](08-forms-and-mutations.md#違いと理由)の 3 つ目の段落・[08 章の「JS を切ると」](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)）
- Next.js は Server Action をそのまま `<form>` に渡せば JS なしでも送れるが、`loading.tsx` の下の画面は JS なしでは見えない。楽観的更新（`useOptimistic`）を挟むと JS なしでは送れなくなる（[08 章](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)）
- TanStack Start・Nuxt・Angular は JS が前提。これは欠点というより設計の違いで、画面はブラウザが描くものとして作られている

### 書き込みが多い・楽観的更新を多用する

- **「どれを捨てて読み直すか」を書かずに済んだ**のは React Router・SvelteKit・SolidStart（自動で読み直す）と Angular（読み直さず、応答で置き換える）。TanStack Start は自分で書き、`invalidate()` と `clearCache()` を取り違えると直す前のタイトルが 1 秒出た。Nuxt は同じ key の画面の間と、今の画面の書き込みの後に `refreshNuxtData` を書く必要があった（[08 章](08-forms-and-mutations.md#違いと理由)）
- **待ちの回数**は、1 回の送信で React Router・SvelteKit が API 4 回分（action の前と再検証の前にログインの確かめ。内訳は数字からの見立て）、Angular が 1 回分。Angular が短いのは読み直さないからで、ほかの人の書き込みは画面を移るまで見えない（[08 章](08-forms-and-mutations.md#確かめた数字)）
- **二重送信**は、TanStack Start（`isPending` だけでは 3 件作られた）と SvelteKit（`cancel()` を外すと 2 件）で、同期の旗が要った。Nuxt（`ref` の旗）・SolidStart（`submission.pending`）・Angular（`submit()`）は、ボタンを押せなくする・旗を見るだけで止まった（[08 章](08-forms-and-mutations.md#違いと理由)の 4 つ目の段落）

### URL を型として扱いたい

- **TanStack Start** は、パスのパラメータ・検索パラメータ・`<Link>`・`navigate` まで 1 つの型でつながる。綴りやパラメータの間違いを `tsc` が止める（[06 章](06-routing-and-layout.md#パラメータの型-paramsparse-で-url-の時点で数にする)・[07 章](07-data-fetching.md#url-を読む-validatesearch-で型を付ける)）
- **SvelteKit** も matcher で URL の時点で数にし、`resolve()` でリンクを型で確かめる。ほかの 5 つは文字列で受けて自分で変換する（[06 章](06-routing-and-layout.md#違いと理由)）

### デプロイ先が決まっている・決まっていない

- **出力をコピーするだけで動く**のは Nuxt・SolidStart（Nitro）と Angular。Docker に `node_modules` を入れなくてよい。Next.js は `standalone` にすれば同じ形になる（[12 章](12-deploy-targets.md#8-つのビルドの出力)）
- **デプロイ先を変えるのが設定 1 つ**なのは Nitro の 2 つ（`NITRO_PRESET`）。TanStack Start も Nitro を足せば同じ形になった。SvelteKit・React Router はアダプターのパッケージを替える（[12 章](12-deploy-targets.md#違いと理由)）
- **Cloudflare Workers** に載せるなら、Next.js は OpenNext（ビルドの出力を変換する）か vinext（Next.js の API を Vite の上に作り直したもの、ベータ）を使う。ほかはフレームワークの側にアダプター・プリセット・プラグインがある（Angular は `AngularAppEngine` で `server.ts` を書き換える）。どれを選んでも、このリポジトリの `packages/api`（SQLite のファイル）はそのままでは載らない（[12 章](12-deploy-targets.md#cloudflare-や-node-のサーバーで動かすときに何が変わるか)）

## チームから選ぶ

### HTTP とハンドラの感覚で書きたい（Go のバックエンドの人など）

- **React Router と SvelteKit** は、loader・action・`load`・form actions が「`Request` を受けて `Response` か値を返す関数」で、Go の `http.Handler` に一番近い。単体テストもそのまま関数を呼べた（[05 章](05-login.md#違いと理由)・[11 章](11-testing.md#違いと理由)）
- その代わり、遷移のたびにサーバーを通るので、ログインの確かめが毎回直列に入る形になりやすかった（上の「待ちの回数」）

### 決まった形で揃えたい・大きなチーム

- **Angular** は、ルーター・HTTP クライアント・フォーム・SSR・DI・ビルド・テストを全部公式で持つ。選ぶものがなく、書き方が揃う（[04 章](04-other-meta-frameworks.md#angular-の構成の違い)）。DI でブラウザなしにガード・遷移・フォームまで確かめられた（[11 章](11-testing.md#angular)）
- その分、使う機能が全部 `main` に入り、JS は React の 3 つと同じくらい多い（[13 章](13-build-and-performance.md#js-の量-ランタイムの大きさはリアクティビティの方式で決まる)）。JS なしでは書き込めない

### React の経験者が多い

React の 3 つは画面が同じ React で、違うのは外側（ルーティング・データ・サーバーとの境目）。

- **Next.js**: サーバーで描くのが既定。覚える規約（ファイル名、`'use client'`、`'use cache'`、`connection()`）が多い。async な Server Component は Vitest で描けず、11 章では「E2E が一番効く」とした（[03 章](03-react-meta-frameworks.md#違いと理由)・[11 章](11-testing.md#nextjs)）
- **TanStack Start**: ブラウザのルーターが主役で、SPA に一番近い。loader の結果をブラウザのルーターがキャッシュし、書いた後にどれを捨てるかは自分で書く（[07 章](07-data-fetching.md#違いと理由)・[08 章](08-forms-and-mutations.md#作成編集のフォーム-usemutation-と-clearcache)）
- **React Router**: Web 標準のフォームと HTTP に一番近い。キャッシュを持たない（[07 章](07-data-fetching.md#キャッシュ-ない)）
- どれも `memo`・`useMemo`・`useCallback` を揃えないと再レンダリングが減らない（React Compiler は入れていない。[09 章](09-reactivity.md#reactnextjstanstack-startreact-router)）

### React 以外も選べる

- **Nuxt**: フォームの値を `v-model` で持つので、失敗しても入力が残り、二重送信も `ref` の旗で止まった（[08 章](08-forms-and-mutations.md#作成編集のフォーム-v-model-と-fetch)）。一方で、ページの `await useFetch` が親子で直列になり、遷移の待ちが一番長かった（[06 章](06-routing-and-layout.md#違いと理由)）
- **SolidStart**: JSX は React と同じ見た目だが、関数が 1 回しか呼ばれない。props を分割代入すると追跡が切れる（[09 章](09-reactivity.md#solidstartsolid)）
- **SvelteKit**: 状態はただの変数のように書け、どの `load` を動かし直すかも自動（[07 章](07-data-fetching.md#違いと理由)）。`.svelte` のテンプレートは専用の型チェック（`svelte-check`）が要る（[04 章](04-other-meta-frameworks.md#モノレポに乗せるために変えたこと)）

## エコシステムから選ぶ

このリポジトリで実際に触れた範囲だけを書く。

### 版による書き方の変化

どれも、ここ 1〜2 年で書き方が大きく変わっていて、古い記事や生成された答えがそのままでは使えなかった。

| | このリポジトリで当たった変化 |
| --- | --- |
| Next.js | `middleware.ts` → `proxy.ts`（[05 章](05-login.md#nextjs)）、`error.tsx` の `reset` → `retry`（[06 章](06-routing-and-layout.md#エラー-errortsxnot-foundtsxnotfound)）、`fetch` を既定でキャッシュ → 何もしなければキャッシュしない（[07 章](07-data-fetching.md#キャッシュ-タスクの一覧はキャッシュしない)）。create コマンドが「学習データの Next.js と違う」と書いた `AGENTS.md` を置く（[03 章](03-react-meta-frameworks.md#ディレクトリ構成)） |
| TanStack Start | create コマンドが `@tanstack/cli` に変わった（[03 章](03-react-meta-frameworks.md#create-コマンド)） |
| React Router | v8 で middleware が常に有効（v7 の `future` のフラグ）（[06 章](06-routing-and-layout.md#ログインの守り-レイアウトの-middleware6-の-loader-から移した)） |
| Nuxt | `createError` の `statusCode` → `status`（[06 章](06-routing-and-layout.md#エラーと-404-usefetch-は投げない投げるかどうかをページが決める)） |
| SolidStart | SolidStart 2 は Solid 1.x の上で動くが、公式サイトは Solid 2.0 の内容で、Router 1.0 のページが見つからなかった（[04 章](04-other-meta-frameworks.md#create-コマンド)・[08 章](08-forms-and-mutations.md#書いた後-何も書かなくても読み直すとその止め方)） |
| SvelteKit | SvelteKit 3 で `invalidateAll` → `refreshAll`、matcher が `src/params.ts`、環境変数が `src/env.ts`（[06 章](06-routing-and-layout.md#パラメータ-matcher-が数に変えload-の-params-が-number-になる)・[04 章](04-other-meta-frameworks.md#sveltekit-pageserverts-の-load)）。新しい書き方の remote functions はまだ experimental（[08 章](08-forms-and-mutations.md#何で書くか-form-actionsremote-functions-はまだ-experimental)） |
| Angular | zoneless・OnPush が既定、Signal Forms が正式、インクリメンタルハイドレーションが既定（[09 章](09-reactivity.md#angular)・[05 章](05-login.md#ログインログアウト-ブラウザから-api-を直接signal-forms)・[10 章](10-rendering.md#インクリメンタルハイドレーション)） |

変化の向きは揃っていて、どれもシグナル（細かい依存の追跡）に寄ってきている。React だけはコンパイラで再レンダリングを減らす道を選んでいる（[09 章](09-reactivity.md#どのフレームワークもシグナルに寄ってきている)）。

### ホスティングとサーバーの層

- **Next.js と Vercel**: Vercel では設定なしで全部動く。ほかでは `next start` か、OpenNext のような変換の層を挟んできた。16.2 の Adapter API で、Vercel も公開の API の利用者の 1 つになりつつある（[12 章](12-deploy-targets.md#vercel-と-nextjs-の関係)）
- **Nitro**: Nuxt・SolidStart が使い、TanStack Start も足せる。サーバーの層を共有するので、デプロイ先の対応を Nitro に任せられる（[12 章](12-deploy-targets.md#nitro-nuxtsolidstartと-tanstack-startのプリセット)）

### 組み合わせたライブラリ

- TanStack Start は、書き込みの状態を持つために TanStack Query を足した（読むほうはルーターのキャッシュのまま）（[08 章](08-forms-and-mutations.md#tanstack-query-を入れたusemutation-のためだけ)）。ほかの 6 つはライブラリを足さず、フレームワークの仕組み（`useActionState`・`useFetcher`・`useSubmission`・`use:enhance`・Signal Forms など）と自分の状態（`ref`・`$state`・`signal`）で書いた
- 読むのが主で操作が少ないページなら、7 つのどれでもなく Astro の islands が合う、という比較もした（[10 章](10-rendering.md#ここまでの方式と並べる)）

## まとめ: どれにも得意と引っかかりがある

| | このアプリで良かったこと | このアプリで引っかかったこと |
| --- | --- | --- |
| Next.js | API を待たずに殻を返す。検索パラメータを変えたとき、ログインの確かめとデータが同じ描画の中で並ぶ。Server Action を 1 つずつ順に送るので、続けて押しても PATCH の順番が狂わない（[10](10-rendering.md#観察-3-api-が遅いときストリーミング)・[07](07-data-fetching.md#確かめた数字)・[08](08-forms-and-mutations.md#ステータス-useoptimistic)） | JS なしで一覧が見えない。`<Suspense>` の中の 404 が 200。JS が一番多い。async な Server Component を単体テストできない（[10](10-rendering.md#観察-2-js-を切るとjs-ありだと)・[06](06-routing-and-layout.md#http-のステータス)・[13](13-build-and-performance.md#ブラウザに送られる-js-の量)・[11](11-testing.md#nextjs)） |
| TanStack Start | URL・パラメータ・リンクが型でつながる。キャッシュのある画面は、前の結果をまず出して裏で読み直す（[06](06-routing-and-layout.md#パラメータの型-paramsparse-で-url-の時点で数にする)・[07](07-data-fetching.md#キャッシュ-ルーターのキャッシュブラウザのメモリ)） | `beforeLoad` が遷移のたびに直列に入る。キャッシュの捨て方を自分で書く。二重送信に同期の旗が要った。JS なしでは送れない（[06](06-routing-and-layout.md#ローディング-pendingcomponent-と-pendingms)・[08](08-forms-and-mutations.md#作成編集のフォーム-usemutation-と-clearcache)） |
| React Router | JS なしで全部動く。書いた後の読み直しが自動。loader・action をそのままテストできる（[08](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)・[11](11-testing.md#react-router)） | 1 回の送信で API 4 回分を待つ。キャッシュがないので戻るでも取り直す。既定では遷移のたびに全部の loader が動き、`shouldRevalidate` を書いた（[08](08-forms-and-mutations.md#確かめた数字)・[07](07-data-fetching.md#遷移のたびに全部の-loader-が動く-shouldrevalidate)） |
| Nuxt | 出力だけで動く。`v-model` で入力が残る。ページを本物のまま単体テストできる（[12](12-deploy-targets.md#8-つのビルドの出力)・[08](08-forms-and-mutations.md#作成編集のフォーム-v-model-と-fetch)・[11](11-testing.md#nuxt)） | 親子の `useFetch` が直列で、遷移の待ちが一番長い。JS なしでは送れない。同じ key の画面の間で古い値が出た（[06](06-routing-and-layout.md#データとローディング-await-usefetch-が遷移を止める)・[08](08-forms-and-mutations.md#書いた後-usefetch-は開くたびに取り直すただし同じ-key-の画面の間は別)） |
| SolidStart | JS が少ない。`preload` で並んで取る。single flight で書いた後の往復が 1 本。JS なしでも全部動く（[13](13-build-and-performance.md#ブラウザに送られる-js-の量)・[06](06-routing-and-layout.md#データとローディング-preload-で全部を並べて取り始めsuspense-で受ける)・[08](08-forms-and-mutations.md#single-flight-書く読み直すを-1-往復で)・[08](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)） | 公式サイトが Solid 2.0 の内容で、Router 1.0 の挙動は README・公式テンプレート・ソースで確かめた。Cookie の読み方で single flight に引っかかった。props の分割代入で追跡が切れる（[04](04-other-meta-frameworks.md#create-コマンド)・[05](05-login.md#single-flight-と-cookie)・[09](09-reactivity.md#solidstartsolid)） |
| SvelteKit | JS が少ない。動き直す `load` を読んだものから自動で決める。`load`・action をそのままテストできる（[13](13-build-and-performance.md#ブラウザに送られる-js-の量)・[07](07-data-fetching.md#url-を読む-load-の-urlsearchparams)・[11](11-testing.md#sveltekit)） | 1 回の送信で API 4 回分を待つ。ストリーミングしたコメントは JS なしでは見えない。`adapter-auto` はローカルでは何もせず、本番の起動の形がない（[08](08-forms-and-mutations.md#確かめた数字)・[08](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)・[12](12-deploy-targets.md#sveltekit-adapteradapter-auto-は環境を見てないときは何もしない)） |
| Angular | 遷移のたびにログインを確かめず、待ちが短い。ステータス・コメントの確定が一番早い（読み直さないため）。ブラウザなしで一番広くテストできる（[07](07-data-fetching.md#サーバーからブラウザへキャッシュ)・[08](08-forms-and-mutations.md#確かめた数字)・[11](11-testing.md#angular)） | JS が多い。JS なしでは書き込めない。条件を変えると前の一覧が消え、`linkedSignal` で残した。`allowedHosts` を渡さないと SSR のサーバーが 400 を返す（[13](13-build-and-performance.md#js-の量-ランタイムの大きさはリアクティビティの方式で決まる)・[08](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)・[07](07-data-fetching.md#取り直している間の前の一覧-linkedsignal)・[12](12-deploy-targets.md#allowedhosts5-からの申し送り)） |

書き方の対応は[早見表](cheatsheet.md)、各章の一覧は [docs/README](README.md)。
