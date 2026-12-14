# 14. スタイリング: スコープと CSS の届け方

素の TS と 7 つのフレームワークの 8 つのアプリに、同じ小さな実験のページ `/lab/styling` を足し、「コンポーネントに書いた CSS が、どうやってそのコンポーネントの中だけに効くのか」と「その CSS が、SSR でどうブラウザに届くのか」を比べる。本体の画面は Tailwind CSS のまま変えていない。このページだけ、各フレームワークの標準のやり方で書いた（[09 章](09-reactivity.md)の `/lab/reactivity` と同じ扱い）。

CSS のセレクタは、もともと **文書全体** に効く。`.title { color: blue }` と書けば、どのファイルに書いても、ページのどこにある `.title` にも当たる。部品ごとにファイルを分けて書く今のフロントエンドでは、これが「別の人が別の部品に書いた `.title` とぶつかる」問題になる。フレームワークは、この問題を **ビルドのときにセレクタを書き換える** か **ブラウザの Shadow DOM を使う** かで解いている。

## やりたいこと

画面はどのアプリでも同じ。API は呼ばず、状態はページの中だけに持つ（ログインは要らない）。

- 親（ページ）と子（カードの部品）の **両方に同じクラス名** `.title`・`.meta` を書く。親の `.title` は青（`#1d4ed8`）で大きく、子の `.title` は緑（`#15803d`）。子の `.meta` は小さく（0.75rem）、親は `.meta` にスタイルを書かない
- カードは 3 枚。押すと選択が移る。選択中のカードは **クラスを切り替えて** 背景を黄色に、枠の色は「強調の色を切り替える」ボタンの状態（橙 `#b45309` ⇔ 紫 `#7c3aed`）を **スタイルの束縛** で当てる
- 親から子の `.meta` に下線を引く（フレームワークの「子へ届かせる」書き方）
- 同じ段落に、**グローバルの** `.lab-note`（赤 `#b91c1c`、斜体）と **コンポーネントの** `.note`（灰 `#4b5563`）を両方当てる。もう 1 つの段落には、Tailwind の `text-red-700` とコンポーネントの `.note` を両方当てる

漏れたかどうかは、計算されたスタイル（`getComputedStyle`）で見る。

| 見るもの | 漏れなければ | 漏れたら |
| --- | --- | --- |
| 親の `.title` の色 | 青 `#1d4ed8` | 子の緑 |
| 子の `.title` の色 | 緑 `#15803d` | 親の青 |
| 親の `.meta` の大きさ | 16px（ブラウザの既定のまま） | 子の 12px（0.75rem） |

## 素の TS ならこう

[apps/vanilla/src/pages/lab-styling.ts](../apps/vanilla/src/pages/lab-styling.ts)・[lab-styling.css](../apps/vanilla/src/pages/lab-styling.css)・[lab-global.css](../apps/vanilla/src/pages/lab-global.css)。

素の CSS にはスコープがない。Vite はページのモジュールが `import './lab-styling.css'` した CSS を 1 つのファイルにまとめ（[Vite の CSS の節](https://vite.dev/guide/features.html#css)）、それはアプリのどのページにも効く。ぶつからないようにする手段は **名前の付け方** だけで、ここでは BEM（Block\_\_Element--Modifier）にした。

```css
/* 親（ブロック lab-styling）と子（ブロック lab-card）で、同じ「title」でも別のクラスになる */
.lab-styling__title { color: #1d4ed8; font-size: 1.5rem; font-weight: 700; }
.lab-card__title    { color: #15803d; font-size: 1rem;   font-weight: 600; }
.lab-card--selected { background: #fef3c7; }

/* 親から子へ: スコープがないので、ただの子孫セレクタで届く（届いてしまう） */
.lab-styling__cards .lab-card__meta { text-decoration: underline; }
```

```ts
const update = (selected: boolean, accent: Accent) => {
  el.classList.toggle('lab-card--selected', selected)    // 状態でクラスを切り替える
  el.style.borderColor = selected ? accent : ''          // 値はインラインのスタイルで
  el.setAttribute('aria-pressed', String(selected))
}
```

- **約束で守る。** 誰かが BEM を守らずに `.title` と書けば、全部の `.title` に当たる。ぶつかっていないことを、ツールは何も保証しない
- 状態が変わったら、クラスとスタイルを **自分で付け外しする**（[01 章](01-what-frameworks-solve.md)の第 2 版と同じ）
- 親が子の中身を自由に触れる。子の作者がクラス名を変えると、親の CSS が黙って外れる

フレームワークは、この「名前を一意にする」作業を **ビルドのときに自動で** やる。

## スコープの 4 つの作り方

同じ `.title { color: … }` を、それぞれ次の形にしてブラウザに渡す。どれも、本番のビルドを Chromium で開いて、要素とそこに当たったルールを読んだもの（下の「確かめた結果」）。

```mermaid
flowchart LR
  SRC[".title { color: … }<br/>（親と子に同じ名前）"]
  SRC -->|"CSS Modules<br/>Next.js・TanStack Start・<br/>React Router・SolidStart"| HASH["クラス名を書き換える<br/>._title_1dbgn_9 / ._title_zdf3d_12<br/>JSX は styles.title で受け取る"]
  SRC -->|"Svelte"| CLS["クラスを足す<br/>.title.svelte-1vr7rap<br/>要素の class にも svelte-1vr7rap"]
  SRC -->|"Vue scoped・<br/>Angular Emulated"| ATTR["属性を足す<br/>.title[data-v-df063a7a]<br/>.title[_ngcontent-ng-c1324401306]<br/>要素にも同じ属性"]
  SRC -->|"Angular ShadowDom"| SHADOW["書き換えない<br/>shadow root の中に style 要素を置く<br/>境界の外とは互いに当たらない"]
  SRC -->|"vanilla・Angular None・<br/>グローバルの CSS"| NONE["書き換えない<br/>文書全体に効く"]
```

| 方式 | どこに印を付けるか | 要素の側 | 詳細度 | 子へ届かせる |
| --- | --- | --- | --- | --- |
| CSS Modules | クラス名そのものを一意な名前に変える | `className={styles.title}`（名前は JS で受け取る） | `.title` と同じ（0,1,0） | `:global(.meta)`（その部分は書き換えない） |
| Svelte | セレクタにクラスを 1 つ足す | コンパイラが `class` に `svelte-xxxx` を足す | 0,1,0 上がる（0,2,0） | `:global(.meta)` |
| Vue `scoped`・Angular Emulated | セレクタに属性を足す | コンパイラが要素に `data-v-xxxx`・`_ngcontent-…` を足す | 0,1,0 上がる（0,2,0） | Vue は `:deep(.meta)`。Angular は `::ng-deep`（非推奨） |
| Shadow DOM（Angular ShadowDom） | 書き換えない。DOM の木を分ける | shadow root の中に描く | そのまま | CSS のカスタムプロパティ（継承は境界を越える） |
| なし（BEM・None・グローバル） | 書き換えない | 自分で名前を分ける | そのまま | ただの子孫セレクタ |

- **CSS Modules** は「名前を変える」。`.title` は書いた人の手元だけの名前で、外からは `._title_zdf3d_12` しか見えない。JS が `styles.title` で本当の名前を受け取ってクラスに入れる。Vite の既定の形は `_<名前>_<ハッシュ>_<行>`、Next.js（Turbopack）は `<ハッシュ>_<名前>`（`sZ12Ta_title`）
- **Svelte・Vue・Angular** は「印を足す」。名前は `.title` のまま残し、コンパイラがテンプレートの要素とセレクタの両方に同じ印（クラスか属性）を付ける。テンプレートとスタイルを同じファイルでコンパイラが見ているからできる。印が 1 つ増えるので、詳細度も上がる
- **Shadow DOM** はブラウザの機能で、書き換えずに「DOM の木を分ける」。境界の外の CSS は中に当たらず、中の CSS は外に当たらない（継承するプロパティとカスタムプロパティだけは境界を越える）

## 確かめた結果

8 つのアプリを本番のビルド（`pnpm build` の後に、E2E と同じ本番のサーバー）で立て、Playwright の Chromium で `/lab/styling` を開いて読んだ（2026-12-14、[e2e/styling/observe.spec.ts](../e2e/styling/observe.spec.ts)。`pnpm --filter e2e styling` で同じ表が出る）。

### スコープ: 漏れたか

| | vanilla | Next.js | TanStack Start | React Router | Nuxt | SolidStart | SvelteKit | Angular |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 親の `.title` | 青 | 青 | 青 | 青 | 青 | 青 | 青 | 青 |
| 子の `.title`（3 枚） | 緑 | 緑 | 緑 | 緑 | 緑 | 緑 | 緑 | 緑 |
| 親の `.meta` の大きさ | 16px | 16px | 16px | 16px | 16px | 16px | 16px | **12px** |
| 子の `.meta` の下線（親から） | あり | あり | あり | あり | あり | あり | あり | あり |

Angular だけ親の `.meta` が 12px になった。3 枚目のカード（`ViewEncapsulation.None`）の `.meta { font-size: 0.75rem }` が書き換えられずに文書全体に出て、親の `<p class="meta">` に当たったため。わざと漏らしたもの（下の Angular の節）。

### 生成されたセレクタ

親の `<h1 class="title">` と子の `<h2 class="title">` に、ブラウザで付いていたものと、その要素に当たった `color` のルール。

| アプリ | 親の `.title` | 子の `.title` |
| --- | --- | --- |
| vanilla | `<h1 class="lab-styling__title">` ← `.lab-styling__title` | `<h2 class="lab-card__title">` ← `.lab-card__title` |
| Next.js | `<h1 class="S-Xs3W_title">` ← `.S-Xs3W_title` | `<h2 class="sZ12Ta_title">` ← `.sZ12Ta_title` |
| TanStack Start | `<h1 class="_title_1dbgn_9">` ← `._title_1dbgn_9` | `<h2 class="_title_zdf3d_12">` ← `._title_zdf3d_12` |
| React Router | `<h1 class="_title_1dbgn_9">` ← `._title_1dbgn_9` | `<h2 class="_title_zdf3d_12">` ← `._title_zdf3d_12` |
| Nuxt | `<h1 class="title" data-v-df063a7a>` ← `.title[data-v-df063a7a]` | `<h2 class="title" data-v-7120ccca>` ← `.title[data-v-7120ccca]` |
| SolidStart | `<h1 class="_title_1c8bz_7">` ← `._title_1c8bz_7` | `<h2 class="_title_zdf3d_12">` ← `._title_zdf3d_12` |
| SvelteKit | `<h1 class="title svelte-1vr7rap">` ← `.title.svelte-1vr7rap` | `<h2 class="title svelte-w2lo0y">` ← `.title.svelte-w2lo0y` |
| Angular | `<h1 _ngcontent-ng-c1324401306 class="title">` ← `.title[_ngcontent-ng-c1324401306]`（と None のカードの `.title`） | Emulated: `<h2 _ngcontent-ng-c1026355416 class="title">` ← `.title[_ngcontent-ng-c1026355416]` と `.title`<br>ShadowDom: shadow root の中の `<h2 class="title">` ← `.title`（自分の）と `.title`（None の写し）<br>None: `<h2 class="title">` ← `.title` |

- Angular の親の `<h1>` には、None のカードの `.title`（0,1,0）も当たっている。色は Emulated の `.title[_ngcontent-…]`（0,2,0）が勝つので青のまま。None の CSS は **当たっているが負けている** だけで、詳細度が同じなら漏れが見える（親の `.meta` がそう）
- Angular の ShadowDom のカードの shadow root の中には、自分の CSS のほかに None のカードの CSS の写しも入っていた。Angular は、ページに出したコンポーネントの CSS を shadow root にも写す（`@angular/platform-browser` の `ShadowDomRenderer` が `sharedStylesHost.addHost(shadowRoot)` する）。`<link>` で読む `styles.css`（Tailwind と `.lab-note`）は写さない（ソースで確かめた。この実験では shadow root の中に Tailwind のクラスを置いていない）
- Vue の子のルート要素（カードの `<button>`）には、親の `data-v-df063a7a` と子の `data-v-7120ccca` の **両方** が付いていた。Vue の仕様で、子のルート要素は親の scoped のスタイルも受ける（[SFC CSS Features](https://vuejs.org/api/sfc-css-features.html)）

### 状態でクラスとスタイルを切り替える

カード 2 を選び、強調の色を橙から紫に変えた後のカード 2 の `<button>`。

| アプリ | クラス | 枠の色の当て方 |
| --- | --- | --- |
| vanilla | `lab-card lab-card--selected` | `style="border-color: rgb(124, 58, 237)"`（`el.style`） |
| Next.js | `sZ12Ta_card sZ12Ta_selected` | `style="border-color: …"`（`style={{ borderColor }}`） |
| TanStack Start・React Router | `_card_zdf3d_1 _selected_zdf3d_8` | `style="border-color: …"` |
| Nuxt | `card selected`（+ `data-v-…` が 2 つ） | `style="--v3a5bea54: #7c3aed"`（`v-bind()` in CSS） |
| SolidStart | `_card_zdf3d_1 _selected_zdf3d_8` | `style="border-color: …"`（`style={{ "border-color": … }}`） |
| SvelteKit | `card selected svelte-w2lo0y` | `style="border-color: …"`（`style:border-color`） |
| Angular | `card selected` | `style="border-color: …"`（`[style.border-color]`） |

Nuxt だけ、値が CSS のカスタムプロパティとして入る。`.card.selected { border-color: v-bind('props.accent') }` は `border-color: var(--v3a5bea54)` にコンパイルされ、変数の値を部品のルート要素の `style` に入れる。値が変わると、Vue は変数を 1 つ書き換えるだけで、CSS は作り直さない。

### SSR で CSS がどう届くか

サーバーが返した `/lab/styling` の HTML の `<link rel="stylesheet">` と `<style>`。★ はラボの CSS（子の `.title` の色 `#15803d` か親の `#1d4ed8`）を含むもの。`/login` は、同じアプリのほかのページにラボの CSS が届くかを見たもの。

| アプリ | `/lab/styling` | `/login` | 中身 |
| --- | --- | --- | --- |
| vanilla | `<link>` 1（★） | `<link>` 1（★） | CSR。CSS は全ページ共通の `index-*.css` 1 つ |
| Next.js | `<link>` 2（★ 1） | `<link>` 1 | 全体（`globals.css` と Tailwind）と、このルートの CSS（`.lab-note` と 2 つの CSS Modules を import の順に 1 ファイル）。`data-precedence="next"` |
| TanStack Start | `<link>` 2（★ 1） | `<link>` 1 | 全体（`styles.css?url` をルートの `head` で）と、このルートのチャンクの CSS（`styling-*.css`） |
| React Router | `<link>` 4（★ 1） | `<link>` 2 | 全体（`root-*.css`）、Google Fonts、このルートの CSS Modules（`lab-styling-*.css`）、ルートの `links` で出したグローバル（`styling-lab-global-*.css`） |
| Nuxt | `<link>` 2（★ 1）、`<style>` 3（★ 2） | `<link>` 1 | ページと部品の CSS を `<style>` で HTML に **埋め込む**。同じ中身の `styling.*.css` の `<link>` も出るが `disabled` 付き |
| SolidStart | `<link>` 2（★ 1） | `<link>` 1 | 全体（`entry-client-*.css`）と、このルートの CSS（`styling-*.css`） |
| SvelteKit | `<link>` 2（★ 1） | `<link>` 1 | レイアウトの CSS（Tailwind）と、このページの CSS（`6.*.css`） |
| Angular | `<link>` 1 + `<noscript>`、`<style>` 4（★ 3） | `<link>` 1 + `<noscript>`、`<style>` 1 | コンポーネントの CSS を `<style ng-app-id="ng">` で埋め込む（ページ・Emulated・None の 3 つ）。全体の `styles.css` は、重要な部分を `<style>` に埋め込み、ファイルは `media="print"` で描画を止めずに読む（Beasties。[13 章](13-build-and-performance.md#読み方)） |

- **7 つのフレームワークは、どれもルートごとに CSS を分けた。** `/login` の HTML には、ラボの CSS が入っていない。素の vanilla は全ページで 1 つの CSS（ページを静的に import しているので、Vite が分けない）
- 届け方は 2 通り。**`<link>`**（Next.js・TanStack Start・React Router・SolidStart・SvelteKit）と、**HTML に `<style>` で埋め込む**（Nuxt・Angular）。`<link>` は CSS のファイルをキャッシュできるが、描画を止めるリクエストが 1 本増える。埋め込みはリクエストが増えないが、毎回の HTML が重くなる。どちらも設定で変えられる（Next.js の `experimental.inlineCss`、TanStack Start の `server.build.inlineCss`、SvelteKit の `inlineStyleThreshold`、Nuxt の `features.inlineStyles`）
- Angular の ShadowDom のカードの CSS は、サーバーの HTML に **入っていなかった**。サーバーでは ShadowDom を Emulated として描き（`_nghost-…` の属性と `ngskiphydration` が付く）、ブラウザで作り直して shadow root を付ける（`@angular/platform-browser` の `_dom_renderer-chunk.mjs`、`@angular/core` の `componentUsesShadowDomEncapsulation`）。この実験で JS なしでもカード 2 が緑に見えたのは、None のカードの CSS がたまたま同じ中身で、文書全体に効いていたから

### ハイドレーションの前に崩れないか

JS を切った Chromium（`javaScriptEnabled: false`。ハイドレーションの前の見た目と同じ）で同じ値を読んだ。**7 つのフレームワークは、全部の値が JS ありと同じ** だった（選択中のカード 1 の黄色い背景と橙の枠も、サーバーが描いたクラスとスタイルのまま出る）。CSS がサーバーの HTML から（`<link>` か `<style>` で）届き、クラス名や属性もサーバーが描いた HTML に入っているため。

vanilla は CSR なので、JS なしでは何も描かれない（[10 章](10-rendering.md)）。

## 各フレームワークではこう

### React（Next.js・TanStack Start・React Router）: CSS Modules

React そのものにはスタイルの仕組みがない。JSX の `className` と `style` があるだけで、CSS をどう読み込むかはバンドラ（Vite・Turbopack）とメタフレームワークの仕事になる。3 つとも、公式のドキュメントが挙げる標準の道具は CSS Modules（`*.module.css`）。

[apps/next/app/lab/styling/lab-card.tsx](../apps/next/app/lab/styling/lab-card.tsx)（TanStack Start の [StylingLabCard.tsx](../apps/tanstack/src/components/StylingLabCard.tsx)、React Router の [styling-lab-card.tsx](../apps/react-router/app/components/styling-lab-card.tsx) も同じ形）:

```tsx
import styles from "./lab-card.module.css";

<button
  className={selected ? `${styles.card} ${styles.selected}` : styles.card}   // 状態でクラスを切り替える
  style={{ borderColor: selected ? accent : undefined }}                     // 値はインラインのスタイル
>
  <h2 className={styles.title}>{label}</h2>
  <small className={`meta ${styles.meta}`}>子の .meta</small>   {/* 素の meta は親から届かせる目印 */}
</button>
```

```css
/* 親の styling-lab.module.css */
.title { color: #1d4ed8; font-size: 1.5rem; font-weight: 700; }
.cards :global(.meta) { text-decoration: underline; }   /* → ._cards_1dbgn_19 .meta */
```

- `styles.title` は、ビルドが作った本当のクラス名の文字列。**JS を通してしか名前が分からない** ので、間違えようがない（存在しない名前は `undefined` になる）
- 親から子へ届かせるには `:global(.meta)` で書き換えない名前を使い、子にもその素の名前を付けておく必要がある。子の作者が「外から触られる名前」を意識して公開することになる
- グローバルの CSS の読み方が 3 つで違う:
  - **Next.js**: `app/` の下ならどのページ・コンポーネントからでも `import "./lab-global.css"` できる（[page.tsx](../apps/next/app/lab/styling/page.tsx)）。ただし React のスタイルシートの仕組みに乗るので、**ルートを移っても外れない**（同梱の docs `node_modules/next/dist/docs/app/getting-started/css.md` の Global CSS）。同じ節は、グローバルは本当に全体に効くもの（Tailwind の土台など）だけにし、部品には Tailwind、要るときだけ CSS Modules を、と勧めている。順序は import の順で決まり、本番では CSS をまとめてルートごとに分ける（同じ docs の「Ordering and Merging」、`cssChunking` の既定は `true`）
  - **TanStack Start**: 全体の CSS は `import appCss from '../styles.css?url'` をルートの `head()` の `links` に出す（雛形の形）。ルートだけの CSS は、そのルートのコンポーネントから副作用の import をする（[StylingLab.tsx](../apps/tanstack/src/components/StylingLab.tsx)）。ドキュメント（[CSS Styling](https://tanstack.com/start/latest/docs/framework/react/guide/css-styling)）は、副作用の import と CSS Modules はビルドのときにルートのチャンクごとに記録され、`HeadContent` が一致したルートの `<link>` を出すので、ハイドレーションの前から当たる、と書いている。**ルートのファイルの先頭で import すると、分割されない側（全ページ共通の `index-*.css`）に入った**。ルートの `component` は自動のコード分割で別のチャンクになるが、ルートのファイルの先頭はそうならないため。コンポーネントのファイルに移すと、ルートの CSS（`styling-*.css`）に入った
  - **React Router**: CSS の扱いは「ほぼ Vite のもの」（同梱の `node_modules/react-router/docs/explanation/styling.md`）。副作用の import、ルートモジュールの `links` で `?url` の URL を `<link>` に出す、React 19 の `<link precedence>` を直接描く、の 3 つ。ここではグローバルを `links` で出した（[lab-styling.tsx](../apps/react-router/app/routes/lab-styling.tsx)）

```tsx
// React Router: ルートの links で <link rel="stylesheet"> を出す（このルートに一致したときだけ）
import labGlobalHref from "~/components/styling-lab-global.css?url";
export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: labGlobalHref }];
```

### Nuxt（Vue）: `<style scoped>`・`:deep()`・`v-bind()`

[apps/nuxt/app/pages/lab/styling.vue](../apps/nuxt/app/pages/lab/styling.vue)・[app/components/LabStylingCard.vue](../apps/nuxt/app/components/LabStylingCard.vue)。

```vue
<!-- 子 LabStylingCard.vue -->
<button class="card" :class="{ selected: props.selected }">…</button>

<style scoped>
.title { color: #15803d; }                    /* → .title[data-v-7120ccca] */
.card.selected {
  background: #fef3c7;
  border-color: v-bind('props.accent');       /* → var(--v3a5bea54)。値はルート要素の style に入る */
}
</style>
```

```vue
<!-- 親 pages/lab/styling.vue。1 つの SFC に、スコープなしと scoped を並べて書ける -->
<style>
.lab-note { color: #b91c1c; font-style: italic; }   /* スコープなし: そのまま文書全体に */
</style>
<style scoped>
.title { color: #1d4ed8; }                           /* → .title[data-v-df063a7a] */
.cards :deep(.meta) { text-decoration: underline; }  /* → .cards[data-v-df063a7a] .meta */
</style>
```

- `scoped` は、テンプレートの要素に `data-v-<ハッシュ>` を付け、セレクタの最後に `[data-v-<ハッシュ>]` を足す。`:deep()` はその属性を手前（`.cards`）に移して、奥の `.meta` には属性を求めない
- 子のルート要素だけは、親の scoped のスタイルも当たる（レイアウトのため。上の「生成されたセレクタ」）
- クラスの切り替えは `:class="{ selected: … }"`（オブジェクト・配列が使える）。値を CSS に渡すのは、インラインの `:style` でも書けるが、**CSS の中から `v-bind()` で状態を読める** のが Vue の特徴。Vue のドキュメント（[SFC CSS Features](https://vuejs.org/api/sfc-css-features.html#v-bind-in-css)）: 「ハッシュ付きの CSS のカスタムプロパティにコンパイルされ、部品のルート要素のインラインのスタイルで値が入り、リアクティブに更新される」
- **Nuxt は .vue の部品の CSS を HTML に埋め込む**。`features.inlineStyles` の既定が `(id) => id.includes('.vue')`（同梱の `@nuxt/schema` 4.7.1）。開発時と `ssr: false` では効かない。`<link>` も `disabled` 付きで出ていた
- テスト（Vitest の Nuxt の環境）では `v-bind()` は確かめられない。テストが読む Vue の Node 向けのビルドでは、`useCssVars` が何もしないため。枠の色はブラウザで見た（上の表）

### SolidStart（Solid）: CSS Modules と `classList`

[apps/solid/src/components/StylingLab.tsx](../apps/solid/src/components/StylingLab.tsx)・[LabStylingCard.tsx](../apps/solid/src/components/LabStylingCard.tsx)（ページは [src/routes/lab/styling.tsx](../apps/solid/src/routes/lab/styling.tsx)）。

```tsx
<button
  classList={{ [styles.card]: true, [styles.selected]: props.selected }}   // 変わったクラスだけ付け外し
  style={{ "border-color": props.selected ? props.accent : undefined }}    // キーは CSS の名前（ダッシュ）
>
```

- Solid にもスタイルの仕組みはなく、CSS の扱いは Vite のもの。SolidStart の CSS の章（solid-docs の `solid-start/v2/building-your-application/css-and-styling.mdx`）は、CSS Modules を Vite の標準どおりに使う形を載せている。ESM で import した CSS はグローバルに付き、ルートを移っても外れない
- `classList` は条件付きのクラスを 1 つずつ付け外しする（Solid 1.x。`class` と `classList` の両方を動かすと、`class` の更新が `classList` のクラスを消す、とドキュメントにある）。React と違い、`style` のキーは `"border-color"` の形
- 公式サイト docs.solidjs.com はいま Solid 2.0 の内容（`class` にオブジェクトを渡す）。このアプリは Solid 1.9 なので、1.x の書き方（solid-docs の main の `concepts/components/class-style.mdx`・`guides/styling-components/css-modules.mdx`）で書いた（[04 章](04-other-meta-frameworks.md#create-コマンド)）

### SvelteKit（Svelte 5）: コンポーネントの `<style>`

[apps/svelte/src/routes/lab/styling/+page.svelte](../apps/svelte/src/routes/lab/styling/+page.svelte)・[LabCard.svelte](../apps/svelte/src/routes/lab/styling/LabCard.svelte)。

```svelte
<!-- 子 LabCard.svelte -->
<button class={['card', { selected }]} style:border-color={selected ? accent : undefined}>…</button>

<style>
  .title { color: #15803d; }        /* 既定でスコープ → .title.svelte-w2lo0y */
  .card.selected { background: #fef3c7; }
</style>
```

```svelte
<!-- 親 +page.svelte -->
<style>
  .cards :global(.meta) { text-decoration: underline; }   /* → .cards.svelte-1vr7rap .meta */
  :global(.lab-note) { color: #b91c1c; font-style: italic; }  /* そのまま出る */
</style>
```

- `<style>` は **何も書かなくてもスコープ付き**。コンパイラがスタイルのハッシュからクラス（`svelte-1vr7rap`）を作り、セレクタと要素の両方に足す。ドキュメント（[Scoped styles](https://svelte.dev/docs/svelte/scoped-styles)）によると、詳細度は 0-1-0 だけ上がる（セレクタの中で 2 回目からは `:where(.svelte-xyz)` で付けて、それ以上は上げない）
- クラスは `class={['card', { selected }]}`（Svelte 5.16 からのオブジェクト・配列の書き方。clsx と同じ）。古い `class:selected={selected}` のディレクティブも使えるが、ドキュメント（[class](https://svelte.dev/docs/svelte/class)）は今は属性の書き方を勧める。比べるため、強調の色のボタン 1 か所だけ `class:purple` で書いた
- `style:border-color={…}` は 1 つのプロパティだけを束縛する。`style` 属性より優先される（[style:](https://svelte.dev/docs/svelte/style)）
- SvelteKit は CSS を `<link>` で出す。`kit.inlineStyleThreshold`（既定 0）を設定すると、それより短い CSS のファイルを `<style>` で埋め込む

### Angular: `styles` と ViewEncapsulation

[apps/angular/src/app/lab/styling-lab.ts](../apps/angular/src/app/lab/styling-lab.ts)・[styling-lab.html](../apps/angular/src/app/lab/styling-lab.html)・[styling-lab.css](../apps/angular/src/app/lab/styling-lab.css)・[lab-card.ts](../apps/angular/src/app/lab/lab-card.ts)・[lab-card.html](../apps/angular/src/app/lab/lab-card.html)・[lab-card.css](../apps/angular/src/app/lab/lab-card.css)。

カードを 3 つのコンポーネントにし、テンプレートと CSS のファイルを共有して、`encapsulation` だけを変えた。

```ts
@Component({ selector: 'app-lab-card-emulated', templateUrl: './lab-card.html', styleUrl: './lab-card.css' })
export class LabCardEmulated extends LabCardBase {}          // 既定: Emulated

@Component({ /* 同じ */ selector: 'app-lab-card-shadow', encapsulation: ViewEncapsulation.ShadowDom })
export class LabCardShadow extends LabCardBase {}

@Component({ /* 同じ */ selector: 'app-lab-card-none', encapsulation: ViewEncapsulation.None })
export class LabCardNone extends LabCardBase {}
```

```html
<button class="card" [class.selected]="selected()" [style.border-color]="selected() ? accent() : null">
```

```css
/* lab-card.css */
:host { display: block; }                                         /* ホストの要素 <app-lab-card-…> */
.meta { text-decoration: var(--lab-meta-decoration, none); }      /* 親は .cards { --lab-meta-decoration: underline } */
```

- **Emulated**（既定）: Vue の scoped と同じく属性を足す。中身の要素に `_ngcontent-<id>`、ホストの要素に `_nghost-<id>`。`:host` は `[_nghost-<id>]` に書き換わる（観察した CSS は `[_nghost-ng-c1026355416]{display:block}`）
- **ShadowDom**: ブラウザの Shadow DOM。ホストの要素に shadow root を付け、その中に `<style>` を置く。ドキュメント（[Styling components](https://angular.dev/guide/components/styling)）は、スタイル以外（イベントの伝わり方、`<slot>` など）にも影響すると注意している。上の通り、サーバーの HTML ではこの CSS が届かない
- **None**: 書き換えない。CSS は文書全体に効く。この実験の `.meta` の漏れ（親の `.meta` が 12px）はこれ。`:host` も書き換えられないので、どこにも当たらない
- Angular 22 には `ExperimentalIsolatedShadowDom`（21.0 からの実験的な値）もある。外のコンポーネントの CSS を shadow root に写さない（型定義 `@angular/core` の `ViewEncapsulation`）
- **親から子へ届かせる方法は勧められていない**。`::ng-deep` はドキュメントで「新しく使うことは強く勧めない」とされ、後方互換のためだけに残っている。ここでは CSS のカスタムプロパティを親が決め、子が `var()` で読む形にした。カスタムプロパティは継承するので、Shadow DOM の境界も越える
- クラスとスタイルは `[class.selected]`・`[style.border-color]` のバインディング。グローバルの CSS は `src/styles.css`（`angular.json` の `styles`）に書いた
- コンポーネントの CSS はコンポーネントの JS と一緒に出力されるので、遅延読み込みのルート（`loadComponent`）なら、そのルートを開いたときに届く

## 違いと理由

### 同じ要素に「グローバル」と「コンポーネント」が当たったら

同じ `<p>` に、グローバルの `.lab-note`（赤）とコンポーネントの `.note`（灰）を当てた。勝ったほうの色:

| アプリ | 勝ったのは | 理由 |
| --- | --- | --- |
| vanilla | コンポーネント（灰） | 詳細度が同じ（0,1,0）。`lab-global.css` を先に、`lab-styling.css` を後に import した |
| Next.js | コンポーネント（灰） | 詳細度が同じ。ルートの CSS の中で `.lab-note` が先、CSS Modules が後（page.tsx で先に import した） |
| TanStack Start | **グローバル（赤）** | 詳細度が同じ。チャンクの CSS の中で CSS Modules が先、`.lab-note` が後（コンポーネントの import の順） |
| React Router | **グローバル（赤）** | 詳細度が同じ。`links` で出したグローバルの `<link>` が、CSS Modules の `<link>` より後ろに並んだ |
| Nuxt | コンポーネント（灰） | `.note[data-v-…]`（0,2,0）が勝つ |
| SolidStart | コンポーネント（灰） | 詳細度が同じ。CSS Modules が後（import の順） |
| SvelteKit | コンポーネント（灰） | `.note.svelte-…`（0,2,0）が勝つ |
| Angular | コンポーネント（灰） | `.note[_ngcontent-…]`（0,2,0）が勝つ |

- **印を足す方式（Svelte・Vue・Angular Emulated）は、詳細度でコンポーネントが勝つ**。グローバルの CSS がどこでどの順に読まれても変わらない
- **CSS Modules と BEM は詳細度を変えないので、読まれた順で決まる**。同じ CSS Modules でも、TanStack Start と React Router では import の順と `<link>` の並びでグローバルが勝った。Next.js のドキュメントがグローバルの CSS をルートの近くで import し、import を並べ替える lint を切るよう勧めているのはこのため（同梱の docs の「Ordering and Merging」）
- CSS Modules が守るのは「名前がぶつからないこと」で、「どちらが勝つか」は守らない。グローバルの CSS が素のクラス名で同じ要素を狙えば、順序の勝負になる

### Tailwind はどう違うか

本体の画面の Tailwind は、スコープの問題を **名前を作らないこと** で避けている。`text-red-700` は「色を red-700 にする」という 1 つの宣言だけを持つクラスで、どの部品で使っても意味が同じ。ぶつかって困る「部品ごとの `.title`」が初めからない。スタイルは要素そのもの（`class` 属性）に書くので、どの部品に効くかはテンプレートを見れば分かる。

同じ `<p>` に Tailwind の `text-red-700` とコンポーネントの `.note`（灰）を当てると、**7 つとも灰（コンポーネント）が勝った**。生成されたセレクタを見ると、`text-red-700` は `@layer utilities` の中にある。Tailwind v4 はユーティリティを CSS のカスケードレイヤーに入れていて、**レイヤーの外に書いた CSS は、詳細度や順序に関係なくレイヤーの中の CSS に勝つ**（カスケードの規則）。部品で書いた CSS が、ユーティリティに負けて効かないということがない。

| | Tailwind | CSS Modules | 印を足す（Svelte・Vue・Angular） | Shadow DOM |
| --- | --- | --- | --- | --- |
| ぶつからない理由 | 部品ごとの名前を作らない | 名前をビルドで一意にする | 印でその部品の要素に限る | 木を分ける |
| スタイルを書く場所 | テンプレートの `class` | 別ファイルの `.module.css` | 同じファイルの `<style>`・`styles` | 同じ |
| 状態で変える | クラスを足し引き（`bg-amber-100` など） | `styles.selected` を足し引き | `:class`・`class={[…]}`・`[class.x]` | 同じ |
| 届け方 | 全ページで 1 つの CSS（使ったクラスだけを生成） | ルートごとの CSS | ルートごと、または埋め込み | コンポーネントの JS と一緒 |

### CSS-in-JS と React Server Components

styled-components や Emotion のような **実行時の CSS-in-JS** は、このリポジトリには入れていない（依存を足さない）。ドキュメントから言えること:

- 実行時の CSS-in-JS は、描画の途中で JS が CSS の文字列を作り、`<style>` に差し込む。SSR では、1 回の描画で使われた CSS を集めて HTML に入れる仕組み（style registry）が要る
- Next.js のドキュメント（同梱の `node_modules/next/dist/docs/app/guides/css-in-js.md`）は、CSS-in-JS を App Router で使うには「スタイルのレジストリ」「`useServerInsertedHTML`」「アプリを包む Client Component」の 3 つが要るとし、対応しているライブラリは **Client Components の中で** 使える、と書いている。Server Components は React の context や state を使えず、ブラウザで動かないので、描画のたびに CSS を作る方式と合わない。Emotion は対応中の一覧に入っている
- 今の流れは、**ビルドのときに CSS のファイルを作る** 方式（CSS Modules、Tailwind、同じ一覧にある vanilla-extract・Panda CSS・StyleX のようなゼロランタイムの CSS-in-JS）。Server Components でも使え、ブラウザで CSS を作る JS もいらない

### まとめ

- スコープは「名前を変える（CSS Modules）」「印を足す（Svelte・Vue・Angular Emulated）」「木を分ける（Shadow DOM）」「名前を作らない（Tailwind）」の 4 通り。素の CSS でやるなら BEM の約束
- 印を足す方式は、テンプレートとスタイルを **同じファイルでコンパイラが見ている** フレームワーク（Svelte・Vue・Angular）だからできる。React と Solid は JSX が JS の式で、CSS は別のファイルなので、名前を JS で受け渡す CSS Modules になる
- SSR では 7 つともルートごとに CSS を分け、ハイドレーションの前から当たっていた。違うのは `<link>` か `<style>` か（と、Angular の ShadowDom がサーバーで描けないこと）

## ログインの外し方

デモは API を呼ばないので、ログインなしで開けるようにした。やり方は [09 章](09-reactivity.md#ログインの外し方)の `/lab/reactivity` と同じ。

| アプリ | `/lab/styling` の外し方 |
| --- | --- |
| vanilla | `authed` で包まずに登録（[src/app.ts](../apps/vanilla/src/app.ts)） |
| Next.js | `proxy.ts` が `/lab/` を通す（09 章で済み）。ページは `(authed)` の外 |
| TanStack Start | `_authed` の外に置く（`src/routes/lab/styling.tsx`） |
| React Router | `routes.ts` で `layout("routes/authed.tsx", …)` の外に置く |
| Nuxt | `definePageMeta({ middleware: 'auth' })` を付けない |
| SolidStart | `(authed)` の外に置く |
| SvelteKit | `load` を書かない |
| Angular | 枠（`canActivate: [authGuard]`）の外のルートにする（[app.routes.ts](../apps/angular/src/app/app.routes.ts)） |

## 動かして確かめる

```sh
pnpm --filter nuxt-app dev      # http://localhost:3004/lab/styling（他のアプリも同じパス、ポートは README）
```

開発のサーバーでは、CSS の届き方が本番と違う（Vite は import した CSS を `<style>` で入れて差し替える。Nuxt の埋め込みも開発時は効かない）。生成されたセレクタと届き方は、本番のビルドで見る。

```sh
pnpm build
pnpm --filter e2e styling       # API と 8 つのアプリを本番のビルドで立て、上の表を出す（E2E と同じポートを使う）
```

## テスト

各アプリに、見出しとカード 3 枚を描くこと、カードを押すと選択（`aria-pressed`）が移ること、強調の色で選択中のカードの枠の色が変わることのテストを足した。スコープそのもの（計算されたスタイル）は jsdom・happy-dom では確かめない。CSS Modules の名前の作り方もテストの環境では本番と違い、Nuxt の `v-bind()` は動かない。スタイルは上の表の通りブラウザで見た。

- [apps/vanilla/src/pages/lab-styling.test.ts](../apps/vanilla/src/pages/lab-styling.test.ts)
- [apps/next/app/lab/styling/styling-lab.test.tsx](../apps/next/app/lab/styling/styling-lab.test.tsx)
- [apps/tanstack/src/components/StylingLab.test.tsx](../apps/tanstack/src/components/StylingLab.test.tsx)・[apps/react-router/app/components/styling-lab.test.tsx](../apps/react-router/app/components/styling-lab.test.tsx)
- [apps/nuxt/test/nuxt/lab-styling.test.ts](../apps/nuxt/test/nuxt/lab-styling.test.ts)
- [apps/solid/src/components/StylingLab.test.tsx](../apps/solid/src/components/StylingLab.test.tsx)
- [apps/svelte/src/routes/lab/styling/page.svelte.test.ts](../apps/svelte/src/routes/lab/styling/page.svelte.test.ts)
- [apps/angular/src/app/lab/styling-lab.spec.ts](../apps/angular/src/app/lab/styling-lab.spec.ts)（ShadowDom のカードは `host.shadowRoot` の中を探す）

## 読むファイル

- [apps/vanilla/src/pages/lab-styling.css](../apps/vanilla/src/pages/lab-styling.css) — BEM で名前を分ける
- [apps/next/app/lab/styling/lab-card.tsx](../apps/next/app/lab/styling/lab-card.tsx)・[lab-card.module.css](../apps/next/app/lab/styling/lab-card.module.css)・[styling-lab.module.css](../apps/next/app/lab/styling/styling-lab.module.css) — CSS Modules と `:global()`
- [apps/react-router/app/routes/lab-styling.tsx](../apps/react-router/app/routes/lab-styling.tsx) — ルートの `links` でグローバルの CSS を出す
- [apps/nuxt/app/components/LabStylingCard.vue](../apps/nuxt/app/components/LabStylingCard.vue)・[pages/lab/styling.vue](../apps/nuxt/app/pages/lab/styling.vue) — `scoped`・`:deep()`・`v-bind()`
- [apps/solid/src/components/LabStylingCard.tsx](../apps/solid/src/components/LabStylingCard.tsx) — `classList`
- [apps/svelte/src/routes/lab/styling/LabCard.svelte](../apps/svelte/src/routes/lab/styling/LabCard.svelte)・[+page.svelte](../apps/svelte/src/routes/lab/styling/+page.svelte) — 既定でスコープ、`:global()`、`class={[…]}`・`style:`
- [apps/angular/src/app/lab/lab-card.ts](../apps/angular/src/app/lab/lab-card.ts)・[lab-card.css](../apps/angular/src/app/lab/lab-card.css) — Emulated・ShadowDom・None と `:host`
- [e2e/styling/observe.spec.ts](../e2e/styling/observe.spec.ts) — 上の表を出す観察のスクリプト
