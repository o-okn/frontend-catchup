# docs: 見比べノートの目次

同じタスク管理アプリを、素の TS（`apps/vanilla`）と 7 つのフレームワーク（Next.js・TanStack Start・React Router・Nuxt・SolidStart・SvelteKit・Angular）で作り、機能ごとに見比べたノート。動かし方とアプリの一覧はリポジトリの [README](../README.md)。

各章はおおむね「やりたいこと → 素の TS ならこう → 各フレームワークではこう → 違いと理由 → 読むファイル」の順に並んでいる。「確かめた数字」は、その章を書いたときに測ったもの（13 章の数字は Apple M3 で測ったと明記している）。別のマシンでは絶対値は変わるので、アプリの間の差と比として読む。

## 章の一覧

| 章 | 中身 | 主に見るもの |
| --- | --- | --- |
| [00. リポジトリの読み方と API](00-overview.md) | モノレポ（pnpm workspace・Turborepo）、API のエンドポイントとエラー、Hono RPC の型付きクライアント | `packages/api` |
| [01. フレームワークは何を解いているか](01-what-frameworks-solve.md) | 素の TS で書いて困ったこと（状態と画面の同期、イベントの付け外し、ルーティング、XSS、コードの分割）と、各章への地図 | `apps/vanilla` |
| [02. ログイン: Cookie・セッション・CORS・SameSite](02-auth-and-cookies.md) | Cookie のセッションの本質、Origin と Site、CSRF、SPA と SSR で何が変わるか | API（Better Auth） |
| [03. React の 3 つのメタフレームワーク](03-react-meta-frameworks.md) | create コマンドが作るもの、ルーティングの定義、サーバーとブラウザの境目 | Next.js・TanStack Start・React Router |
| [04. Nuxt・SolidStart・SvelteKit・Angular](04-other-meta-frameworks.md) | 同じく create コマンドの生成物と境目。Angular の構成の違い（DI・CLI・入口が 3 つ） | Nuxt・SolidStart・SvelteKit・Angular |
| [05. ログインとセッション](05-login.md) | ページの守り方、Cookie の転送と `Set-Cookie` の書き写し、ログインのフォーム | 7 つ |
| [06. 画面の構成](06-routing-and-layout.md) | ネストしたレイアウト、ローディング、エラーと 404、パラメータの型、API が遅いときの見え方 | 7 つ |
| [07. データ取得とキャッシュ・URL の検索パラメータ](07-data-fetching.md) | 絞り込み・並べ替え・ページ送り、前のリクエストの取り消し、キャッシュはどこにあるのか | 7 つ |
| [08. フォームとミューテーション・楽観的更新](08-forms-and-mutations.md) | 作成・編集・ステータス・コメント、422 の表示、書いた後の読み直し、JS を切ったとき | 7 つ |
| [09. リアクティビティ](09-reactivity.md) | 仮想 DOM の再レンダリング・Proxy・シグナル・コンパイラ。同じ実験のページで「何がもう一度動くか」を数える | 8 つ（`/lab/reactivity`） |
| [10. レンダリングの方式](10-rendering.md) | SSR・CSR・RSC・ストリーミング・ハイドレーション、Astro の islands との比較 | 8 つ |
| [11. テスト](11-testing.md) | コンポーネントのテストと E2E の役割分担、テストのしやすさの差、lint が見ているもの | 8 つ（`e2e/`） |
| [12. デプロイ先とアダプター](12-deploy-targets.md) | ビルドの出力、Nitro のプリセット・adapter、Next.js と Vercel・OpenNext、Workers で何が変わるか | 8 つ |
| [13. ビルドとパフォーマンス](13-build-and-performance.md) | Vite と Rolldown・Turbopack・esbuild、ビルドの時間、JS の量、Lighthouse | 8 つ（`e2e/perf/`） |
| [14. スタイリング](14-styling.md) | スコープの作り方（CSS Modules・属性・クラス・Shadow DOM）と Tailwind、グローバルとの優先順位、SSR での CSS の届け方 | 8 つ（`/lab/styling`） |
| [早見表](cheatsheet.md) | ルーティング・データ取得・フォーム・状態・テスト・ビルドの書き方の対応を 1 行ずつ | 7 つ |
| [フレームワークの選び方](choosing.md) | このリポジトリで作ってみての選び方（要件・チーム・エコシステム）。根拠は各章の実測と観察 | 7 つ |

## 読む順番

### 最初から通して読むなら

1. **[00](00-overview.md) → [01](01-what-frameworks-solve.md)**: API の形と、フレームワークなしで書くと何に困るかを先に知る。01 章の「困ったこと」が、以降の章の問いになっている
2. **[02](02-auth-and-cookies.md)**: Cookie と SSR の関係。05 章以降の「アプリのサーバーが API を呼ぶ」の前提
3. **[03](03-react-meta-frameworks.md)・[04](04-other-meta-frameworks.md)**: 7 つのアプリの作りの違い（どこがサーバーで動くか）。ここまでで 7 つの地図ができる
4. **[05](05-login.md) → [06](06-routing-and-layout.md) → [07](07-data-fetching.md) → [08](08-forms-and-mutations.md)**: 機能ごとの見比べ。前の章の仕組み（ログインの確かめ、ルートの木、キャッシュ）を次の章が使うので、この順に読む
5. **[09](09-reactivity.md) → [10](10-rendering.md) → [14](14-styling.md)**: 05〜08 章で見た違いの「なぜ」。何が変わったかをどう知るか（09）、最初の画面をどう作るか（10）、部品の CSS をどう閉じ込めてどう届けるか（14）
6. **[11](11-testing.md) → [12](12-deploy-targets.md) → [13](13-build-and-performance.md)**: テスト・デプロイ・ビルドと JS の量。09・10 章の仕組みの違いが数字にどう出るか
7. **[早見表](cheatsheet.md)・[選び方](choosing.md)**: まとめ

### 目的から読むなら

- **Go のバックエンドの感覚から入りたい**: [02](02-auth-and-cookies.md) → [05 章の「違いと理由」](05-login.md#違いと理由) → [08 章の「違いと理由」](08-forms-and-mutations.md#違いと理由) → [10 章の「違いと理由」](10-rendering.md#違いと理由) → [11 章の「違いと理由」](11-testing.md#違いと理由) → [12 章の「本質」](12-deploy-targets.md#本質-ビルドの出力は静的ファイルとrequest-を受けて-response-を返す関数)。08・10・11・12 章には「Go で言うと」の段落があり、05 章の「違いと理由」も React Router を Go の `http.Handler` と比べている
- **仕組みだけを知りたい**: [01](01-what-frameworks-solve.md) → [09](09-reactivity.md) → [10](10-rendering.md) → [13 章の「違いと理由」](13-build-and-performance.md#違いと理由) → [14 章の「スコープの 4 つの作り方」](14-styling.md#スコープの-4-つの作り方)
- **どれを使うか決めたい**: [選び方](choosing.md)から、根拠の章へ
- **書き方をすぐ引きたい**: [早見表](cheatsheet.md)
- **1 つのフレームワークだけを追いたい**: 05〜08 章は、フレームワークごとの節（`## Next.js` など）が同じ順に並んでいる。03・04 章でそのアプリの作りを読んでから、05〜08 章の同じ名前の節を順に読む

## 章をまたぐ話

いくつかの話は、複数の章にまたがって少しずつ書いている。

| 話 | 章 |
| --- | --- |
| ログインの確かめ → データ取得の直列（ウォーターフォール） | [06](06-routing-and-layout.md#api-を遅く不安定にして見たこと)・[07](07-data-fetching.md#確かめた数字)・[08](08-forms-and-mutations.md#確かめた数字)・[10](10-rendering.md#すべての-api-を-1-秒遅らせるapi_delay_ms1000) |
| JS を切ったときに何が動くか | [07](07-data-fetching.md#違いと理由)・[08](08-forms-and-mutations.md#js-を切るとプログレッシブエンハンスメント)・[10](10-rendering.md#観察-2-js-を切るとjs-ありだと)・[14](14-styling.md#ハイドレーションの前に崩れないか) |
| サーバーとブラウザの境目 | [03](03-react-meta-frameworks.md#サーバーで動く部分とブラウザで動く部分の境目)・[04](04-other-meta-frameworks.md#サーバーで動く部分とブラウザで動く部分の境目)・[10](10-rendering.md#nextjs-server-components-と-client-components-の境目)・[11](11-testing.md#違いと理由) |
| キャッシュと、書いた後の読み直し | [07](07-data-fetching.md#キャッシュはどこにあるのか)・[08](08-forms-and-mutations.md#違いと理由) |
| Angular だけブラウザが API を直接呼ぶこと | [04](04-other-meta-frameworks.md#まとめ)・[05](05-login.md#angular)・[07](07-data-fetching.md#angular)・[08](08-forms-and-mutations.md#angular) |
